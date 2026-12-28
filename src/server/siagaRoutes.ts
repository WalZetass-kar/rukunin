import crypto from 'crypto';
import express from 'express';
import { and, desc, eq, gte, inArray } from 'drizzle-orm';
import { db, pool } from '../db/index.ts';
import {
  memberships,
  siagaAuditLogs,
  siagaBridgeNodes,
  siagaChannels,
  siagaDevices,
  siagaGroupMembers,
  siagaGroups,
  siagaLocationShares,
  siagaLocationUpdates,
  siagaMemberStatus,
  siagaMessageReceipts,
  siagaMessages,
  siagaPttSessions,
  siagaRelayEnvelopes,
  siagaSosAlerts,
  siagaSosResponses,
  users,
} from '../db/schema.ts';
import { requireAuth, requireTenantRole, type AuthRequest } from '../middleware/auth.ts';
import { checkRateLimit } from './security.ts';
import { getSosWindowStatus, isSiagaBroadcastSpeakerRole } from './siagaPolicy.ts';
import {
  broadcastToSiagaGroup,
  broadcastToSiagaTenant,
  getActiveFloorSnapshot,
  getOnlineUsersForTenant,
  refreshClientGroupsForUser,
  releasePttFloor,
  requestPttFloor,
} from './siagaWs.ts';

export const siagaRouter = express.Router();

const VALID_EMERGENCY_TYPES = new Set([
  'fire',
  'accident',
  'crime_security',
  'medical',
  'disaster',
  'other',
]);

const VALID_SAFETY_STATUSES = new Set(['safe', 'need_help', 'injured', 'unknown', 'offline']);
const VALID_GROUP_TYPES = new Set([
  'neighborhood_rt',
  'ronda_security',
  'emergency_response',
  'custom',
]);
const VALID_GROUP_ROLES = new Set(['group_admin', 'coordinator', 'member', 'listener_only']);
const VALID_BRIDGE_MODES = new Set(['online_gateway', 'offline_store_forward', 'dual']);
const VALID_BATTERY_POLICIES = new Set([
  'always_on_charging',
  'above_30_pct',
  'above_50_pct',
  'manual_only',
]);

function slugify(input: string): string {
  return (
    input
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 60) || `grup-${crypto.randomBytes(2).toString('hex')}`
  );
}

async function writeSiagaAudit(params: {
  tenantId: string;
  actorUserId?: string | null;
  actorDeviceId?: string | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  metadata?: Record<string, unknown> | null;
}) {
  await db.insert(siagaAuditLogs).values({
    tenantId: params.tenantId,
    actorUserId: params.actorUserId ?? null,
    actorDeviceId: params.actorDeviceId ?? null,
    action: params.action,
    entityType: params.entityType,
    entityId: params.entityId ?? null,
    metadataJson: params.metadata ?? null,
  });
}

function computeFreshnessState(recordedAt: Date): 'realtime' | 'last_known' | 'expired' {
  const ageSec = (Date.now() - recordedAt.getTime()) / 1000;
  if (ageSec <= 120) return 'realtime';
  if (ageSec <= 1800) return 'last_known';
  return 'expired';
}

/**
 * Ensures a tenant always has a default Siaga group ("Siaga Lingkungan Utama")
 * with default channels and enrolls active tenant members into it.
 */
let ensuredChannelPolicyColumn = false;

export async function ensureDefaultSiagaSetup(tenantId: string, actorUserId: string, tenantName: string) {
  if (!ensuredChannelPolicyColumn) {
    try {
      await pool.query(
        'ALTER TABLE siaga_channels ADD COLUMN IF NOT EXISTS ptt_admin_only BOOLEAN NOT NULL DEFAULT TRUE',
      );
      ensuredChannelPolicyColumn = true;
    } catch (err) {
      console.error('Ensure siaga_channels.ptt_admin_only error:', err);
    }
  }
  const existingGroups = await db
    .select()
    .from(siagaGroups)
    .where(and(eq(siagaGroups.tenantId, tenantId), eq(siagaGroups.isActive, true)));

  let defaultGroup = existingGroups.find((g) => g.isDefault) ?? existingGroups[0];

  if (!defaultGroup) {
    const [created] = await db
      .insert(siagaGroups)
      .values({
        tenantId,
        name: `Siaga ${tenantName}`,
        slug: 'siaga-lingkungan-utama',
        groupType: 'neighborhood_rt',
        description: 'Grup komunikasi utama, walkie-talkie ronda, dan tanggap darurat SOS lingkungan.',
        isDefault: true,
        isActive: true,
        pttMaxDurationSec: 30,
        sosEscalationSec: 120,
        bridgeEnabled: true,
        createdBy: actorUserId,
      })
      .returning();

    defaultGroup = created;

    await db.insert(siagaChannels).values([
      {
        tenantId,
        groupId: defaultGroup.id,
        name: 'Kanal Ronda Utama',
        channelCode: 'CH-01',
        channelType: 'ptt_voice',
        pttAdminOnly: true,
        priorityLevel: 1,
      },
      {
        tenantId,
        groupId: defaultGroup.id,
        name: 'Kanal Darurat Prioritas',
        channelCode: 'CH-SOS',
        channelType: 'emergency_override',
        pttAdminOnly: true,
        priorityLevel: 3,
      },
    ]);

    await writeSiagaAudit({
      tenantId,
      actorUserId,
      action: 'siaga.default_group_initialized',
      entityType: 'siaga_group',
      entityId: defaultGroup.id,
      metadata: { groupName: defaultGroup.name },
    });
  }

  // Ensure all active tenant memberships are enrolled in the default group
  const activeMembers = await db
    .select({
      membershipId: memberships.id,
      userId: memberships.userId,
      role: memberships.role,
    })
    .from(memberships)
    .where(and(eq(memberships.tenantId, tenantId), eq(memberships.status, 'active')));

  const existingGroupMembers = await db
    .select({ userId: siagaGroupMembers.userId })
    .from(siagaGroupMembers)
    .where(and(eq(siagaGroupMembers.tenantId, tenantId), eq(siagaGroupMembers.groupId, defaultGroup.id)));

  const enrolledSet = new Set(existingGroupMembers.map((m) => m.userId));
  const toInsert = activeMembers.filter((m) => !enrolledSet.has(m.userId));

  if (toInsert.length > 0) {
    await db
      .insert(siagaGroupMembers)
      .values(
        toInsert.map((m) => ({
          tenantId,
          groupId: defaultGroup.id,
          userId: m.userId,
          membershipId: m.membershipId,
          groupRole: m.role === 'rt_chair' ? 'group_admin' : m.role === 'staff' ? 'coordinator' : 'member',
          canPtt: true,
          canSendSos: true,
          canShareLocation: true,
          canActAsBridge: m.role === 'rt_chair' || m.role === 'staff',
          canOverridePtt: m.role === 'rt_chair' || m.role === 'staff',
          status: 'active',
        })),
      )
      .onConflictDoNothing();

    for (const m of toInsert) {
      refreshClientGroupsForUser(tenantId, m.userId, defaultGroup.id, true);
    }
  }
}

async function assertGroupAccess(tenantId: string, groupId: string, userId: string, appRole: string) {
  const [group] = await db
    .select()
    .from(siagaGroups)
    .where(and(eq(siagaGroups.id, groupId), eq(siagaGroups.tenantId, tenantId)))
    .limit(1);

  if (!group) return null;

  const [member] = await db
    .select()
    .from(siagaGroupMembers)
    .where(
      and(
        eq(siagaGroupMembers.tenantId, tenantId),
        eq(siagaGroupMembers.groupId, groupId),
        eq(siagaGroupMembers.userId, userId),
        eq(siagaGroupMembers.status, 'active'),
      ),
    )
    .limit(1);

  if (!member && appRole !== 'rt_chair') {
    return null;
  }

  return { group, member: member ?? null };
}

// ============================================================================
// 1. BOOTSTRAP & SUMMARY
// ============================================================================
siagaRouter.get('/bootstrap', requireAuth, requireTenantRole(), async (req: AuthRequest, res) => {
  try {
    const ctx = req.tenantContext!;
    const user = req.dbUser!;

    await ensureDefaultSiagaSetup(ctx.tenantId, user.id, ctx.tenantName);

    const allGroups = await db
      .select()
      .from(siagaGroups)
      .where(and(eq(siagaGroups.tenantId, ctx.tenantId), eq(siagaGroups.isActive, true)))
      .orderBy(desc(siagaGroups.isDefault), siagaGroups.createdAt);

    const myGroupMemberships = await db
      .select()
      .from(siagaGroupMembers)
      .where(
        and(
          eq(siagaGroupMembers.tenantId, ctx.tenantId),
          eq(siagaGroupMembers.userId, user.id),
          eq(siagaGroupMembers.status, 'active'),
        ),
      );

    const myGroupMap = new Map(myGroupMemberships.map((m) => [m.groupId, m]));
    const visibleGroups =
      ctx.role === 'rt_chair'
        ? allGroups
        : allGroups.filter((g) => myGroupMap.has(g.id));

    const visibleGroupIds = visibleGroups.map((g) => g.id);

    const channels =
      visibleGroupIds.length > 0
        ? await db
            .select()
            .from(siagaChannels)
            .where(
              and(
                eq(siagaChannels.tenantId, ctx.tenantId),
                inArray(siagaChannels.groupId, visibleGroupIds),
                eq(siagaChannels.isActive, true),
              ),
            )
            .orderBy(siagaChannels.priorityLevel, siagaChannels.createdAt)
        : [];

    const activeSosRows =
      visibleGroupIds.length > 0
        ? await db
            .select({
              id: siagaSosAlerts.id,
              groupId: siagaSosAlerts.groupId,
              senderUserId: siagaSosAlerts.senderUserId,
              senderName: users.fullName,
              emergencyType: siagaSosAlerts.emergencyType,
              severity: siagaSosAlerts.severity,
              title: siagaSosAlerts.title,
              description: siagaSosAlerts.description,
              latitude: siagaSosAlerts.latitude,
              longitude: siagaSosAlerts.longitude,
              locationFreshness: siagaSosAlerts.locationFreshness,
              status: siagaSosAlerts.status,
              escalationLevel: siagaSosAlerts.escalationLevel,
              originMode: siagaSosAlerts.originMode,
              triggeredAt: siagaSosAlerts.triggeredAt,
              acknowledgedAt: siagaSosAlerts.acknowledgedAt,
            })
            .from(siagaSosAlerts)
            .innerJoin(users, eq(siagaSosAlerts.senderUserId, users.id))
            .where(
              and(
                eq(siagaSosAlerts.tenantId, ctx.tenantId),
                inArray(siagaSosAlerts.groupId, visibleGroupIds),
                inArray(siagaSosAlerts.status, ['triggered', 'acknowledged', 'responding']),
              ),
            )
            .orderBy(desc(siagaSosAlerts.triggeredAt))
        : [];

    const [myStatus] = await db
      .select()
      .from(siagaMemberStatus)
      .where(and(eq(siagaMemberStatus.tenantId, ctx.tenantId), eq(siagaMemberStatus.userId, user.id)))
      .limit(1);

    const allStatuses = await db
      .select({
        userId: siagaMemberStatus.userId,
        fullName: users.fullName,
        safetyStatus: siagaMemberStatus.safetyStatus,
        statusNote: siagaMemberStatus.statusNote,
        clientUpdatedAt: siagaMemberStatus.clientUpdatedAt,
        expiresAt: siagaMemberStatus.expiresAt,
      })
      .from(siagaMemberStatus)
      .innerJoin(users, eq(siagaMemberStatus.userId, users.id))
      .where(eq(siagaMemberStatus.tenantId, ctx.tenantId));

    const now = Date.now();
    const statusList = allStatuses.map((s) => ({
      ...s,
      isStale: new Date(s.expiresAt).getTime() < now,
    }));

    const devices = await db
      .select({
        id: siagaDevices.id,
        userId: siagaDevices.userId,
        deviceUuid: siagaDevices.deviceUuid,
        deviceName: siagaDevices.deviceName,
        platform: siagaDevices.platform,
        trustStatus: siagaDevices.trustStatus,
        supportsWifiDirect: siagaDevices.supportsWifiDirect,
        supportsBle: siagaDevices.supportsBle,
        lastSeenAt: siagaDevices.lastSeenAt,
      })
      .from(siagaDevices)
      .where(and(eq(siagaDevices.tenantId, ctx.tenantId), eq(siagaDevices.userId, user.id)));

    const bridgeNodes = await db
      .select()
      .from(siagaBridgeNodes)
      .where(and(eq(siagaBridgeNodes.tenantId, ctx.tenantId), eq(siagaBridgeNodes.isBridgeEnabled, true)));

    res.json({
      me: {
        userId: user.id,
        fullName: user.fullName,
        role: ctx.role,
        tenantId: ctx.tenantId,
        tenantName: ctx.tenantName,
        safetyStatus: myStatus
          ? {
              safetyStatus: myStatus.safetyStatus,
              statusNote: myStatus.statusNote,
              clientUpdatedAt: myStatus.clientUpdatedAt,
              expiresAt: myStatus.expiresAt,
              isStale: new Date(myStatus.expiresAt).getTime() < now,
            }
          : null,
      },
      groups: visibleGroups.map((g) => ({
        ...g,
        myMembership: myGroupMap.get(g.id) ?? null,
        channels: channels.filter((c) => c.groupId === g.id),
      })),
      activeSos: activeSosRows,
      memberStatuses: statusList,
      myDevices: devices,
      activeBridgeCount: bridgeNodes.length,
      onlineUsers: getOnlineUsersForTenant(ctx.tenantId),
      activeFloors: getActiveFloorSnapshot(ctx.tenantId),
      sosWindow: getSosWindowStatus(),
    });
  } catch (error) {
    console.error('Siaga bootstrap error:', error);
    res.status(500).json({ error: { code: 'INTERNAL_ERROR', message: 'Gagal memuat modul RuangRT Siaga.' } });
  }
});

// ============================================================================
// 2. DEVICES (Registration, Listing, Revocation)
// ============================================================================
siagaRouter.post('/devices/register', requireAuth, requireTenantRole(), async (req: AuthRequest, res) => {
  try {
    const ctx = req.tenantContext!;
    const user = req.dbUser!;
    const {
      deviceUuid,
      deviceName,
      platform = 'web_pwa',
      osVersion,
      appVersion = '1.0.0',
      publicIdentityKey,
      publicSigningKey,
      supportsWifiDirect = false,
      supportsBle = false,
      supportsWifiAware = false,
      batteryOptimizationExempt = false,
    } = req.body ?? {};

    if (!deviceUuid || typeof deviceUuid !== 'string' || deviceUuid.trim().length < 6) {
      res.status(400).json({ error: { code: 'INVALID_DEVICE_UUID', message: 'deviceUuid tidak valid.' } });
      return;
    }

    const safeName =
      typeof deviceName === 'string' && deviceName.trim().length > 0
        ? deviceName.trim().slice(0, 120)
        : `Perangkat ${user.fullName}`;
    const safePlatform = platform === 'android' ? 'android' : 'web_pwa';
    const idKey =
      typeof publicIdentityKey === 'string' && publicIdentityKey.trim().length > 8
        ? publicIdentityKey.trim()
        : `web_pub_${crypto.createHash('sha256').update(deviceUuid).digest('hex').slice(0, 32)}`;
    const signKey =
      typeof publicSigningKey === 'string' && publicSigningKey.trim().length > 8
        ? publicSigningKey.trim()
        : `web_sign_${crypto.createHash('sha256').update(deviceUuid + user.id).digest('hex').slice(0, 32)}`;

    const [device] = await db
      .insert(siagaDevices)
      .values({
        tenantId: ctx.tenantId,
        userId: user.id,
        deviceUuid: deviceUuid.trim(),
        deviceName: safeName,
        platform: safePlatform,
        osVersion: typeof osVersion === 'string' ? osVersion.slice(0, 40) : null,
        appVersion: typeof appVersion === 'string' ? appVersion.slice(0, 30) : '1.0.0',
        publicIdentityKey: idKey,
        publicSigningKey: signKey,
        supportsWifiDirect: Boolean(supportsWifiDirect),
        supportsBle: Boolean(supportsBle),
        supportsWifiAware: Boolean(supportsWifiAware),
        batteryOptimizationExempt: Boolean(batteryOptimizationExempt),
        trustStatus: 'trusted',
        lastSeenAt: new Date(),
      })
      .onConflictDoUpdate({
        target: [siagaDevices.tenantId, siagaDevices.userId, siagaDevices.deviceUuid],
        set: {
          deviceName: safeName,
          osVersion: typeof osVersion === 'string' ? osVersion.slice(0, 40) : null,
          lastSeenAt: new Date(),
          updatedAt: new Date(),
        },
      })
      .returning();

    await writeSiagaAudit({
      tenantId: ctx.tenantId,
      actorUserId: user.id,
      actorDeviceId: device.id,
      action: 'device.registered',
      entityType: 'siaga_device',
      entityId: device.id,
      metadata: { platform: device.platform, deviceName: device.deviceName },
    });

    res.status(201).json({ device });
  } catch (error) {
    console.error('Register siaga device error:', error);
    res.status(500).json({ error: { code: 'INTERNAL_ERROR', message: 'Gagal mendaftarkan perangkat Siaga.' } });
  }
});

siagaRouter.get('/devices', requireAuth, requireTenantRole(), async (req: AuthRequest, res) => {
  try {
    const ctx = req.tenantContext!;
    const user = req.dbUser!;

    const baseQuery = db
      .select({
        id: siagaDevices.id,
        userId: siagaDevices.userId,
        ownerName: users.fullName,
        deviceUuid: siagaDevices.deviceUuid,
        deviceName: siagaDevices.deviceName,
        platform: siagaDevices.platform,
        osVersion: siagaDevices.osVersion,
        supportsWifiDirect: siagaDevices.supportsWifiDirect,
        supportsBle: siagaDevices.supportsBle,
        trustStatus: siagaDevices.trustStatus,
        lastSeenAt: siagaDevices.lastSeenAt,
        createdAt: siagaDevices.createdAt,
      })
      .from(siagaDevices)
      .innerJoin(users, eq(siagaDevices.userId, users.id));

    const rows =
      ctx.role === 'rt_chair' || ctx.role === 'staff'
        ? await baseQuery.where(eq(siagaDevices.tenantId, ctx.tenantId)).orderBy(desc(siagaDevices.lastSeenAt))
        : await baseQuery
            .where(and(eq(siagaDevices.tenantId, ctx.tenantId), eq(siagaDevices.userId, user.id)))
            .orderBy(desc(siagaDevices.lastSeenAt));

    res.json({ devices: rows });
  } catch (error) {
    console.error('List devices error:', error);
    res.status(500).json({ error: { code: 'INTERNAL_ERROR', message: 'Gagal memuat daftar perangkat.' } });
  }
});

siagaRouter.post('/devices/:id/revoke', requireAuth, requireTenantRole(), async (req: AuthRequest, res) => {
  try {
    const ctx = req.tenantContext!;
    const user = req.dbUser!;
    const deviceId = req.params.id;

    const [device] = await db
      .select()
      .from(siagaDevices)
      .where(and(eq(siagaDevices.id, deviceId), eq(siagaDevices.tenantId, ctx.tenantId)))
      .limit(1);

    if (!device) {
      res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Perangkat tidak ditemukan.' } });
      return;
    }

    if (device.userId !== user.id && ctx.role !== 'rt_chair') {
      res.status(403).json({ error: { code: 'FORBIDDEN', message: 'Anda tidak berhak mencabut perangkat ini.' } });
      return;
    }

    const [updated] = await db
      .update(siagaDevices)
      .set({ trustStatus: 'revoked', updatedAt: new Date() })
      .where(eq(siagaDevices.id, device.id))
      .returning();

    // Disable bridge node if attached to this device
    await db
      .update(siagaBridgeNodes)
      .set({ isBridgeEnabled: false, currentHealthStatus: 'offline', updatedAt: new Date() })
      .where(and(eq(siagaBridgeNodes.tenantId, ctx.tenantId), eq(siagaBridgeNodes.deviceId, device.id)));

    await writeSiagaAudit({
      tenantId: ctx.tenantId,
      actorUserId: user.id,
      action: 'device.revoked',
      entityType: 'siaga_device',
      entityId: device.id,
      metadata: { deviceName: device.deviceName, reason: req.body?.reason ?? 'Dicabut oleh pengguna/pengurus' },
    });

    res.json({ device: updated });
  } catch (error) {
    console.error('Revoke device error:', error);
    res.status(500).json({ error: { code: 'INTERNAL_ERROR', message: 'Gagal mencabut perangkat.' } });
  }
});

// ============================================================================
// 3. GROUPS, CHANNELS & MEMBERS GOVERNANCE
// ============================================================================
siagaRouter.post(
  '/groups',
  requireAuth,
  requireTenantRole(['rt_chair', 'staff']),
  async (req: AuthRequest, res) => {
    try {
      const ctx = req.tenantContext!;
      const user = req.dbUser!;
      const {
        name,
        groupType = 'custom',
        description = '',
        pttMaxDurationSec = 30,
        sosEscalationSec = 120,
        bridgeEnabled = true,
      } = req.body ?? {};

      if (!name || typeof name !== 'string' || name.trim().length < 3) {
        res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Nama grup minimal 3 karakter.' } });
        return;
      }

      const safeType = VALID_GROUP_TYPES.has(groupType) ? groupType : 'custom';
      const safePttSec = Math.min(60, Math.max(10, Number(pttMaxDurationSec) || 30));
      const safeSosSec = Math.min(600, Math.max(30, Number(sosEscalationSec) || 120));
      const slug = `${slugify(name)}-${crypto.randomBytes(2).toString('hex')}`;

      const [group] = await db
        .insert(siagaGroups)
        .values({
          tenantId: ctx.tenantId,
          name: name.trim(),
          slug,
          groupType: safeType,
          description: typeof description === 'string' ? description.trim() : null,
          pttMaxDurationSec: safePttSec,
          sosEscalationSec: safeSosSec,
          bridgeEnabled: Boolean(bridgeEnabled),
          createdBy: user.id,
        })
        .returning();

      const [channel] = await db
        .insert(siagaChannels)
        .values({
          tenantId: ctx.tenantId,
          groupId: group.id,
          name: 'Kanal Utama',
          channelCode: 'CH-01',
          channelType: 'ptt_voice',
          pttAdminOnly: true,
          priorityLevel: 1,
        })
        .returning();

      await db.insert(siagaGroupMembers).values({
        tenantId: ctx.tenantId,
        groupId: group.id,
        userId: user.id,
        membershipId: ctx.membershipId,
        groupRole: 'group_admin',
        canPtt: true,
        canSendSos: true,
        canShareLocation: true,
        canActAsBridge: true,
        canOverridePtt: true,
        status: 'active',
      });

      refreshClientGroupsForUser(ctx.tenantId, user.id, group.id, true);

      await writeSiagaAudit({
        tenantId: ctx.tenantId,
        actorUserId: user.id,
        action: 'group.created',
        entityType: 'siaga_group',
        entityId: group.id,
        metadata: { name: group.name, groupType: group.groupType },
      });

      res.status(201).json({ group: { ...group, channels: [channel] } });
    } catch (error) {
      console.error('Create siaga group error:', error);
      res.status(500).json({ error: { code: 'INTERNAL_ERROR', message: 'Gagal membuat grup Siaga.' } });
    }
  },
);

siagaRouter.get('/groups/:id/members', requireAuth, requireTenantRole(), async (req: AuthRequest, res) => {
  try {
    const ctx = req.tenantContext!;
    const user = req.dbUser!;
    const groupId = req.params.id;

    const access = await assertGroupAccess(ctx.tenantId, groupId, user.id, ctx.role);
    if (!access) {
      res.status(403).json({ error: { code: 'FORBIDDEN_GROUP_ACCESS', message: 'Akses grup ditolak.' } });
      return;
    }

    const rows = await db
      .select({
        id: siagaGroupMembers.id,
        userId: siagaGroupMembers.userId,
        fullName: users.fullName,
        email: users.email,
        tenantRole: memberships.role,
        groupRole: siagaGroupMembers.groupRole,
        canPtt: siagaGroupMembers.canPtt,
        canSendSos: siagaGroupMembers.canSendSos,
        canShareLocation: siagaGroupMembers.canShareLocation,
        canActAsBridge: siagaGroupMembers.canActAsBridge,
        canOverridePtt: siagaGroupMembers.canOverridePtt,
        isMutedByAdmin: siagaGroupMembers.isMutedByAdmin,
        status: siagaGroupMembers.status,
        joinedAt: siagaGroupMembers.joinedAt,
      })
      .from(siagaGroupMembers)
      .innerJoin(users, eq(siagaGroupMembers.userId, users.id))
      .innerJoin(memberships, eq(siagaGroupMembers.membershipId, memberships.id))
      .where(
        and(
          eq(siagaGroupMembers.tenantId, ctx.tenantId),
          eq(siagaGroupMembers.groupId, groupId),
          eq(siagaGroupMembers.status, 'active'),
        ),
      );

    // Also provide tenant users who can be added if requester is admin
    const allTenantMembers = await db
      .select({
        membershipId: memberships.id,
        userId: memberships.userId,
        fullName: users.fullName,
        role: memberships.role,
      })
      .from(memberships)
      .innerJoin(users, eq(memberships.userId, users.id))
      .where(and(eq(memberships.tenantId, ctx.tenantId), eq(memberships.status, 'active')));

    const enrolledIds = new Set(rows.map((r) => r.userId));
    const availableToAdd = allTenantMembers.filter((m) => !enrolledIds.has(m.userId));

    res.json({ members: rows, availableToAdd });
  } catch (error) {
    console.error('Get group members error:', error);
    res.status(500).json({ error: { code: 'INTERNAL_ERROR', message: 'Gagal memuat anggota grup.' } });
  }
});

siagaRouter.post('/groups/:id/members', requireAuth, requireTenantRole(), async (req: AuthRequest, res) => {
  try {
    const ctx = req.tenantContext!;
    const user = req.dbUser!;
    const groupId = req.params.id;
    const { targetUserId, groupRole = 'member' } = req.body ?? {};

    const access = await assertGroupAccess(ctx.tenantId, groupId, user.id, ctx.role);
    if (!access || (ctx.role !== 'rt_chair' && access.member?.groupRole !== 'group_admin')) {
      res.status(403).json({ error: { code: 'FORBIDDEN', message: 'Hanya Ketua RT atau Admin Grup yang dapat menambah anggota.' } });
      return;
    }

    const [targetMembership] = await db
      .select()
      .from(memberships)
      .where(
        and(
          eq(memberships.tenantId, ctx.tenantId),
          eq(memberships.userId, String(targetUserId ?? '')),
          eq(memberships.status, 'active'),
        ),
      )
      .limit(1);

    if (!targetMembership) {
      res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Anggota aktif RT tidak ditemukan.' } });
      return;
    }

    const safeRole = VALID_GROUP_ROLES.has(groupRole) ? groupRole : 'member';
    const [added] = await db
      .insert(siagaGroupMembers)
      .values({
        tenantId: ctx.tenantId,
        groupId,
        userId: targetMembership.userId,
        membershipId: targetMembership.id,
        groupRole: safeRole,
        canPtt: safeRole !== 'listener_only',
        canSendSos: true,
        canShareLocation: true,
        canActAsBridge: safeRole === 'group_admin' || safeRole === 'coordinator',
        canOverridePtt: safeRole === 'group_admin' || safeRole === 'coordinator',
        status: 'active',
      })
      .onConflictDoUpdate({
        target: [siagaGroupMembers.tenantId, siagaGroupMembers.groupId, siagaGroupMembers.userId],
        set: { status: 'active', groupRole: safeRole, updatedAt: new Date() },
      })
      .returning();

    refreshClientGroupsForUser(ctx.tenantId, targetMembership.userId, groupId, true);

    await writeSiagaAudit({
      tenantId: ctx.tenantId,
      actorUserId: user.id,
      action: 'group.member_added',
      entityType: 'siaga_group_member',
      entityId: added.id,
      metadata: { groupId, targetUserId: targetMembership.userId, groupRole: safeRole },
    });

    res.status(201).json({ member: added });
  } catch (error) {
    console.error('Add group member error:', error);
    res.status(500).json({ error: { code: 'INTERNAL_ERROR', message: 'Gagal menambahkan anggota ke grup.' } });
  }
});

siagaRouter.patch(
  '/groups/:id/members/:memberId',
  requireAuth,
  requireTenantRole(),
  async (req: AuthRequest, res) => {
    try {
      const ctx = req.tenantContext!;
      const user = req.dbUser!;
      const groupId = req.params.id;
      const memberId = req.params.memberId;

      const access = await assertGroupAccess(ctx.tenantId, groupId, user.id, ctx.role);
      if (!access || (ctx.role !== 'rt_chair' && access.member?.groupRole !== 'group_admin')) {
        res.status(403).json({ error: { code: 'FORBIDDEN', message: 'Izin moderator grup diperlukan.' } });
        return;
      }

      const [existing] = await db
        .select()
        .from(siagaGroupMembers)
        .where(
          and(
            eq(siagaGroupMembers.id, memberId),
            eq(siagaGroupMembers.tenantId, ctx.tenantId),
            eq(siagaGroupMembers.groupId, groupId),
          ),
        )
        .limit(1);

      if (!existing) {
        res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Anggota grup tidak ditemukan.' } });
        return;
      }

      const body = req.body ?? {};
      const nextRole =
        typeof body.groupRole === 'string' && VALID_GROUP_ROLES.has(body.groupRole)
          ? body.groupRole
          : existing.groupRole;

      const [updated] = await db
        .update(siagaGroupMembers)
        .set({
          groupRole: nextRole,
          canPtt: typeof body.canPtt === 'boolean' ? body.canPtt : existing.canPtt,
          canActAsBridge:
            typeof body.canActAsBridge === 'boolean' ? body.canActAsBridge : existing.canActAsBridge,
          canOverridePtt:
            typeof body.canOverridePtt === 'boolean' ? body.canOverridePtt : existing.canOverridePtt,
          isMutedByAdmin:
            typeof body.isMutedByAdmin === 'boolean' ? body.isMutedByAdmin : existing.isMutedByAdmin,
          updatedAt: new Date(),
        })
        .where(eq(siagaGroupMembers.id, existing.id))
        .returning();

      await writeSiagaAudit({
        tenantId: ctx.tenantId,
        actorUserId: user.id,
        action: 'group.member_updated',
        entityType: 'siaga_group_member',
        entityId: updated.id,
        metadata: {
          groupId,
          groupRole: updated.groupRole,
          isMutedByAdmin: updated.isMutedByAdmin,
          canActAsBridge: updated.canActAsBridge,
        },
      });

      res.json({ member: updated });
    } catch (error) {
      console.error('Update group member error:', error);
      res.status(500).json({ error: { code: 'INTERNAL_ERROR', message: 'Gagal memperbarui izin anggota.' } });
    }
  },
);

siagaRouter.patch(
  '/channels/:id',
  requireAuth,
  requireTenantRole(),
  async (req: AuthRequest, res) => {
    try {
      const ctx = req.tenantContext!;
      const user = req.dbUser!;
      const channelId = req.params.id;

      const [existing] = await db
        .select()
        .from(siagaChannels)
        .where(and(eq(siagaChannels.id, channelId), eq(siagaChannels.tenantId, ctx.tenantId)))
        .limit(1);

      if (!existing) {
        res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Kanal Walkie-Talkie tidak ditemukan.' } });
        return;
      }

      const access = await assertGroupAccess(ctx.tenantId, existing.groupId, user.id, ctx.role);
      const canEdit = isSiagaBroadcastSpeakerRole(ctx.role, access?.member ?? null);
      if (!canEdit) {
        res.status(403).json({
          error: { code: 'FORBIDDEN', message: 'Hanya Pengurus RT yang dapat mengubah pengaturan kanal.' },
        });
        return;
      }

      const body = req.body ?? {};
      const nextPttAdminOnly =
        typeof body.pttAdminOnly === 'boolean' ? body.pttAdminOnly : existing.pttAdminOnly;
      const nextName =
        typeof body.name === 'string' && body.name.trim().length >= 2
          ? body.name.trim().slice(0, 100)
          : existing.name;

      const [updated] = await db
        .update(siagaChannels)
        .set({
          pttAdminOnly: nextPttAdminOnly,
          name: nextName,
        })
        .where(and(eq(siagaChannels.id, existing.id), eq(siagaChannels.tenantId, ctx.tenantId)))
        .returning();

      await writeSiagaAudit({
        tenantId: ctx.tenantId,
        actorUserId: user.id,
        action: 'channel.updated',
        entityType: 'siaga_channel',
        entityId: updated.id,
        metadata: {
          groupId: updated.groupId,
          channelCode: updated.channelCode,
          pttAdminOnly: updated.pttAdminOnly,
        },
      });

      broadcastToSiagaGroup(ctx.tenantId, updated.groupId, 'channel.updated', {
        channel: updated,
      });

      res.json({ channel: updated });
    } catch (error) {
      console.error('Update siaga channel error:', error);
      res.status(500).json({ error: { code: 'INTERNAL_ERROR', message: 'Gagal memperbarui pengaturan kanal.' } });
    }
  },
);

// ============================================================================
// 4. PTT FLOOR CONTROL FALLBACK & SESSION HISTORY
// ============================================================================
siagaRouter.get('/ptt/sessions', requireAuth, requireTenantRole(), async (req: AuthRequest, res) => {
  try {
    const ctx = req.tenantContext!;
    const groupId = typeof req.query.groupId === 'string' ? req.query.groupId : null;

    const whereCond = groupId
      ? and(eq(siagaPttSessions.tenantId, ctx.tenantId), eq(siagaPttSessions.groupId, groupId))
      : eq(siagaPttSessions.tenantId, ctx.tenantId);

    const rows = await db
      .select({
        id: siagaPttSessions.id,
        groupId: siagaPttSessions.groupId,
        channelId: siagaPttSessions.channelId,
        channelName: siagaChannels.name,
        speakerUserId: siagaPttSessions.speakerUserId,
        speakerName: users.fullName,
        transportMode: siagaPttSessions.transportMode,
        priority: siagaPttSessions.priority,
        startedAt: siagaPttSessions.startedAt,
        endedAt: siagaPttSessions.endedAt,
        durationMs: siagaPttSessions.durationMs,
        terminationReason: siagaPttSessions.terminationReason,
      })
      .from(siagaPttSessions)
      .innerJoin(users, eq(siagaPttSessions.speakerUserId, users.id))
      .innerJoin(siagaChannels, eq(siagaPttSessions.channelId, siagaChannels.id))
      .where(whereCond)
      .orderBy(desc(siagaPttSessions.startedAt))
      .limit(30);

    res.json({
      sessions: rows,
      activeFloors: getActiveFloorSnapshot(ctx.tenantId),
    });
  } catch (error) {
    console.error('List PTT sessions error:', error);
    res.status(500).json({ error: { code: 'INTERNAL_ERROR', message: 'Gagal memuat riwayat PTT.' } });
  }
});

siagaRouter.post('/ptt/floor/request', requireAuth, requireTenantRole(), async (req: AuthRequest, res) => {
  try {
    const ctx = req.tenantContext!;
    const user = req.dbUser!;
    const { groupId, channelId, priority = 'normal', clientSessionId } = req.body ?? {};
    const result = await requestPttFloor({
      tenantId: ctx.tenantId,
      userId: user.id,
      fullName: user.fullName,
      role: ctx.role,
      deviceId: null,
      groupId: String(groupId ?? ''),
      channelId: String(channelId ?? ''),
      priority: priority === 'emergency' || priority === 'urgent' ? priority : 'normal',
      clientSessionId: typeof clientSessionId === 'string' ? clientSessionId : undefined,
    });

    if (!result.granted) {
      const status = result.reason === 'PTT_ADMIN_ONLY_CHANNEL' || result.reason === 'PTT_MUTED_OR_FORBIDDEN' ? 403 : 409;
      res.status(status).json({
        error: {
          code: result.reason,
          message:
            result.reason === 'CHANNEL_BUSY'
              ? `Saluran sedang dipakai oleh ${result.currentSpeakerName ?? 'anggota lain'}.`
              : result.reason === 'PTT_ADMIN_ONLY_CHANNEL'
                ? 'Kanal ini mode Siaran Pengurus RT. Hanya admin/pengurus yang dapat berbicara di Walkie-Talkie.'
                : 'Hak bicara PTT tidak tersedia saat ini.',
        },
      });
      return;
    }

    res.json({
      pttSessionId: result.floor.pttSessionId,
      expiresAt: new Date(result.floor.expiresAt).toISOString(),
      maxDurationSec: result.floor.maxDurationSec,
    });
  } catch (error) {
    console.error('PTT floor request error:', error);
    res.status(500).json({ error: { code: 'INTERNAL_ERROR', message: 'Gagal meminta hak bicara PTT.' } });
  }
});

siagaRouter.post('/ptt/floor/release', requireAuth, requireTenantRole(), async (req: AuthRequest, res) => {
  try {
    const user = req.dbUser!;
    const { channelId } = req.body ?? {};
    const released = await releasePttFloor(String(channelId ?? ''), 'released', user.id);
    res.json({ released });
  } catch (error) {
    console.error('PTT floor release error:', error);
    res.status(500).json({ error: { code: 'INTERNAL_ERROR', message: 'Gagal melepas hak bicara PTT.' } });
  }
});

// ============================================================================
// 5. CHAT MESSAGES & RECEIPTS (Idempotent + Store-and-Forward Ready)
// ============================================================================
siagaRouter.get('/groups/:id/messages', requireAuth, requireTenantRole(), async (req: AuthRequest, res) => {
  try {
    const ctx = req.tenantContext!;
    const user = req.dbUser!;
    const groupId = req.params.id;

    const access = await assertGroupAccess(ctx.tenantId, groupId, user.id, ctx.role);
    if (!access) {
      res.status(403).json({ error: { code: 'FORBIDDEN_GROUP_ACCESS', message: 'Anda tidak tergabung di grup ini.' } });
      return;
    }

    const rows = await db
      .select({
        id: siagaMessages.id,
        groupId: siagaMessages.groupId,
        senderUserId: siagaMessages.senderUserId,
        senderName: users.fullName,
        clientMessageId: siagaMessages.clientMessageId,
        messageType: siagaMessages.messageType,
        ciphertextPayload: siagaMessages.ciphertextPayload,
        metadataJson: siagaMessages.metadataJson,
        originMode: siagaMessages.originMode,
        hopCount: siagaMessages.hopCount,
        originCreatedAt: siagaMessages.originCreatedAt,
        serverReceivedAt: siagaMessages.serverReceivedAt,
      })
      .from(siagaMessages)
      .innerJoin(users, eq(siagaMessages.senderUserId, users.id))
      .where(and(eq(siagaMessages.tenantId, ctx.tenantId), eq(siagaMessages.groupId, groupId)))
      .orderBy(desc(siagaMessages.originCreatedAt))
      .limit(80);

    const msgIds = rows.map((r) => r.id);
    const receipts =
      msgIds.length > 0
        ? await db
            .select({
              messageId: siagaMessageReceipts.messageId,
              status: siagaMessageReceipts.status,
              recipientUserId: siagaMessageReceipts.recipientUserId,
            })
            .from(siagaMessageReceipts)
            .where(and(eq(siagaMessageReceipts.tenantId, ctx.tenantId), inArray(siagaMessageReceipts.messageId, msgIds)))
        : [];

    const receiptMap = new Map<string, { delivered: number; read: number }>();
    for (const r of receipts) {
      const curr = receiptMap.get(r.messageId) ?? { delivered: 0, read: 0 };
      if (r.status === 'read') {
        curr.read += 1;
        curr.delivered += 1;
      } else if (r.status === 'delivered') {
        curr.delivered += 1;
      }
      receiptMap.set(r.messageId, curr);
    }

    res.json({
      messages: rows.reverse().map((m) => ({
        ...m,
        receiptSummary: receiptMap.get(m.id) ?? { delivered: 0, read: 0 },
      })),
    });
  } catch (error) {
    console.error('List messages error:', error);
    res.status(500).json({ error: { code: 'INTERNAL_ERROR', message: 'Gagal memuat percakapan grup.' } });
  }
});

siagaRouter.post('/groups/:id/messages', requireAuth, requireTenantRole(), async (req: AuthRequest, res) => {
  try {
    const ctx = req.tenantContext!;
    const user = req.dbUser!;
    const groupId = req.params.id;

    if (!checkRateLimit(`${ctx.tenantId}:${user.id}:chat`, 40, 60_000)) {
      res.status(429).json({ error: { code: 'RATE_LIMITED', message: 'Terlalu banyak pesan dalam 1 menit.' } });
      return;
    }

    const access = await assertGroupAccess(ctx.tenantId, groupId, user.id, ctx.role);
    if (!access) {
      res.status(403).json({ error: { code: 'FORBIDDEN_GROUP_ACCESS', message: 'Anda tidak tergabung di grup ini.' } });
      return;
    }

    const {
      clientMessageId,
      messageType = 'text',
      content,
      metadataJson = null,
      originMode = 'online',
      originCreatedAt,
    } = req.body ?? {};

    const cleanContent = typeof content === 'string' ? content.trim() : '';
    if (!cleanContent || cleanContent.length > 2000) {
      res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Isi pesan wajib 1–2000 karakter.' } });
      return;
    }

    const cid =
      typeof clientMessageId === 'string' && /^[0-9a-f-]{36}$/i.test(clientMessageId)
        ? clientMessageId
        : crypto.randomUUID();

    // Idempotency check
    const [existing] = await db
      .select()
      .from(siagaMessages)
      .where(
        and(
          eq(siagaMessages.tenantId, ctx.tenantId),
          eq(siagaMessages.senderUserId, user.id),
          eq(siagaMessages.clientMessageId, cid),
        ),
      )
      .limit(1);

    if (existing) {
      res.status(200).json({
        message: { ...existing, senderName: user.fullName, deduplicated: true },
      });
      return;
    }

    const safeType = ['text', 'location', 'sos_ref', 'system'].includes(messageType)
      ? messageType
      : 'text';
    const safeOrigin = ['online', 'wifi_direct', 'bridge_relay'].includes(originMode)
      ? originMode
      : 'online';

    const [created] = await db
      .insert(siagaMessages)
      .values({
        tenantId: ctx.tenantId,
        groupId,
        senderUserId: user.id,
        clientMessageId: cid,
        messageType: safeType,
        encryptionScheme: 'tls_server',
        ciphertextPayload: cleanContent,
        metadataJson: metadataJson && typeof metadataJson === 'object' ? metadataJson : null,
        originMode: safeOrigin,
        originCreatedAt: originCreatedAt ? new Date(originCreatedAt) : new Date(),
      })
      .returning();

    const payload = {
      ...created,
      senderName: user.fullName,
      receiptSummary: { delivered: 0, read: 0 },
    };

    broadcastToSiagaGroup(ctx.tenantId, groupId, 'chat.message', payload);

    res.status(201).json({ message: payload });
  } catch (error) {
    console.error('Send siaga message error:', error);
    res.status(500).json({ error: { code: 'INTERNAL_ERROR', message: 'Gagal mengirim pesan.' } });
  }
});

siagaRouter.post('/messages/receipts/batch', requireAuth, requireTenantRole(), async (req: AuthRequest, res) => {
  try {
    const ctx = req.tenantContext!;
    const user = req.dbUser!;
    const messageIds = Array.isArray(req.body?.messageIds) ? req.body.messageIds.slice(0, 50) : [];
    const status = req.body?.status === 'read' ? 'read' : 'delivered';

    if (messageIds.length === 0) {
      res.json({ updated: 0 });
      return;
    }

    const validMsgs = await db
      .select({ id: siagaMessages.id, groupId: siagaMessages.groupId })
      .from(siagaMessages)
      .where(and(eq(siagaMessages.tenantId, ctx.tenantId), inArray(siagaMessages.id, messageIds)));

    const now = new Date();
    for (const m of validMsgs) {
      await db
        .insert(siagaMessageReceipts)
        .values({
          tenantId: ctx.tenantId,
          messageId: m.id,
          recipientUserId: user.id,
          status,
          deliveredAt: now,
          readAt: status === 'read' ? now : null,
          updatedAt: now,
        })
        .onConflictDoUpdate({
          target: [
            siagaMessageReceipts.tenantId,
            siagaMessageReceipts.messageId,
            siagaMessageReceipts.recipientUserId,
          ],
          set: {
            status,
            readAt: status === 'read' ? now : undefined,
            updatedAt: now,
          },
        });
    }

    res.json({ updated: validMsgs.length });
  } catch (error) {
    console.error('Batch receipt error:', error);
    res.status(500).json({ error: { code: 'INTERNAL_ERROR', message: 'Gagal memperbarui status baca pesan.' } });
  }
});

// ============================================================================
// 6. SOS DARURAT (Trigger, List, ACK, Respond, Escalate, Resolve)
// ============================================================================
siagaRouter.get('/sos', requireAuth, requireTenantRole(), async (req: AuthRequest, res) => {
  try {
    const ctx = req.tenantContext!;
    const statusFilter = typeof req.query.status === 'string' ? req.query.status : 'all';
    const typeFilter = typeof req.query.emergencyType === 'string' ? req.query.emergencyType : 'all';

    const alerts = await db
      .select({
        id: siagaSosAlerts.id,
        groupId: siagaSosAlerts.groupId,
        groupName: siagaGroups.name,
        senderUserId: siagaSosAlerts.senderUserId,
        senderName: users.fullName,
        emergencyType: siagaSosAlerts.emergencyType,
        severity: siagaSosAlerts.severity,
        title: siagaSosAlerts.title,
        description: siagaSosAlerts.description,
        latitude: siagaSosAlerts.latitude,
        longitude: siagaSosAlerts.longitude,
        accuracyMeters: siagaSosAlerts.accuracyMeters,
        locationFreshness: siagaSosAlerts.locationFreshness,
        status: siagaSosAlerts.status,
        escalationLevel: siagaSosAlerts.escalationLevel,
        originMode: siagaSosAlerts.originMode,
        hopCount: siagaSosAlerts.hopCount,
        triggeredAt: siagaSosAlerts.triggeredAt,
        acknowledgedAt: siagaSosAlerts.acknowledgedAt,
        resolvedAt: siagaSosAlerts.resolvedAt,
        resolutionNote: siagaSosAlerts.resolutionNote,
      })
      .from(siagaSosAlerts)
      .innerJoin(users, eq(siagaSosAlerts.senderUserId, users.id))
      .innerJoin(siagaGroups, eq(siagaSosAlerts.groupId, siagaGroups.id))
      .where(eq(siagaSosAlerts.tenantId, ctx.tenantId))
      .orderBy(desc(siagaSosAlerts.triggeredAt))
      .limit(100);

    const filtered = alerts.filter((a) => {
      if (statusFilter !== 'all' && a.status !== statusFilter) return false;
      if (typeFilter !== 'all' && a.emergencyType !== typeFilter) return false;
      return true;
    });

    const alertIds = filtered.map((a) => a.id);
    const responses =
      alertIds.length > 0
        ? await db
            .select({
              id: siagaSosResponses.id,
              sosAlertId: siagaSosResponses.sosAlertId,
              responderUserId: siagaSosResponses.responderUserId,
              responderName: users.fullName,
              responseType: siagaSosResponses.responseType,
              etaMinutes: siagaSosResponses.etaMinutes,
              note: siagaSosResponses.note,
              respondedAt: siagaSosResponses.respondedAt,
            })
            .from(siagaSosResponses)
            .innerJoin(users, eq(siagaSosResponses.responderUserId, users.id))
            .where(
              and(
                eq(siagaSosResponses.tenantId, ctx.tenantId),
                inArray(siagaSosResponses.sosAlertId, alertIds),
              ),
            )
            .orderBy(siagaSosResponses.respondedAt)
        : [];

    const respMap = new Map<string, typeof responses>();
    for (const r of responses) {
      const arr = respMap.get(r.sosAlertId) ?? [];
      arr.push(r);
      respMap.set(r.sosAlertId, arr);
    }

    res.json({
      alerts: filtered.map((a) => ({
        ...a,
        responses: respMap.get(a.id) ?? [],
      })),
    });
  } catch (error) {
    console.error('List SOS alerts error:', error);
    res.status(500).json({ error: { code: 'INTERNAL_ERROR', message: 'Gagal memuat riwayat SOS.' } });
  }
});

async function createSosAlertForUser(params: {
  tenantId: string;
  user: { id: string; fullName: string };
  role: string;
  body: Record<string, unknown>;
}): Promise<
  | { ok: true; status: 200 | 201; alert: Record<string, unknown>; deduplicated: boolean }
  | { ok: false; status: number; code: string; message: string }
> {
  const { tenantId, user, role, body } = params;
  const {
    groupId,
    clientSosId,
    emergencyType,
    title,
    description,
    latitude,
    longitude,
    accuracyMeters,
    locationFreshness = 'unavailable',
    originMode = 'online',
    triggeredAt,
  } = body ?? {};

  if (typeof emergencyType !== 'string' || !VALID_EMERGENCY_TYPES.has(emergencyType)) {
    return { ok: false, status: 400, code: 'INVALID_EMERGENCY_TYPE', message: 'Kategori darurat tidak valid.' };
  }

  const access = await assertGroupAccess(tenantId, String(groupId ?? ''), user.id, role);
  if (!access) {
    return { ok: false, status: 403, code: 'FORBIDDEN_GROUP_ACCESS', message: 'Anda bukan anggota grup tujuan SOS.' };
  }

  if (access.member && !access.member.canSendSos) {
    return { ok: false, status: 403, code: 'SOS_FORBIDDEN', message: 'Izin pengiriman SOS dinonaktifkan pada akun Anda.' };
  }

  const sosWindow = getSosWindowStatus();
  if (!sosWindow.isOpen) {
    return {
      ok: false,
      status: 403,
      code: 'SOS_OUTSIDE_HOURS',
      message: `Pengiriman SOS hanya aktif pukul ${sosWindow.startTime} – ${sosWindow.endTime} WIB (saat ini ${sosWindow.currentTimeWib} WIB). Di luar jam tersebut, silakan gunakan fitur Chat atau Status Keselamatan.`,
    };
  }

  const cid =
    typeof clientSosId === 'string' && /^[0-9a-f-]{36}$/i.test(clientSosId)
      ? clientSosId
      : crypto.randomUUID();

  const [existing] = await db
    .select()
    .from(siagaSosAlerts)
    .where(
      and(
        eq(siagaSosAlerts.tenantId, tenantId),
        eq(siagaSosAlerts.senderUserId, user.id),
        eq(siagaSosAlerts.clientSosId, cid),
      ),
    )
    .limit(1);

  if (existing) {
    return { ok: true, status: 200, alert: existing, deduplicated: true };
  }

  const latNum = typeof latitude === 'number' && Number.isFinite(latitude) ? latitude.toFixed(6) : null;
  const lngNum = typeof longitude === 'number' && Number.isFinite(longitude) ? longitude.toFixed(6) : null;
  const safeFreshness =
    latNum && lngNum && typeof locationFreshness === 'string' && ['realtime', 'last_known'].includes(locationFreshness)
      ? locationFreshness
      : 'unavailable';

  const escSec = access.group.sosEscalationSec || 120;
  const parsedTrigger = typeof triggeredAt === 'string' ? new Date(triggeredAt) : new Date();
  const triggerDate = Number.isNaN(parsedTrigger.getTime()) ? new Date() : parsedTrigger;
  const nextEscalationAt = new Date(triggerDate.getTime() + escSec * 1000);

  const [alert] = await db
    .insert(siagaSosAlerts)
    .values({
      tenantId,
      groupId: access.group.id,
      senderUserId: user.id,
      clientSosId: cid,
      emergencyType,
      severity: 'critical',
      title:
        typeof title === 'string' && title.trim().length > 0
          ? title.trim().slice(0, 160)
          : `Darurat ${emergencyType} - ${user.fullName}`,
      description: typeof description === 'string' ? description.trim().slice(0, 1000) : null,
      latitude: latNum,
      longitude: lngNum,
      accuracyMeters: typeof accuracyMeters === 'number' ? Math.round(accuracyMeters) : null,
      locationFreshness: safeFreshness,
      status: 'triggered',
      escalationLevel: 0,
      nextEscalationAt,
      originMode:
        typeof originMode === 'string' && ['online', 'wifi_direct', 'ble_beacon', 'bridge_relay'].includes(originMode)
          ? originMode
          : 'online',
      triggeredAt: triggerDate,
    })
    .returning();

  // Update sender's safety status automatically to need_help
  const statusExpiresAt = new Date(Date.now() + 12 * 3600 * 1000);
  await db
    .insert(siagaMemberStatus)
    .values({
      tenantId,
      userId: user.id,
      safetyStatus: 'need_help',
      statusNote: `SOS Aktif: ${alert.title}`,
      relatedSosId: alert.id,
      clientUpdatedAt: triggerDate,
      expiresAt: statusExpiresAt,
    })
    .onConflictDoUpdate({
      target: [siagaMemberStatus.tenantId, siagaMemberStatus.userId],
      set: {
        safetyStatus: 'need_help',
        statusNote: `SOS Aktif: ${alert.title}`,
        relatedSosId: alert.id,
        clientUpdatedAt: triggerDate,
        expiresAt: statusExpiresAt,
        serverUpdatedAt: new Date(),
      },
    });

  await writeSiagaAudit({
    tenantId,
    actorUserId: user.id,
    action: 'sos.triggered',
    entityType: 'siaga_sos_alert',
    entityId: alert.id,
    metadata: { emergencyType, groupId: access.group.id, locationFreshness: safeFreshness },
  });

  const eventPayload = {
    ...alert,
    senderName: user.fullName,
    groupName: access.group.name,
    responses: [],
  };

  broadcastToSiagaGroup(tenantId, access.group.id, 'sos.triggered', eventPayload);
  broadcastToSiagaTenant(tenantId, 'member.status_changed', {
    user_id: user.id,
    full_name: user.fullName,
    safety_status: 'need_help',
    status_note: `SOS Aktif: ${alert.title}`,
    expires_at: statusExpiresAt.toISOString(),
  });

  return { ok: true, status: 201, alert: eventPayload, deduplicated: false };
}

siagaRouter.post('/sos', requireAuth, requireTenantRole(), async (req: AuthRequest, res) => {
  try {
    const ctx = req.tenantContext!;
    const user = req.dbUser!;

    if (!checkRateLimit(`${ctx.tenantId}:${user.id}:sos`, 5, 60_000)) {
      res.status(429).json({
        error: { code: 'SOS_RATE_LIMITED', message: 'Batas pengiriman SOS tercapai (maks. 5/menit).' },
      });
      return;
    }

    const result = await createSosAlertForUser({
      tenantId: ctx.tenantId,
      user,
      role: ctx.role,
      body: (req.body ?? {}) as Record<string, unknown>,
    });

    if (!result.ok) {
      res.status(result.status).json({ error: { code: result.code, message: result.message } });
      return;
    }

    res.status(result.status).json({
      alert: result.alert,
      ...(result.deduplicated ? { deduplicated: true } : {}),
    });
  } catch (error) {
    console.error('Trigger SOS error:', error);
    res.status(500).json({ error: { code: 'INTERNAL_ERROR', message: 'Gagal mengirim sinyal SOS.' } });
  }
});

siagaRouter.post('/sos/:id/ack', requireAuth, requireTenantRole(), async (req: AuthRequest, res) => {
  try {
    const ctx = req.tenantContext!;
    const user = req.dbUser!;
    const sosId = req.params.id;
    const { responseType = 'ack', etaMinutes, note } = req.body ?? {};

    const [alert] = await db
      .select()
      .from(siagaSosAlerts)
      .where(and(eq(siagaSosAlerts.id, sosId), eq(siagaSosAlerts.tenantId, ctx.tenantId)))
      .limit(1);

    if (!alert) {
      res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Insiden SOS tidak ditemukan.' } });
      return;
    }

    const safeRespType = ['ack', 'en_route', 'on_site', 'note'].includes(responseType)
      ? responseType
      : 'ack';
    const nextStatus =
      alert.status === 'triggered'
        ? safeRespType === 'en_route' || safeRespType === 'on_site'
          ? 'responding'
          : 'acknowledged'
        : alert.status === 'acknowledged' && (safeRespType === 'en_route' || safeRespType === 'on_site')
          ? 'responding'
          : alert.status;

    const now = new Date();
    const [responseRow] = await db
      .insert(siagaSosResponses)
      .values({
        tenantId: ctx.tenantId,
        sosAlertId: alert.id,
        responderUserId: user.id,
        responseType: safeRespType,
        etaMinutes: typeof etaMinutes === 'number' && etaMinutes > 0 ? Math.min(180, Math.round(etaMinutes)) : null,
        note: typeof note === 'string' ? note.trim().slice(0, 500) : null,
        respondedAt: now,
      })
      .returning();

    const [updatedAlert] = await db
      .update(siagaSosAlerts)
      .set({
        status: nextStatus,
        acknowledgedAt: alert.acknowledgedAt ?? now,
        updatedAt: now,
      })
      .where(eq(siagaSosAlerts.id, alert.id))
      .returning();

    await writeSiagaAudit({
      tenantId: ctx.tenantId,
      actorUserId: user.id,
      action: `sos.${safeRespType}`,
      entityType: 'siaga_sos_alert',
      entityId: alert.id,
      metadata: { etaMinutes: responseRow.etaMinutes, nextStatus },
    });

    broadcastToSiagaGroup(ctx.tenantId, alert.groupId, 'sos.acknowledged', {
      sos_alert_id: alert.id,
      status: updatedAlert.status,
      response: { ...responseRow, responderName: user.fullName },
    });

    res.json({ alert: updatedAlert, response: { ...responseRow, responderName: user.fullName } });
  } catch (error) {
    console.error('ACK SOS error:', error);
    res.status(500).json({ error: { code: 'INTERNAL_ERROR', message: 'Gagal mengirim konfirmasi SOS.' } });
  }
});

siagaRouter.post('/sos/:id/escalate', requireAuth, requireTenantRole(), async (req: AuthRequest, res) => {
  try {
    const ctx = req.tenantContext!;
    const user = req.dbUser!;
    const sosId = req.params.id;
    const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim() : 'Belum ada respons memadai';

    const [alert] = await db
      .select()
      .from(siagaSosAlerts)
      .where(and(eq(siagaSosAlerts.id, sosId), eq(siagaSosAlerts.tenantId, ctx.tenantId)))
      .limit(1);

    if (!alert) {
      res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Insiden SOS tidak ditemukan.' } });
      return;
    }

    const nextLevel = Math.min(2, alert.escalationLevel + 1);
    const [updated] = await db
      .update(siagaSosAlerts)
      .set({ escalationLevel: nextLevel, updatedAt: new Date() })
      .where(eq(siagaSosAlerts.id, alert.id))
      .returning();

    const [respRow] = await db
      .insert(siagaSosResponses)
      .values({
        tenantId: ctx.tenantId,
        sosAlertId: alert.id,
        responderUserId: user.id,
        responseType: 'escalated',
        note: `Eskalasi ke Level ${nextLevel}: ${reason}`,
      })
      .returning();

    await writeSiagaAudit({
      tenantId: ctx.tenantId,
      actorUserId: user.id,
      action: 'sos.escalated',
      entityType: 'siaga_sos_alert',
      entityId: alert.id,
      metadata: { escalationLevel: nextLevel, reason },
    });

    broadcastToSiagaTenant(ctx.tenantId, 'sos.escalated', {
      sos_alert_id: alert.id,
      escalation_level: nextLevel,
      reason,
      response: { ...respRow, responderName: user.fullName },
    });

    res.json({ alert: updated });
  } catch (error) {
    console.error('Escalate SOS error:', error);
    res.status(500).json({ error: { code: 'INTERNAL_ERROR', message: 'Gagal menaikkan eskalasi SOS.' } });
  }
});

siagaRouter.post('/sos/:id/resolve', requireAuth, requireTenantRole(), async (req: AuthRequest, res) => {
  try {
    const ctx = req.tenantContext!;
    const user = req.dbUser!;
    const sosId = req.params.id;
    const { resolutionStatus = 'resolved', resolutionNote = '' } = req.body ?? {};

    const [alert] = await db
      .select()
      .from(siagaSosAlerts)
      .where(and(eq(siagaSosAlerts.id, sosId), eq(siagaSosAlerts.tenantId, ctx.tenantId)))
      .limit(1);

    if (!alert) {
      res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Insiden SOS tidak ditemukan.' } });
      return;
    }

    const safeStatus = ['resolved', 'false_alarm', 'cancelled'].includes(resolutionStatus)
      ? resolutionStatus
      : 'resolved';

    if (
      safeStatus !== 'cancelled' &&
      ctx.role !== 'rt_chair' &&
      ctx.role !== 'staff' &&
      alert.senderUserId !== user.id
    ) {
      res.status(403).json({ error: { code: 'FORBIDDEN', message: 'Hanya pengurus atau pelapor yang dapat menutup SOS.' } });
      return;
    }

    const now = new Date();
    const [updated] = await db
      .update(siagaSosAlerts)
      .set({
        status: safeStatus,
        resolvedAt: now,
        resolvedByUserId: user.id,
        resolutionNote: typeof resolutionNote === 'string' ? resolutionNote.trim().slice(0, 500) : null,
        updatedAt: now,
      })
      .where(eq(siagaSosAlerts.id, alert.id))
      .returning();

    await db.insert(siagaSosResponses).values({
      tenantId: ctx.tenantId,
      sosAlertId: alert.id,
      responderUserId: user.id,
      responseType: 'resolved',
      note: `Status akhir: ${safeStatus}${resolutionNote ? ` — ${resolutionNote}` : ''}`,
    });

    await writeSiagaAudit({
      tenantId: ctx.tenantId,
      actorUserId: user.id,
      action: `sos.${safeStatus}`,
      entityType: 'siaga_sos_alert',
      entityId: alert.id,
      metadata: { resolutionNote },
    });

    broadcastToSiagaGroup(ctx.tenantId, alert.groupId, 'sos.resolved', {
      sos_alert_id: alert.id,
      status: safeStatus,
      resolved_by_user_id: user.id,
      resolution_note: updated.resolutionNote,
    });

    res.json({ alert: updated });
  } catch (error) {
    console.error('Resolve SOS error:', error);
    res.status(500).json({ error: { code: 'INTERNAL_ERROR', message: 'Gagal menyelesaikan insiden SOS.' } });
  }
});

// ============================================================================
// 7. LOCATION SHARING & MEMBER SAFETY STATUS
// ============================================================================
siagaRouter.post('/location/share', requireAuth, requireTenantRole(), async (req: AuthRequest, res) => {
  try {
    const ctx = req.tenantContext!;
    const user = req.dbUser!;
    const {
      groupId,
      shareMode = 'timed_live',
      precisionLevel = 'exact',
      durationMinutes = 60,
      latitude,
      longitude,
      accuracyMeters,
    } = req.body ?? {};

    const access = await assertGroupAccess(ctx.tenantId, String(groupId ?? ''), user.id, ctx.role);
    if (!access) {
      res.status(403).json({ error: { code: 'FORBIDDEN_GROUP_ACCESS', message: 'Akses grup ditolak.' } });
      return;
    }

    const safeMode = ['timed_live', 'patrol_shift', 'sos_only'].includes(shareMode)
      ? shareMode
      : 'timed_live';
    const safePrecision = precisionLevel === 'approximate_100m' ? 'approximate_100m' : 'exact';
    const safeDuration = Math.min(480, Math.max(5, Number(durationMinutes) || 60));
    const now = new Date();
    const expiresAt = new Date(now.getTime() + safeDuration * 60_000);

    // Deactivate previous active shares for this user in this group
    await db
      .update(siagaLocationShares)
      .set({ isActive: false, stoppedAt: now, updatedAt: now })
      .where(
        and(
          eq(siagaLocationShares.tenantId, ctx.tenantId),
          eq(siagaLocationShares.groupId, access.group.id),
          eq(siagaLocationShares.userId, user.id),
          eq(siagaLocationShares.isActive, true),
        ),
      );

    const [share] = await db
      .insert(siagaLocationShares)
      .values({
        tenantId: ctx.tenantId,
        groupId: access.group.id,
        userId: user.id,
        shareMode: safeMode,
        precisionLevel: safePrecision,
        isActive: true,
        startedAt: now,
        expiresAt,
      })
      .returning();

    if (typeof latitude === 'number' && typeof longitude === 'number' && Number.isFinite(latitude) && Number.isFinite(longitude)) {
      const lat = safePrecision === 'approximate_100m' ? Math.round(latitude * 1000) / 1000 : latitude;
      const lng = safePrecision === 'approximate_100m' ? Math.round(longitude * 1000) / 1000 : longitude;

      await db.insert(siagaLocationUpdates).values({
        tenantId: ctx.tenantId,
        locationShareId: share.id,
        userId: user.id,
        latitude: lat.toFixed(6),
        longitude: lng.toFixed(6),
        accuracyMeters: typeof accuracyMeters === 'number' ? Math.round(accuracyMeters) : null,
        freshnessState: 'realtime',
        recordedAt: now,
        expiresAt,
      });

      broadcastToSiagaGroup(ctx.tenantId, access.group.id, 'location.updated', {
        group_id: access.group.id,
        user_id: user.id,
        full_name: user.fullName,
        latitude: lat,
        longitude: lng,
        precision_level: safePrecision,
        freshness_state: 'realtime',
        recorded_at: now.toISOString(),
        expires_at: expiresAt.toISOString(),
      });
    }

    res.status(201).json({ share });
  } catch (error) {
    console.error('Start location share error:', error);
    res.status(500).json({ error: { code: 'INTERNAL_ERROR', message: 'Gagal memulai berbagi lokasi.' } });
  }
});

siagaRouter.delete('/location/share/:id', requireAuth, requireTenantRole(), async (req: AuthRequest, res) => {
  try {
    const ctx = req.tenantContext!;
    const user = req.dbUser!;
    const shareId = req.params.id;

    const [share] = await db
      .select()
      .from(siagaLocationShares)
      .where(and(eq(siagaLocationShares.id, shareId), eq(siagaLocationShares.tenantId, ctx.tenantId)))
      .limit(1);

    if (!share) {
      res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Sesi berbagi lokasi tidak ditemukan.' } });
      return;
    }

    if (share.userId !== user.id && ctx.role !== 'rt_chair') {
      res.status(403).json({ error: { code: 'FORBIDDEN', message: 'Anda tidak berhak menghentikan sesi ini.' } });
      return;
    }

    const now = new Date();
    await db
      .update(siagaLocationShares)
      .set({ isActive: false, stoppedAt: now, updatedAt: now })
      .where(eq(siagaLocationShares.id, share.id));

    broadcastToSiagaGroup(ctx.tenantId, share.groupId, 'location.updated', {
      group_id: share.groupId,
      user_id: share.userId,
      stopped: true,
    });

    res.json({ stopped: true });
  } catch (error) {
    console.error('Stop location share error:', error);
    res.status(500).json({ error: { code: 'INTERNAL_ERROR', message: 'Gagal menghentikan berbagi lokasi.' } });
  }
});

siagaRouter.post('/location/updates', requireAuth, requireTenantRole(), async (req: AuthRequest, res) => {
  try {
    const ctx = req.tenantContext!;
    const user = req.dbUser!;
    const { locationShareId, latitude, longitude, accuracyMeters } = req.body ?? {};

    const [share] = await db
      .select()
      .from(siagaLocationShares)
      .where(
        and(
          eq(siagaLocationShares.id, String(locationShareId ?? '')),
          eq(siagaLocationShares.tenantId, ctx.tenantId),
          eq(siagaLocationShares.userId, user.id),
          eq(siagaLocationShares.isActive, true),
        ),
      )
      .limit(1);

    if (!share || new Date(share.expiresAt).getTime() < Date.now()) {
      res.status(400).json({ error: { code: 'SHARE_EXPIRED', message: 'Sesi berbagi lokasi sudah berakhir.' } });
      return;
    }

    if (typeof latitude !== 'number' || typeof longitude !== 'number' || !Number.isFinite(latitude) || !Number.isFinite(longitude)) {
      res.status(400).json({ error: { code: 'INVALID_COORDS', message: 'Koordinat lokasi tidak valid.' } });
      return;
    }

    const lat = share.precisionLevel === 'approximate_100m' ? Math.round(latitude * 1000) / 1000 : latitude;
    const lng = share.precisionLevel === 'approximate_100m' ? Math.round(longitude * 1000) / 1000 : longitude;
    const now = new Date();

    const [update] = await db
      .insert(siagaLocationUpdates)
      .values({
        tenantId: ctx.tenantId,
        locationShareId: share.id,
        userId: user.id,
        latitude: lat.toFixed(6),
        longitude: lng.toFixed(6),
        accuracyMeters: typeof accuracyMeters === 'number' ? Math.round(accuracyMeters) : null,
        freshnessState: 'realtime',
        recordedAt: now,
        expiresAt: share.expiresAt,
      })
      .returning();

    broadcastToSiagaGroup(ctx.tenantId, share.groupId, 'location.updated', {
      group_id: share.groupId,
      user_id: user.id,
      full_name: user.fullName,
      latitude: lat,
      longitude: lng,
      accuracy_meters: update.accuracyMeters,
      precision_level: share.precisionLevel,
      freshness_state: 'realtime',
      recorded_at: now.toISOString(),
      expires_at: share.expiresAt.toISOString(),
    });

    res.status(201).json({ update });
  } catch (error) {
    console.error('Update location error:', error);
    res.status(500).json({ error: { code: 'INTERNAL_ERROR', message: 'Gagal memperbarui lokasi.' } });
  }
});

siagaRouter.get('/groups/:id/locations', requireAuth, requireTenantRole(), async (req: AuthRequest, res) => {
  try {
    const ctx = req.tenantContext!;
    const user = req.dbUser!;
    const groupId = req.params.id;

    const access = await assertGroupAccess(ctx.tenantId, groupId, user.id, ctx.role);
    if (!access) {
      res.status(403).json({ error: { code: 'FORBIDDEN_GROUP_ACCESS', message: 'Akses grup ditolak.' } });
      return;
    }

    const shares = await db
      .select({
        shareId: siagaLocationShares.id,
        userId: siagaLocationShares.userId,
        fullName: users.fullName,
        shareMode: siagaLocationShares.shareMode,
        precisionLevel: siagaLocationShares.precisionLevel,
        isActive: siagaLocationShares.isActive,
        startedAt: siagaLocationShares.startedAt,
        expiresAt: siagaLocationShares.expiresAt,
      })
      .from(siagaLocationShares)
      .innerJoin(users, eq(siagaLocationShares.userId, users.id))
      .where(
        and(
          eq(siagaLocationShares.tenantId, ctx.tenantId),
          eq(siagaLocationShares.groupId, groupId),
          eq(siagaLocationShares.isActive, true),
        ),
      );

    const shareIds = shares.map((s) => s.shareId);
    const updates =
      shareIds.length > 0
        ? await db
            .select()
            .from(siagaLocationUpdates)
            .where(
              and(
                eq(siagaLocationUpdates.tenantId, ctx.tenantId),
                inArray(siagaLocationUpdates.locationShareId, shareIds),
              ),
            )
            .orderBy(desc(siagaLocationUpdates.recordedAt))
        : [];

    const latestByShare = new Map<string, (typeof updates)[number]>();
    for (const u of updates) {
      if (!latestByShare.has(u.locationShareId)) {
        latestByShare.set(u.locationShareId, u);
      }
    }

    const now = Date.now();
    const locations = shares
      .map((s) => {
        const latest = latestByShare.get(s.shareId);
        if (!latest) return null;
        const isExpiredBySession = new Date(s.expiresAt).getTime() < now;
        const computedFreshness = isExpiredBySession
          ? 'expired'
          : computeFreshnessState(new Date(latest.recordedAt));
        return {
          shareId: s.shareId,
          userId: s.userId,
          fullName: s.fullName,
          shareMode: s.shareMode,
          precisionLevel: s.precisionLevel,
          latitude: Number(latest.latitude),
          longitude: Number(latest.longitude),
          accuracyMeters: latest.accuracyMeters,
          freshnessState: computedFreshness,
          recordedAt: latest.recordedAt,
          expiresAt: s.expiresAt,
        };
      })
      .filter(Boolean);

    const myActiveShare = shares.find((s) => s.userId === user.id && new Date(s.expiresAt).getTime() > now) ?? null;

    res.json({ locations, myActiveShare });
  } catch (error) {
    console.error('List group locations error:', error);
    res.status(500).json({ error: { code: 'INTERNAL_ERROR', message: 'Gagal memuat peta lokasi anggota.' } });
  }
});

siagaRouter.put('/status/me', requireAuth, requireTenantRole(), async (req: AuthRequest, res) => {
  try {
    const ctx = req.tenantContext!;
    const user = req.dbUser!;
    const { safetyStatus, statusNote, ttlHours = 12 } = req.body ?? {};

    if (!VALID_SAFETY_STATUSES.has(safetyStatus)) {
      res.status(400).json({ error: { code: 'INVALID_STATUS', message: 'Status keselamatan tidak valid.' } });
      return;
    }

    const now = new Date();
    const safeHours = Math.min(72, Math.max(1, Number(ttlHours) || 12));
    const expiresAt = new Date(now.getTime() + safeHours * 3600_000);

    const [updated] = await db
      .insert(siagaMemberStatus)
      .values({
        tenantId: ctx.tenantId,
        userId: user.id,
        safetyStatus,
        statusNote: typeof statusNote === 'string' ? statusNote.trim().slice(0, 255) : null,
        clientUpdatedAt: now,
        expiresAt,
        serverUpdatedAt: now,
      })
      .onConflictDoUpdate({
        target: [siagaMemberStatus.tenantId, siagaMemberStatus.userId],
        set: {
          safetyStatus,
          statusNote: typeof statusNote === 'string' ? statusNote.trim().slice(0, 255) : null,
          clientUpdatedAt: now,
          expiresAt,
          serverUpdatedAt: now,
        },
      })
      .returning();

    await writeSiagaAudit({
      tenantId: ctx.tenantId,
      actorUserId: user.id,
      action: 'member.status_changed',
      entityType: 'siaga_member_status',
      entityId: updated.id,
      metadata: { safetyStatus, statusNote: updated.statusNote },
    });

    broadcastToSiagaTenant(ctx.tenantId, 'member.status_changed', {
      user_id: user.id,
      full_name: user.fullName,
      safety_status: updated.safetyStatus,
      status_note: updated.statusNote,
      client_updated_at: updated.clientUpdatedAt.toISOString(),
      expires_at: updated.expiresAt.toISOString(),
    });

    res.json({ status: { ...updated, isStale: false } });
  } catch (error) {
    console.error('Update safety status error:', error);
    res.status(500).json({ error: { code: 'INTERNAL_ERROR', message: 'Gagal memperbarui status keselamatan.' } });
  }
});

// ============================================================================
// 8. BRIDGE / RELAY REGISTRY, OFFLINE SYNC & SIAGA AUDIT LOGS
// ============================================================================
siagaRouter.get('/bridges', requireAuth, requireTenantRole(), async (req: AuthRequest, res) => {
  try {
    const ctx = req.tenantContext!;
    const rows = await db
      .select({
        id: siagaBridgeNodes.id,
        deviceId: siagaBridgeNodes.deviceId,
        deviceName: siagaDevices.deviceName,
        platform: siagaDevices.platform,
        userId: siagaBridgeNodes.userId,
        ownerName: users.fullName,
        isBridgeEnabled: siagaBridgeNodes.isBridgeEnabled,
        bridgeMode: siagaBridgeNodes.bridgeMode,
        batterySaverPolicy: siagaBridgeNodes.batterySaverPolicy,
        maxHopLimit: siagaBridgeNodes.maxHopLimit,
        maxQueueMb: siagaBridgeNodes.maxQueueMb,
        currentHealthStatus: siagaBridgeNodes.currentHealthStatus,
        forwardedCount: siagaBridgeNodes.forwardedCount,
        lastHeartbeatAt: siagaBridgeNodes.lastHeartbeatAt,
      })
      .from(siagaBridgeNodes)
      .innerJoin(siagaDevices, eq(siagaBridgeNodes.deviceId, siagaDevices.id))
      .innerJoin(users, eq(siagaBridgeNodes.userId, users.id))
      .where(eq(siagaBridgeNodes.tenantId, ctx.tenantId))
      .orderBy(desc(siagaBridgeNodes.updatedAt));

    const recentEnvelopes = await db
      .select()
      .from(siagaRelayEnvelopes)
      .where(eq(siagaRelayEnvelopes.tenantId, ctx.tenantId))
      .orderBy(desc(siagaRelayEnvelopes.receivedAt))
      .limit(20);

    res.json({ bridges: rows, recentEnvelopes });
  } catch (error) {
    console.error('List bridges error:', error);
    res.status(500).json({ error: { code: 'INTERNAL_ERROR', message: 'Gagal memuat daftar perangkat bridge.' } });
  }
});

siagaRouter.post('/bridges/register', requireAuth, requireTenantRole(), async (req: AuthRequest, res) => {
  try {
    const ctx = req.tenantContext!;
    const user = req.dbUser!;
    const {
      deviceId,
      isBridgeEnabled = true,
      bridgeMode = 'online_gateway',
      batterySaverPolicy = 'above_30_pct',
      maxHopLimit = 2,
      maxQueueMb = 10,
    } = req.body ?? {};

    const [device] = await db
      .select()
      .from(siagaDevices)
      .where(
        and(
          eq(siagaDevices.id, String(deviceId ?? '')),
          eq(siagaDevices.tenantId, ctx.tenantId),
          eq(siagaDevices.trustStatus, 'trusted'),
        ),
      )
      .limit(1);

    if (!device) {
      res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Perangkat terpercaya tidak ditemukan.' } });
      return;
    }

    if (device.userId !== user.id && ctx.role !== 'rt_chair') {
      res.status(403).json({ error: { code: 'FORBIDDEN', message: 'Anda tidak berhak mengatur bridge perangkat ini.' } });
      return;
    }

    const safeMode = VALID_BRIDGE_MODES.has(bridgeMode) ? bridgeMode : 'online_gateway';
    const safeBattery = VALID_BATTERY_POLICIES.has(batterySaverPolicy)
      ? batterySaverPolicy
      : 'above_30_pct';
    const safeHop = Math.min(3, Math.max(1, Number(maxHopLimit) || 2));
    const safeQueue = Math.min(25, Math.max(2, Number(maxQueueMb) || 10));

    const [bridge] = await db
      .insert(siagaBridgeNodes)
      .values({
        tenantId: ctx.tenantId,
        deviceId: device.id,
        userId: device.userId,
        isBridgeEnabled: Boolean(isBridgeEnabled),
        bridgeMode: safeMode,
        batterySaverPolicy: safeBattery,
        maxHopLimit: safeHop,
        maxQueueMb: safeQueue,
        currentHealthStatus: isBridgeEnabled ? 'standby' : 'paused',
        lastHeartbeatAt: new Date(),
        approvedBy: ctx.role === 'rt_chair' ? user.id : null,
      })
      .onConflictDoUpdate({
        target: [siagaBridgeNodes.tenantId, siagaBridgeNodes.deviceId],
        set: {
          isBridgeEnabled: Boolean(isBridgeEnabled),
          bridgeMode: safeMode,
          batterySaverPolicy: safeBattery,
          maxHopLimit: safeHop,
          maxQueueMb: safeQueue,
          currentHealthStatus: isBridgeEnabled ? 'standby' : 'paused',
          lastHeartbeatAt: new Date(),
          updatedAt: new Date(),
        },
      })
      .returning();

    await writeSiagaAudit({
      tenantId: ctx.tenantId,
      actorUserId: user.id,
      action: isBridgeEnabled ? 'bridge.enabled' : 'bridge.disabled',
      entityType: 'siaga_bridge_node',
      entityId: bridge.id,
      metadata: { bridgeMode: safeMode, batterySaverPolicy: safeBattery, maxHopLimit: safeHop },
    });

    res.status(201).json({ bridge });
  } catch (error) {
    console.error('Register bridge error:', error);
    res.status(500).json({ error: { code: 'INTERNAL_ERROR', message: 'Gagal menyimpan konfigurasi bridge.' } });
  }
});

// Store-and-forward offline batch synchronization (messages & SOS queued while browser offline)
siagaRouter.post('/sync/push', requireAuth, requireTenantRole(), async (req: AuthRequest, res) => {
  try {
    const ctx = req.tenantContext!;
    const user = req.dbUser!;
    const items = Array.isArray(req.body?.items) ? req.body.items.slice(0, 50) : [];

    const results: Array<{ clientId: string; status: string; entityId?: string }> = [];

    for (const item of items) {
      if (item?.type === 'chat' && item.groupId && item.content && item.clientMessageId) {
        const access = await assertGroupAccess(ctx.tenantId, String(item.groupId), user.id, ctx.role);
        if (!access) {
          results.push({ clientId: String(item.clientMessageId), status: 'forbidden' });
          continue;
        }
        const [existing] = await db
          .select({ id: siagaMessages.id })
          .from(siagaMessages)
          .where(
            and(
              eq(siagaMessages.tenantId, ctx.tenantId),
              eq(siagaMessages.senderUserId, user.id),
              eq(siagaMessages.clientMessageId, String(item.clientMessageId)),
            ),
          )
          .limit(1);

        if (existing) {
          results.push({ clientId: String(item.clientMessageId), status: 'deduplicated', entityId: existing.id });
          continue;
        }

        const [created] = await db
          .insert(siagaMessages)
          .values({
            tenantId: ctx.tenantId,
            groupId: access.group.id,
            senderUserId: user.id,
            clientMessageId: String(item.clientMessageId),
            messageType: item.messageType === 'location' ? 'location' : 'text',
            ciphertextPayload: String(item.content).slice(0, 2000),
            metadataJson: item.metadataJson ?? null,
            originMode: 'online',
            originCreatedAt: item.originCreatedAt ? new Date(item.originCreatedAt) : new Date(),
          })
          .returning();

        broadcastToSiagaGroup(ctx.tenantId, access.group.id, 'chat.message', {
          ...created,
          senderName: user.fullName,
          receiptSummary: { delivered: 0, read: 0 },
        });
        results.push({ clientId: String(item.clientMessageId), status: 'synced', entityId: created.id });
      } else if (item?.type === 'sos' && item.groupId && item.emergencyType && item.clientSosId) {
        const sosRes = await createSosAlertForUser({
          tenantId: ctx.tenantId,
          user,
          role: ctx.role,
          body: item as Record<string, unknown>,
        });
        if (!sosRes.ok) {
          results.push({
            clientId: String(item.clientSosId),
            status: sosRes.status === 403 ? 'forbidden' : 'invalid',
          });
        } else {
          results.push({
            clientId: String(item.clientSosId),
            status: sosRes.deduplicated ? 'deduplicated' : 'synced',
            entityId: String(sosRes.alert.id ?? ''),
          });
        }
      }
    }

    res.json({ results });
  } catch (error) {
    console.error('Sync push error:', error);
    res.status(500).json({ error: { code: 'INTERNAL_ERROR', message: 'Gagal menyinkronkan antrean offline.' } });
  }
});

siagaRouter.get('/sync/pull', requireAuth, requireTenantRole(), async (req: AuthRequest, res) => {
  try {
    const ctx = req.tenantContext!;
    const sinceParam = typeof req.query.since === 'string' ? new Date(req.query.since) : new Date(Date.now() - 3600_000);
    const since = Number.isNaN(sinceParam.getTime()) ? new Date(Date.now() - 3600_000) : sinceParam;

    const recentSos = await db
      .select()
      .from(siagaSosAlerts)
      .where(and(eq(siagaSosAlerts.tenantId, ctx.tenantId), gte(siagaSosAlerts.updatedAt, since)))
      .orderBy(desc(siagaSosAlerts.updatedAt))
      .limit(30);

    res.json({
      serverTime: new Date().toISOString(),
      recentSos,
    });
  } catch (error) {
    console.error('Sync pull error:', error);
    res.status(500).json({ error: { code: 'INTERNAL_ERROR', message: 'Gagal menarik sinkronisasi terbaru.' } });
  }
});

siagaRouter.get('/audit-logs', requireAuth, requireTenantRole(['rt_chair', 'staff']), async (req: AuthRequest, res) => {
  try {
    const ctx = req.tenantContext!;
    const rows = await db
      .select({
        id: siagaAuditLogs.id,
        actorName: users.fullName,
        action: siagaAuditLogs.action,
        entityType: siagaAuditLogs.entityType,
        entityId: siagaAuditLogs.entityId,
        metadataJson: siagaAuditLogs.metadataJson,
        createdAt: siagaAuditLogs.createdAt,
      })
      .from(siagaAuditLogs)
      .leftJoin(users, eq(siagaAuditLogs.actorUserId, users.id))
      .where(eq(siagaAuditLogs.tenantId, ctx.tenantId))
      .orderBy(desc(siagaAuditLogs.createdAt))
      .limit(80);

    res.json({ logs: rows });
  } catch (error) {
    console.error('Siaga audit logs error:', error);
    res.status(500).json({ error: { code: 'INTERNAL_ERROR', message: 'Gagal memuat log audit Siaga.' } });
  }
});
