import crypto from 'crypto';
import type http from 'http';
import { WebSocket, WebSocketServer } from 'ws';
import { and, desc, eq } from 'drizzle-orm';
import { isDemoUserAccount, resolveUserFromToken } from '../middleware/auth.ts';
import { db } from '../db/index.ts';
import {
  memberships,
  siagaAuditLogs,
  siagaChannels,
  siagaDevices,
  siagaGroupMembers,
  siagaGroups,
  siagaPttSessions,
  siagaSessions,
  tenants,
} from '../db/schema.ts';
import { isSiagaBroadcastSpeakerRole } from './siagaPolicy.ts';

interface AuthenticatedClient {
  ws: WebSocket;
  connectionId: string;
  userId: string;
  fullName: string;
  tenantId: string;
  role: string;
  isDemoReadOnly: boolean;
  deviceId: string | null;
  deviceUuid: string | null;
  sessionId: string | null;
  groupIds: Set<string>;
  connectedAt: number;
}

export interface ActivePttFloor {
  tenantId: string;
  groupId: string;
  channelId: string;
  pttSessionId: string;
  clientSessionId: string;
  speakerConnectionId: string | null;
  speakerUserId: string;
  speakerName: string;
  speakerDeviceId: string | null;
  priority: 'normal' | 'urgent' | 'emergency';
  startedAt: number;
  expiresAt: number;
  maxDurationSec: number;
  timer: NodeJS.Timeout;
  seenPacketIds: Set<string>;
}

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const clientsById = new Map<string, AuthenticatedClient>();
const floorByChannelId = new Map<string, ActivePttFloor>();
const floorByGroupKey = new Map<string, ActivePttFloor>();

function makeGroupFloorKey(tenantId: string, groupId: string): string {
  return `${tenantId}:${groupId}`;
}

function sendEnvelope(ws: WebSocket, event: string, tenantId: string, data: Record<string, unknown>) {
  if (ws.readyState !== WebSocket.OPEN) return;
  ws.send(
    JSON.stringify({
      event,
      event_id: crypto.randomUUID(),
      tenant_id: tenantId,
      sent_at: new Date().toISOString(),
      data,
    }),
  );
}

export function broadcastToSiagaTenant(
  tenantId: string,
  event: string,
  data: Record<string, unknown>,
  excludeConnectionId?: string,
) {
  for (const client of clientsById.values()) {
    if (client.tenantId !== tenantId) continue;
    if (excludeConnectionId && client.connectionId === excludeConnectionId) continue;
    sendEnvelope(client.ws, event, tenantId, data);
  }
}

export function broadcastToSiagaGroup(
  tenantId: string,
  groupId: string,
  event: string,
  data: Record<string, unknown>,
  excludeConnectionId?: string,
  excludeUserId?: string,
  excludeDeviceUuid?: string | null,
) {
  for (const client of clientsById.values()) {
    if (client.tenantId !== tenantId) continue;
    if (!client.groupIds.has(groupId) && client.role !== 'rt_chair') continue;
    if (excludeConnectionId && client.connectionId === excludeConnectionId) continue;
    if (excludeUserId && client.userId === excludeUserId) continue;
    if (excludeDeviceUuid && client.deviceUuid && client.deviceUuid === excludeDeviceUuid) continue;
    sendEnvelope(client.ws, event, tenantId, data);
  }
}

export function refreshClientGroupsForUser(tenantId: string, userId: string, groupId: string, add: boolean) {
  for (const client of clientsById.values()) {
    if (client.tenantId === tenantId && client.userId === userId) {
      if (add) {
        client.groupIds.add(groupId);
      } else {
        client.groupIds.delete(groupId);
      }
    }
  }
}

export function getOnlineUsersForTenant(tenantId: string): Array<{
  userId: string;
  fullName: string;
  deviceId: string | null;
  connectedAt: string;
}> {
  const seen = new Map<
    string,
    { userId: string; fullName: string; deviceId: string | null; connectedAt: string }
  >();
  for (const client of clientsById.values()) {
    if (client.tenantId !== tenantId) continue;
    if (!seen.has(client.userId)) {
      seen.set(client.userId, {
        userId: client.userId,
        fullName: client.fullName,
        deviceId: client.deviceId,
        connectedAt: new Date(client.connectedAt).toISOString(),
      });
    }
  }
  return Array.from(seen.values());
}

export function getActiveFloorSnapshot(tenantId: string, channelId?: string) {
  const items: Array<{
    channelId: string;
    groupId: string;
    pttSessionId: string;
    speakerUserId: string;
    speakerName: string;
    priority: string;
    startedAt: string;
    expiresAt: string;
    maxDurationSec: number;
  }> = [];

  for (const floor of floorByChannelId.values()) {
    if (floor.tenantId !== tenantId) continue;
    if (channelId && floor.channelId !== channelId) continue;
    items.push({
      channelId: floor.channelId,
      groupId: floor.groupId,
      pttSessionId: floor.pttSessionId,
      speakerUserId: floor.speakerUserId,
      speakerName: floor.speakerName,
      priority: floor.priority,
      startedAt: new Date(floor.startedAt).toISOString(),
      expiresAt: new Date(floor.expiresAt).toISOString(),
      maxDurationSec: floor.maxDurationSec,
    });
  }
  return items;
}

export async function releasePttFloor(
  channelId: string,
  reason: 'released' | 'max_duration' | 'preempted_sos' | 'timeout' | 'disconnected',
  expectedUserId?: string,
  expectedClientSessionId?: string,
): Promise<boolean> {
  const active = floorByChannelId.get(channelId);
  if (!active) return false;
  if (expectedUserId && active.speakerUserId !== expectedUserId) return false;
  if (
    expectedClientSessionId &&
    active.clientSessionId &&
    active.clientSessionId !== expectedClientSessionId
  ) {
    console.info(
      `[Siaga PTT] Ignored stale release for channel=${channelId} expectedSession=${expectedClientSessionId} activeSession=${active.clientSessionId}`,
    );
    return false;
  }

  clearTimeout(active.timer);
  floorByChannelId.delete(channelId);
  const gKey = makeGroupFloorKey(active.tenantId, active.groupId);
  if (floorByGroupKey.get(gKey)?.pttSessionId === active.pttSessionId) {
    floorByGroupKey.delete(gKey);
  }

  const endedAt = new Date();
  const durationMs = Math.max(0, endedAt.getTime() - active.startedAt);
  console.info(
    `[Siaga PTT] Floor released session=${active.pttSessionId} group=${active.groupId} channel=${active.channelId} speaker=${active.speakerUserId} reason=${reason} durationMs=${durationMs}`,
  );

  try {
    await db
      .update(siagaPttSessions)
      .set({
        endedAt,
        durationMs,
        terminationReason: reason,
      })
      .where(
        and(eq(siagaPttSessions.id, active.pttSessionId), eq(siagaPttSessions.tenantId, active.tenantId)),
      );
  } catch (err) {
    console.error('Failed to close PTT session in DB:', err);
  }

  broadcastToSiagaGroup(active.tenantId, active.groupId, 'ptt.stopped', {
    ptt_session_id: active.pttSessionId,
    client_session_id: active.clientSessionId,
    channel_id: active.channelId,
    group_id: active.groupId,
    speaker_user_id: active.speakerUserId,
    speaker_name: active.speakerName,
    duration_ms: durationMs,
    termination_reason: reason,
  });

  return true;
}

export async function requestPttFloor(params: {
  tenantId: string;
  userId: string;
  fullName: string;
  role: string;
  deviceId: string | null;
  connectionId?: string | null;
  groupId: string;
  channelId: string;
  priority: 'normal' | 'urgent' | 'emergency';
  clientSessionId?: string;
}): Promise<
  | { granted: true; floor: ActivePttFloor }
  | { granted: false; reason: string; currentSpeakerName?: string; currentSpeakerUserId?: string }
> {
  const { tenantId, userId, fullName, role, deviceId, groupId, channelId, priority } = params;

  const [group] = await db
    .select()
    .from(siagaGroups)
    .where(and(eq(siagaGroups.id, groupId), eq(siagaGroups.tenantId, tenantId), eq(siagaGroups.isActive, true)))
    .limit(1);

  if (!group) {
    return { granted: false, reason: 'GROUP_NOT_FOUND' };
  }

  const [channel] = await db
    .select()
    .from(siagaChannels)
    .where(
      and(
        eq(siagaChannels.id, channelId),
        eq(siagaChannels.groupId, groupId),
        eq(siagaChannels.tenantId, tenantId),
        eq(siagaChannels.isActive, true),
      ),
    )
    .limit(1);

  if (!channel) {
    return { granted: false, reason: 'CHANNEL_NOT_FOUND' };
  }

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

  if (!member && role !== 'rt_chair') {
    return { granted: false, reason: 'NOT_GROUP_MEMBER' };
  }

  if (member && (member.isMutedByAdmin || !member.canPtt || member.groupRole === 'listener_only')) {
    return { granted: false, reason: 'PTT_MUTED_OR_FORBIDDEN' };
  }

  if (channel.pttAdminOnly && !isSiagaBroadcastSpeakerRole(role, member)) {
    return { granted: false, reason: 'PTT_ADMIN_ONLY_CHANNEL' };
  }

  const canOverride =
    role === 'rt_chair' ||
    role === 'staff' ||
    role === 'treasurer' ||
    Boolean(member?.canOverridePtt) ||
    member?.groupRole === 'group_admin' ||
    member?.groupRole === 'coordinator';

  // Strict half-duplex per group: only one speaker may hold the floor in a group at a time
  const groupFloorKey = makeGroupFloorKey(tenantId, groupId);
  const existing = floorByGroupKey.get(groupFloorKey) ?? floorByChannelId.get(channelId);
  if (existing) {
    if (existing.speakerUserId === userId && existing.channelId === channelId) {
      if (params.clientSessionId && existing.clientSessionId !== params.clientSessionId) {
        await releasePttFloor(existing.channelId, 'released', userId);
      } else {
        return { granted: true, floor: existing };
      }
    } else if (existing.speakerUserId === userId) {
      await releasePttFloor(existing.channelId, 'released', userId);
    } else {
      const isEmergencyPreempt = priority === 'emergency' && existing.priority !== 'emergency' && canOverride;
      if (!isEmergencyPreempt) {
        console.info(
          `[Siaga PTT] Floor denied group=${groupId} channel=${channelId} requester=${userId} reason=CHANNEL_BUSY holder=${existing.speakerUserId}`,
        );
        return {
          granted: false,
          reason: 'CHANNEL_BUSY',
          currentSpeakerName: existing.speakerName,
          currentSpeakerUserId: existing.speakerUserId,
        };
      }
      await releasePttFloor(existing.channelId, 'preempted_sos');
    }
  }

  const maxDurationSec = Math.min(60, Math.max(10, group.pttMaxDurationSec || 30));
  const startedAt = Date.now();
  const expiresAt = startedAt + maxDurationSec * 1000;
  const rawClientSessionId = params.clientSessionId?.trim() || '';
  const clientSessionId = rawClientSessionId || crypto.randomUUID();
  const dbClientSessionId = UUID_REGEX.test(clientSessionId) ? clientSessionId : crypto.randomUUID();

  const [inserted] = await db
    .insert(siagaPttSessions)
    .values({
      tenantId,
      groupId,
      channelId,
      speakerUserId: userId,
      speakerDeviceId: deviceId,
      clientSessionId: dbClientSessionId,
      transportMode: 'sfu_online',
      priority: priority === 'emergency' && canOverride ? 'emergency' : priority === 'urgent' ? 'urgent' : 'normal',
      startedAt: new Date(startedAt),
    })
    .returning();

  const timer = setTimeout(() => {
    void releasePttFloor(channelId, 'max_duration');
  }, maxDurationSec * 1000);

  const floor: ActivePttFloor = {
    tenantId,
    groupId,
    channelId,
    pttSessionId: inserted.id,
    clientSessionId,
    speakerConnectionId: params.connectionId ?? null,
    speakerUserId: userId,
    speakerName: fullName,
    speakerDeviceId: deviceId,
    priority: inserted.priority as 'normal' | 'urgent' | 'emergency',
    startedAt,
    expiresAt,
    maxDurationSec,
    timer,
    seenPacketIds: new Set<string>(),
  };

  floorByChannelId.set(channelId, floor);
  floorByGroupKey.set(groupFloorKey, floor);
  console.info(
    `[Siaga PTT] Floor granted session=${floor.pttSessionId} clientSession=${clientSessionId} group=${groupId} channel=${channelId} speaker=${userId} maxSec=${maxDurationSec}`,
  );

  broadcastToSiagaGroup(tenantId, groupId, 'ptt.started', {
    ptt_session_id: floor.pttSessionId,
    client_session_id: clientSessionId,
    channel_id: channelId,
    group_id: groupId,
    speaker_user_id: userId,
    speaker_name: fullName,
    priority: floor.priority,
    max_duration_sec: maxDurationSec,
    expires_at: new Date(expiresAt).toISOString(),
  });

  return { granted: true, floor };
}

export function attachSiagaWebSocketServer(httpServer: http.Server) {
  const wss = new WebSocketServer({ noServer: true, maxPayload: 512 * 1024 });

  const isAllowedWsOrigin = (req: http.IncomingMessage): boolean => {
    const originHeader = req.headers.origin;
    if (!originHeader) return true; // Native mobile clients (Android OkHttp) do not send Origin
    try {
      const originHost = new URL(originHeader).host.toLowerCase();
      const reqHost = String(req.headers.host || '').trim().toLowerCase();
      if (reqHost && originHost === reqHost) return true;
      const publicUrl = (process.env.PUBLIC_APP_URL || process.env.APP_URL || '').trim();
      if (publicUrl && new URL(publicUrl).host.toLowerCase() === originHost) return true;
      return /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(originHost);
    } catch {
      return false;
    }
  };

  httpServer.on('upgrade', (req, socket, head) => {
    try {
      const parsed = new URL(req.url || '/', 'http://localhost');
      if (parsed.pathname !== '/api/v1/siaga/ws') {
        return; // Let Vite or other handlers handle other paths (e.g. /)
      }
      if (!isAllowedWsOrigin(req)) {
        socket.write('HTTP/1.1 403 Forbidden\r\n\r\n');
        socket.destroy();
        return;
      }
      wss.handleUpgrade(req, socket, head, (ws) => {
        wss.emit('connection', ws, req);
      });
    } catch {
      socket.destroy();
    }
  });

  wss.on('connection', (ws) => {
    let client: AuthenticatedClient | null = null;
    let controlEventWindowStart = Date.now();
    let controlEventCount = 0;

    const authTimeout = setTimeout(() => {
      if (!client && ws.readyState === WebSocket.OPEN) {
        ws.close(4001, 'Authentication timeout');
      }
    }, 10000);

    ws.on('message', async (raw) => {
      try {
        const text = typeof raw === 'string' ? raw : raw.toString('utf8');
        const msg = JSON.parse(text) as { event?: string; data?: Record<string, unknown> };
        const event = msg?.event;
        const data = msg?.data ?? {};

        if (client && event !== 'ptt.audio_chunk') {
          const now = Date.now();
          if (now - controlEventWindowStart > 10_000) {
            controlEventWindowStart = now;
            controlEventCount = 0;
          }
          controlEventCount += 1;
          if (controlEventCount > 80) {
            ws.close(4008, 'Rate limit exceeded');
            return;
          }
        }

        if (!client) {
          if (event !== 'auth') {
            ws.close(4002, 'Authentication required');
            return;
          }
          const token = typeof data.token === 'string' ? data.token.trim() : '';
          const requestedTenantId =
            typeof data.tenantId === 'string'
              ? data.tenantId.trim()
              : typeof data.tenant_id === 'string'
                ? data.tenant_id.trim()
                : '';
          const deviceUuid =
            typeof data.deviceUuid === 'string'
              ? data.deviceUuid.trim()
              : typeof data.device_uuid === 'string'
                ? data.device_uuid.trim()
                : '';

          if (!token) {
            ws.close(4003, 'Missing token');
            return;
          }

          let resolved: Awaited<ReturnType<typeof resolveUserFromToken>> = null;
          try {
            resolved = await resolveUserFromToken(token);
          } catch (authErr) {
            const msg = authErr instanceof Error ? authErr.message : String(authErr);
            console.warn(`[Siaga WS] Auth token rejected: ${msg}`);
            ws.close(4003, 'Invalid or expired token');
            return;
          }
          const dbUser = resolved?.dbUser;

          if (!dbUser || !dbUser.isActive) {
            ws.close(4003, 'Invalid or expired token');
            return;
          }

          const userMemberships = await db
            .select({
              membershipId: memberships.id,
              tenantId: memberships.tenantId,
              role: memberships.role,
              tenantStatus: tenants.status,
            })
            .from(memberships)
            .innerJoin(tenants, eq(memberships.tenantId, tenants.id))
            .where(and(eq(memberships.userId, dbUser.id), eq(memberships.status, 'active')))
            .orderBy(desc(memberships.joinedAt));

          const activeMembership = requestedTenantId
            ? userMemberships.find((m) => m.tenantId === requestedTenantId)
            : userMemberships[0];

          if (!activeMembership || activeMembership.tenantStatus === 'suspended') {
            ws.close(4003, 'Tenant access denied');
            return;
          }

          const tenantId = activeMembership.tenantId;
          const groupRows = await db
            .select({ groupId: siagaGroupMembers.groupId })
            .from(siagaGroupMembers)
            .where(
              and(
                eq(siagaGroupMembers.tenantId, tenantId),
                eq(siagaGroupMembers.userId, dbUser.id),
                eq(siagaGroupMembers.status, 'active'),
              ),
            );

          if (groupRows.length === 0) {
            const [defaultGroup] = await db
              .select({ id: siagaGroups.id })
              .from(siagaGroups)
              .where(and(eq(siagaGroups.tenantId, tenantId), eq(siagaGroups.isActive, true)))
              .orderBy(desc(siagaGroups.isDefault), siagaGroups.createdAt)
              .limit(1);

            if (defaultGroup) {
              await db
                .insert(siagaGroupMembers)
                .values({
                  tenantId,
                  groupId: defaultGroup.id,
                  userId: dbUser.id,
                  membershipId: activeMembership.membershipId,
                  groupRole:
                    activeMembership.role === 'rt_chair'
                      ? 'group_admin'
                      : activeMembership.role === 'staff'
                        ? 'coordinator'
                        : 'member',
                  canPtt: true,
                  canSendSos: true,
                  canShareLocation: true,
                  canActAsBridge: activeMembership.role === 'rt_chair' || activeMembership.role === 'staff',
                  canOverridePtt: activeMembership.role === 'rt_chair' || activeMembership.role === 'staff',
                  status: 'active',
                })
                .onConflictDoNothing();
              groupRows.push({ groupId: defaultGroup.id });
            }
          }

          let deviceId: string | null = null;
          let sessionId: string | null = null;
          const connectionId = crypto.randomUUID();

          if (deviceUuid) {
            const [dev] = await db
              .select()
              .from(siagaDevices)
              .where(
                and(
                  eq(siagaDevices.tenantId, tenantId),
                  eq(siagaDevices.userId, dbUser.id),
                  eq(siagaDevices.deviceUuid, deviceUuid),
                  eq(siagaDevices.trustStatus, 'trusted'),
                ),
              )
              .limit(1);

            if (dev) {
              deviceId = dev.id;
              await db
                .update(siagaDevices)
                .set({ lastSeenAt: new Date(), updatedAt: new Date() })
                .where(eq(siagaDevices.id, dev.id));

              const [sess] = await db
                .insert(siagaSessions)
                .values({
                  tenantId,
                  userId: dbUser.id,
                  deviceId: dev.id,
                  connectionMode: 'online_ws',
                  wsConnectionId: connectionId,
                  isActive: true,
                })
                .returning();
              sessionId = sess.id;
            }
          }

          clearTimeout(authTimeout);
          client = {
            ws,
            connectionId,
            userId: dbUser.id,
            fullName: dbUser.fullName,
            tenantId,
            role: activeMembership.role,
            isDemoReadOnly: isDemoUserAccount(dbUser),
            deviceId,
            deviceUuid: deviceUuid || null,
            sessionId,
            groupIds: new Set(groupRows.map((g) => g.groupId)),
            connectedAt: Date.now(),
          };
          clientsById.set(connectionId, client);

          sendEnvelope(ws, 'auth.ok', tenantId, {
            connection_id: connectionId,
            user_id: dbUser.id,
            online_users: getOnlineUsersForTenant(tenantId),
            active_floors: getActiveFloorSnapshot(tenantId),
          });

          broadcastToSiagaTenant(
            tenantId,
            'device.connected',
            {
              user_id: dbUser.id,
              full_name: dbUser.fullName,
              device_id: deviceId,
              connection_mode: 'online_ws',
            },
            connectionId,
          );
          return;
        }

        // Authenticated events
        if (event === 'ping') {
          sendEnvelope(ws, 'pong', client.tenantId, { ts: new Date().toISOString() });
          if (client.sessionId) {
            await db
              .update(siagaSessions)
              .set({ lastHeartbeatAt: new Date() })
              .where(eq(siagaSessions.id, client.sessionId));
          }
          return;
        }

        if (event === 'ptt.request') {
          const groupId = typeof data.group_id === 'string' ? data.group_id : '';
          const channelId = typeof data.channel_id === 'string' ? data.channel_id : '';
          const priority =
            data.priority === 'emergency' || data.priority === 'urgent' ? data.priority : 'normal';
          const clientSessionId =
            typeof data.client_session_id === 'string' ? data.client_session_id : undefined;

          if (client.isDemoReadOnly) {
            sendEnvelope(ws, 'ptt.denied', client.tenantId, {
              channel_id: channelId,
              client_session_id: clientSessionId ?? null,
              reason: 'DEMO_READ_ONLY',
            });
            return;
          }

          const result = await requestPttFloor({
            tenantId: client.tenantId,
            userId: client.userId,
            fullName: client.fullName,
            role: client.role,
            deviceId: client.deviceId,
            connectionId: client.connectionId,
            groupId,
            channelId,
            priority,
            clientSessionId,
          });

          if (result.granted) {
            sendEnvelope(ws, 'ptt.granted', client.tenantId, {
              ptt_session_id: result.floor.pttSessionId,
              client_session_id: result.floor.clientSessionId,
              channel_id: channelId,
              group_id: groupId,
              speaker_user_id: client.userId,
              max_duration_sec: result.floor.maxDurationSec,
              expires_at: new Date(result.floor.expiresAt).toISOString(),
            });
          } else {
            sendEnvelope(ws, 'ptt.denied', client.tenantId, {
              channel_id: channelId,
              client_session_id: clientSessionId ?? null,
              reason: result.reason,
              current_speaker_name: result.currentSpeakerName,
              current_speaker_user_id: result.currentSpeakerUserId,
            });
          }
          return;
        }

        if (event === 'ptt.audio_chunk') {
          const channelId = typeof data.channel_id === 'string' ? data.channel_id : '';
          const floor = floorByChannelId.get(channelId);
          if (!floor || floor.tenantId !== client.tenantId || floor.speakerUserId !== client.userId) {
            return;
          }
          const incomingClientSessionId =
            typeof data.client_session_id === 'string' && data.client_session_id.trim()
              ? data.client_session_id.trim()
              : null;
          if (incomingClientSessionId && incomingClientSessionId !== floor.clientSessionId) {
            return;
          }
          const chunk = typeof data.chunk === 'string' ? data.chunk : '';
          const mimeType = typeof data.mime_type === 'string' ? data.mime_type : 'audio/webm';
          if (!chunk || chunk.length > 350000) return;

          const seq = typeof data.seq === 'number' ? data.seq : 0;
          const packetId =
            typeof data.packet_id === 'string' && data.packet_id.trim().length > 0
              ? data.packet_id.trim().slice(0, 128)
              : `${floor.pttSessionId}:${seq}:${crypto.randomUUID().slice(0, 8)}`;

          if (floor.seenPacketIds.has(packetId)) {
            console.info(`[Siaga PTT] Dropped duplicate packet_id=${packetId} session=${floor.pttSessionId}`);
            return;
          }
          floor.seenPacketIds.add(packetId);
          if (floor.seenPacketIds.size > 512) {
            const oldest = floor.seenPacketIds.values().next().value;
            if (oldest) floor.seenPacketIds.delete(oldest);
          }

          // Exclude sender socket + duplicate tabs sharing the same browser deviceUuid so same-device never self-echoes,
          // while allowing a second physical device (e.g. HP + Laptop) to hear audio cleanly even on the same account.
          broadcastToSiagaGroup(
            client.tenantId,
            floor.groupId,
            'ptt.audio_chunk',
            {
              packet_id: packetId,
              channel_id: channelId,
              ptt_session_id: floor.pttSessionId,
              client_session_id: floor.clientSessionId,
              speaker_user_id: client.userId,
              speaker_name: client.fullName,
              sender_connection_id: client.connectionId,
              sender_device_uuid: client.deviceUuid,
              mime_type: mimeType,
              chunk,
              seq,
            },
            client.connectionId,
            undefined,
            client.deviceUuid,
          );
          return;
        }

        if (event === 'ptt.stopped') {
          const channelId = typeof data.channel_id === 'string' ? data.channel_id : '';
          const incomingClientSessionId =
            typeof data.client_session_id === 'string' && data.client_session_id.trim()
              ? data.client_session_id.trim()
              : undefined;
          await releasePttFloor(channelId, 'released', client.userId, incomingClientSessionId);
          return;
        }
      } catch (err) {
        console.error('Siaga WS message handling error:', err);
        if (!client) {
          ws.close(4003, 'Auth verification failed');
        }
      }
    });

    ws.on('close', async () => {
      clearTimeout(authTimeout);
      if (!client) return;
      const closing = client;
      clientsById.delete(closing.connectionId);

      // Release any floor currently held by this specific disconnecting socket
      for (const [chId, floor] of floorByChannelId.entries()) {
        const isHoldingConnection = floor.speakerConnectionId
          ? floor.speakerConnectionId === closing.connectionId
          : floor.speakerUserId === closing.userId;
        if (floor.tenantId === closing.tenantId && isHoldingConnection) {
          await releasePttFloor(chId, 'disconnected', closing.userId);
        }
      }

      if (closing.sessionId) {
        try {
          await db
            .update(siagaSessions)
            .set({ isActive: false, endedAt: new Date() })
            .where(eq(siagaSessions.id, closing.sessionId));
        } catch (err) {
          console.error('Error closing siaga session:', err);
        }
      }

      broadcastToSiagaTenant(closing.tenantId, 'device.disconnected', {
        user_id: closing.userId,
        full_name: closing.fullName,
        device_id: closing.deviceId,
        last_seen_at: new Date().toISOString(),
      });
    });
  });

  // Expose helper for audit verification
  return {
    wss,
    logAuditSafe: async (
      tenantId: string,
      actorUserId: string | null,
      action: string,
      entityType: string,
      entityId?: string,
      metadata?: Record<string, unknown>,
    ) => {
      await db.insert(siagaAuditLogs).values({
        tenantId,
        actorUserId,
        action,
        entityType,
        entityId: entityId ?? null,
        metadataJson: metadata ?? null,
      });
    },
  };
}
