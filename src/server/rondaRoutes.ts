import crypto from 'crypto';
import express from 'express';
import { and, asc, desc, eq } from 'drizzle-orm';
import { db, pool } from '../db/index.ts';
import { ensureCommunityTables } from './communityBootstrap.ts';
import {
  households,
  residents,
  rondaAssignments,
  rondaSchedules,
  siagaGroups,
  siagaMessages,
  tenants,
  users,
} from '../db/schema.ts';
import { requireAuth, requireTenantRole, type AuthRequest } from '../middleware/auth.ts';
import { ensureDefaultSiagaSetup } from './siagaRoutes.ts';
import { broadcastToSiagaGroup } from './siagaWs.ts';
import { getWaBotStatus, sendWaMessage } from './waBot.ts';

export const rondaRouter = express.Router();

const DAY_LABELS: Record<number, string> = {
  0: 'Minggu',
  1: 'Senin',
  2: 'Selasa',
  3: 'Rabu',
  4: 'Kamis',
  5: 'Jumat',
  6: 'Sabtu',
};

const DISPLAY_DAY_ORDER = [1, 2, 3, 4, 5, 6, 0];

function getJakartaClock(): { dayOfWeek: number; hour: number; dateKey: string } {
  const now = new Date();
  const short = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Jakarta',
    weekday: 'short',
  }).format(now);
  const map: Record<string, number> = {
    Sun: 0,
    Mon: 1,
    Tue: 2,
    Wed: 3,
    Thu: 4,
    Fri: 5,
    Sat: 6,
  };
  const dateKey = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
  const hourStr = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Jakarta',
    hour: '2-digit',
    hour12: false,
  }).format(now);
  const hour = (Number(hourStr) || 0) % 24;
  return { dayOfWeek: map[short] ?? now.getDay(), hour, dateKey };
}

function getJakartaDayOfWeek(): number {
  return getJakartaClock().dayOfWeek;
}

function parseDayOfWeek(raw: unknown): number | null {
  const num = Number(raw);
  if (!Number.isInteger(num) || num < 0 || num > 6) return null;
  return num;
}

async function ensureDefaultRondaSchedules(tenantId: string) {
  const existing = await db
    .select()
    .from(rondaSchedules)
    .where(eq(rondaSchedules.tenantId, tenantId));

  if (existing.length === 7) return existing;

  const existingDays = new Set(existing.map((s) => s.dayOfWeek));
  const missingDays = DISPLAY_DAY_ORDER.filter((d) => !existingDays.has(d));

  if (missingDays.length > 0) {
    await db
      .insert(rondaSchedules)
      .values(
        missingDays.map((dayOfWeek) => ({
          tenantId,
          dayOfWeek,
          shiftName: 'Ronda Malam',
          startTime: '22:00',
          endTime: '04:00',
          postLocation: 'Pos Kamling Utama',
          notes:
            dayOfWeek === 5 || dayOfWeek === 6
              ? 'Patroli keliling gerbang & gang lingkungan setiap 2 jam.'
              : null,
          isActive: true,
        })),
      )
      .onConflictDoNothing();
  }

  const allSchedules = await db
    .select()
    .from(rondaSchedules)
    .where(eq(rondaSchedules.tenantId, tenantId));

  // Only seed initial rotation on brand-new schedule setup when zero assignments exist
  if (existing.length === 0) {
    const existingAssign = await db
      .select({ id: rondaAssignments.id })
      .from(rondaAssignments)
      .where(eq(rondaAssignments.tenantId, tenantId))
      .limit(1);

    if (existingAssign.length === 0) {
      const residentRows = await db
        .select({
          id: residents.id,
          isPrimaryPayer: residents.isPrimaryPayer,
        })
        .from(residents)
        .where(and(eq(residents.tenantId, tenantId), eq(residents.status, 'active')))
        .orderBy(desc(residents.isPrimaryPayer), asc(residents.createdAt));

      const pool = residentRows.filter((r) => r.isPrimaryPayer);
      const candidates = pool.length > 0 ? pool : residentRows;
      if (candidates.length > 0) {
        const schedByDay = new Map(allSchedules.map((s) => [s.dayOfWeek, s.id]));
        const seedValues: Array<typeof rondaAssignments.$inferInsert> = [];
        candidates.forEach((resRow, idx) => {
          const day = DISPLAY_DAY_ORDER[idx % DISPLAY_DAY_ORDER.length];
          const scheduleId = schedByDay.get(day);
          if (!scheduleId) return;
          seedValues.push({
            tenantId,
            scheduleId,
            residentId: resRow.id,
            isLeader: idx < DISPLAY_DAY_ORDER.length,
          });
        });
        if (seedValues.length > 0) {
          await db.insert(rondaAssignments).values(seedValues).onConflictDoNothing();
        }
      }
    }
  }

  return allSchedules;
}

rondaRouter.get('/schedule', requireAuth, requireTenantRole(), async (req: AuthRequest, res) => {
  try {
    const ctx = req.tenantContext!;
    const dbUser = req.dbUser!;
    const todayDayOfWeek = getJakartaDayOfWeek();

    const scheduleRows = await ensureDefaultRondaSchedules(ctx.tenantId);

    const assignmentRows = await db
      .select({
        id: rondaAssignments.id,
        scheduleId: rondaAssignments.scheduleId,
        residentId: rondaAssignments.residentId,
        isLeader: rondaAssignments.isLeader,
        note: rondaAssignments.note,
        fullName: residents.fullName,
        phone: residents.phone,
        userId: residents.userId,
        houseCode: households.houseCode,
      })
      .from(rondaAssignments)
      .innerJoin(residents, eq(rondaAssignments.residentId, residents.id))
      .innerJoin(households, eq(residents.householdId, households.id))
      .where(eq(rondaAssignments.tenantId, ctx.tenantId))
      .orderBy(desc(rondaAssignments.isLeader), asc(households.houseCode), asc(residents.fullName));

    const myResidentRows = await db
      .select({
        id: residents.id,
        householdId: residents.householdId,
      })
      .from(residents)
      .where(and(eq(residents.tenantId, ctx.tenantId), eq(residents.userId, dbUser.id), eq(residents.status, 'active')));

    const myResidentIds = new Set(myResidentRows.map((r) => r.id));
    const myHouseholdIds = new Set(myResidentRows.map((r) => r.householdId));

    // Also inspect all active residents in my household so family members/heads show clearly
    const householdResidentRows =
      myHouseholdIds.size > 0
        ? await db
            .select({ id: residents.id, householdId: residents.householdId })
            .from(residents)
            .where(and(eq(residents.tenantId, ctx.tenantId), eq(residents.status, 'active')))
        : [];
    const myRelatedResidentIds = new Set<string>(myResidentIds);
    for (const r of householdResidentRows) {
      if (myHouseholdIds.has(r.householdId)) {
        myRelatedResidentIds.add(r.id);
      }
    }

    const scheduleByDay = new Map(scheduleRows.map((s) => [s.dayOfWeek, s]));
    const assignmentsBySchedule = new Map<string, typeof assignmentRows>();
    for (const row of assignmentRows) {
      const list = assignmentsBySchedule.get(row.scheduleId) ?? [];
      list.push(row);
      assignmentsBySchedule.set(row.scheduleId, list);
    }

    const schedules = DISPLAY_DAY_ORDER.map((dayOfWeek) => {
      const sched = scheduleByDay.get(dayOfWeek)!;
      const members = (assignmentsBySchedule.get(sched.id) ?? []).map((m) => ({
        id: m.id,
        residentId: m.residentId,
        userId: m.userId,
        fullName: m.fullName,
        houseCode: m.houseCode,
        phone: m.phone,
        isLeader: m.isLeader,
        note: m.note,
        isMe: myRelatedResidentIds.has(m.residentId) || m.userId === dbUser.id,
      }));
      const isMine = members.some((m) => m.isMe);

      return {
        id: sched.id,
        dayOfWeek,
        dayLabel: DAY_LABELS[dayOfWeek],
        shiftName: sched.shiftName,
        startTime: sched.startTime,
        endTime: sched.endTime,
        postLocation: sched.postLocation,
        notes: sched.notes,
        isActive: sched.isActive,
        isToday: dayOfWeek === todayDayOfWeek,
        isMine,
        assignments: members,
      };
    });

    const mySchedules = schedules
      .filter((s) => s.isMine && s.isActive)
      .map((s) => {
        const myEntry = s.assignments.find((a) => a.isMe);
        return {
          scheduleId: s.id,
          dayOfWeek: s.dayOfWeek,
          dayLabel: s.dayLabel,
          shiftName: s.shiftName,
          startTime: s.startTime,
          endTime: s.endTime,
          postLocation: s.postLocation,
          isToday: s.isToday,
          isLeader: Boolean(myEntry?.isLeader),
          teammatesCount: Math.max(0, s.assignments.length - 1),
        };
      });

    const availableResidents =
      ctx.role === 'rt_chair' || ctx.role === 'staff'
        ? await db
            .select({
              id: residents.id,
              fullName: residents.fullName,
              phone: residents.phone,
              isPrimaryPayer: residents.isPrimaryPayer,
              houseCode: households.houseCode,
            })
            .from(residents)
            .innerJoin(households, eq(residents.householdId, households.id))
            .where(and(eq(residents.tenantId, ctx.tenantId), eq(residents.status, 'active')))
            .orderBy(asc(households.houseCode), asc(residents.fullName))
        : [];

    res.json({
      canManage: ctx.role === 'rt_chair' || ctx.role === 'staff',
      todayDayOfWeek,
      todayLabel: DAY_LABELS[todayDayOfWeek],
      myResidentId: myResidentRows[0]?.id ?? null,
      mySchedules,
      schedules,
      availableResidents,
    });
  } catch (error) {
    console.error('Error loading ronda schedule:', error);
    res.status(500).json({ error: { code: 'INTERNAL_ERROR', message: 'Gagal memuat jadwal ronda.' } });
  }
});

rondaRouter.put(
  '/schedule/:dayOfWeek',
  requireAuth,
  requireTenantRole(['rt_chair', 'staff']),
  async (req: AuthRequest, res) => {
    try {
      const ctx = req.tenantContext!;
      const dayOfWeek = parseDayOfWeek(req.params.dayOfWeek);
      if (dayOfWeek === null) {
        res.status(400).json({ error: { code: 'INVALID_DAY', message: 'Hari harus antara 0 (Minggu) hingga 6 (Sabtu).' } });
        return;
      }

      await ensureDefaultRondaSchedules(ctx.tenantId);

      const { shiftName, startTime, endTime, postLocation, notes, isActive } = req.body ?? {};
      const [updated] = await db
        .update(rondaSchedules)
        .set({
          ...(typeof shiftName === 'string' && shiftName.trim() ? { shiftName: shiftName.trim().slice(0, 120) } : {}),
          ...(typeof startTime === 'string' && startTime.trim() ? { startTime: startTime.trim().slice(0, 10) } : {}),
          ...(typeof endTime === 'string' && endTime.trim() ? { endTime: endTime.trim().slice(0, 10) } : {}),
          ...(typeof postLocation === 'string' && postLocation.trim()
            ? { postLocation: postLocation.trim().slice(0, 160) }
            : {}),
          ...(notes !== undefined ? { notes: typeof notes === 'string' && notes.trim() ? notes.trim() : null } : {}),
          ...(typeof isActive === 'boolean' ? { isActive } : {}),
          updatedAt: new Date(),
        })
        .where(and(eq(rondaSchedules.tenantId, ctx.tenantId), eq(rondaSchedules.dayOfWeek, dayOfWeek)))
        .returning();

      res.json({ schedule: updated });
    } catch (error) {
      console.error('Error updating ronda schedule:', error);
      res.status(500).json({ error: { code: 'INTERNAL_ERROR', message: 'Gagal memperbarui pengaturan shift ronda.' } });
    }
  },
);

rondaRouter.post(
  '/assign',
  requireAuth,
  requireTenantRole(['rt_chair', 'staff']),
  async (req: AuthRequest, res) => {
    try {
      const ctx = req.tenantContext!;
      const { dayOfWeek: rawDay, residentId, isLeader, note } = req.body ?? {};
      const dayOfWeek = parseDayOfWeek(rawDay);
      if (dayOfWeek === null || typeof residentId !== 'string' || !residentId.trim()) {
        res.status(400).json({ error: { code: 'INVALID_INPUT', message: 'Hari dan warga wajib diisi.' } });
        return;
      }

      const [resRow] = await db
        .select({ id: residents.id })
        .from(residents)
        .where(and(eq(residents.id, residentId.trim()), eq(residents.tenantId, ctx.tenantId), eq(residents.status, 'active')))
        .limit(1);

      if (!resRow) {
        res.status(404).json({ error: { code: 'RESIDENT_NOT_FOUND', message: 'Data warga aktif tidak ditemukan di RT ini.' } });
        return;
      }

      const schedules = await ensureDefaultRondaSchedules(ctx.tenantId);
      const targetSchedule = schedules.find((s) => s.dayOfWeek === dayOfWeek);
      if (!targetSchedule) {
        res.status(404).json({ error: { code: 'SCHEDULE_NOT_FOUND', message: 'Jadwal hari ronda tidak ditemukan.' } });
        return;
      }

      const [existing] = await db
        .select()
        .from(rondaAssignments)
        .where(
          and(
            eq(rondaAssignments.tenantId, ctx.tenantId),
            eq(rondaAssignments.scheduleId, targetSchedule.id),
            eq(rondaAssignments.residentId, resRow.id),
          ),
        )
        .limit(1);

      if (existing) {
        const [updated] = await db
          .update(rondaAssignments)
          .set({
            ...(typeof isLeader === 'boolean' ? { isLeader } : {}),
            ...(note !== undefined ? { note: typeof note === 'string' && note.trim() ? note.trim().slice(0, 160) : null } : {}),
          })
          .where(eq(rondaAssignments.id, existing.id))
          .returning();
        res.json({ assignment: updated });
        return;
      }

      const [inserted] = await db
        .insert(rondaAssignments)
        .values({
          tenantId: ctx.tenantId,
          scheduleId: targetSchedule.id,
          residentId: resRow.id,
          isLeader: Boolean(isLeader),
          note: typeof note === 'string' && note.trim() ? note.trim().slice(0, 160) : null,
        })
        .returning();

      res.status(201).json({ assignment: inserted });
    } catch (error) {
      console.error('Error assigning ronda member:', error);
      res.status(500).json({ error: { code: 'INTERNAL_ERROR', message: 'Gagal menambahkan petugas ronda.' } });
    }
  },
);

rondaRouter.patch(
  '/assign/:id',
  requireAuth,
  requireTenantRole(['rt_chair', 'staff']),
  async (req: AuthRequest, res) => {
    try {
      const ctx = req.tenantContext!;
      const { isLeader, note } = req.body ?? {};
      const [updated] = await db
        .update(rondaAssignments)
        .set({
          ...(typeof isLeader === 'boolean' ? { isLeader } : {}),
          ...(note !== undefined ? { note: typeof note === 'string' && note.trim() ? note.trim().slice(0, 160) : null } : {}),
        })
        .where(and(eq(rondaAssignments.id, req.params.id), eq(rondaAssignments.tenantId, ctx.tenantId)))
        .returning();

      if (!updated) {
        res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Penugasan ronda tidak ditemukan.' } });
        return;
      }
      res.json({ assignment: updated });
    } catch (error) {
      console.error('Error updating ronda assignment:', error);
      res.status(500).json({ error: { code: 'INTERNAL_ERROR', message: 'Gagal memperbarui status petugas ronda.' } });
    }
  },
);

rondaRouter.delete(
  '/assign/:id',
  requireAuth,
  requireTenantRole(['rt_chair', 'staff']),
  async (req: AuthRequest, res) => {
    try {
      const ctx = req.tenantContext!;
      const deleted = await db
        .delete(rondaAssignments)
        .where(and(eq(rondaAssignments.id, req.params.id), eq(rondaAssignments.tenantId, ctx.tenantId)))
        .returning({ id: rondaAssignments.id });

      if (deleted.length === 0) {
        res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Penugasan ronda tidak ditemukan.' } });
        return;
      }
      res.json({ deletedId: deleted[0].id });
    } catch (error) {
      console.error('Error deleting ronda assignment:', error);
      res.status(500).json({ error: { code: 'INTERNAL_ERROR', message: 'Gagal menghapus petugas ronda.' } });
    }
  },
);

rondaRouter.post(
  '/auto-generate',
  requireAuth,
  requireTenantRole(['rt_chair', 'staff']),
  async (req: AuthRequest, res) => {
    try {
      const ctx = req.tenantContext!;
      const replaceExisting = req.body?.replaceExisting !== false;
      const primaryPayersOnly = req.body?.primaryPayersOnly !== false;

      const schedules = await ensureDefaultRondaSchedules(ctx.tenantId);
      const activeDays = DISPLAY_DAY_ORDER.filter((d) => schedules.find((s) => s.dayOfWeek === d)?.isActive);
      const targetDays = activeDays.length > 0 ? activeDays : DISPLAY_DAY_ORDER;

      const allResidents = await db
        .select({
          id: residents.id,
          isPrimaryPayer: residents.isPrimaryPayer,
        })
        .from(residents)
        .where(and(eq(residents.tenantId, ctx.tenantId), eq(residents.status, 'active')))
        .orderBy(desc(residents.isPrimaryPayer), asc(residents.createdAt));

      const filtered = primaryPayersOnly ? allResidents.filter((r) => r.isPrimaryPayer) : allResidents;
      const pool = filtered.length > 0 ? filtered : allResidents;

      if (pool.length === 0) {
        res.status(400).json({ error: { code: 'NO_RESIDENTS', message: 'Belum ada data warga aktif untuk dibagi jadwalnya.' } });
        return;
      }

      if (replaceExisting) {
        await db.delete(rondaAssignments).where(eq(rondaAssignments.tenantId, ctx.tenantId));
      }

      const schedByDay = new Map(schedules.map((s) => [s.dayOfWeek, s.id]));
      const values: Array<typeof rondaAssignments.$inferInsert> = [];
      pool.forEach((resident, idx) => {
        const day = targetDays[idx % targetDays.length];
        const scheduleId = schedByDay.get(day);
        if (!scheduleId) return;
        values.push({
          tenantId: ctx.tenantId,
          scheduleId,
          residentId: resident.id,
          isLeader: idx < targetDays.length,
        });
      });

      if (values.length > 0) {
        await db.insert(rondaAssignments).values(values).onConflictDoNothing();
      }

      res.json({ assignedCount: values.length, daysCount: targetDays.length });
    } catch (error) {
      console.error('Error auto-generating ronda schedule:', error);
      res.status(500).json({ error: { code: 'INTERNAL_ERROR', message: 'Gagal membagi jadwal ronda otomatis.' } });
    }
  },
);

async function dispatchRondaRemindersForTenant(params: {
  tenantId: string;
  tenantName: string;
  actorUserId: string;
  actorName: string;
  dayOfWeek: number;
}): Promise<{
  dayOfWeek: number;
  dayLabel: string;
  assignedCount: number;
  siagaNotified: boolean;
  waConnected: boolean;
  waSentCount: number;
} | null> {
  const { tenantId, tenantName, actorUserId, actorName, dayOfWeek } = params;
  const schedules = await ensureDefaultRondaSchedules(tenantId);
  const targetSched = schedules.find((s) => s.dayOfWeek === dayOfWeek);
  if (!targetSched || !targetSched.isActive) {
    return null;
  }

  const assigned = await db
    .select({
      fullName: residents.fullName,
      phone: residents.phone,
      houseCode: households.houseCode,
      isLeader: rondaAssignments.isLeader,
    })
    .from(rondaAssignments)
    .innerJoin(residents, eq(rondaAssignments.residentId, residents.id))
    .innerJoin(households, eq(residents.householdId, households.id))
    .where(and(eq(rondaAssignments.tenantId, tenantId), eq(rondaAssignments.scheduleId, targetSched.id)))
    .orderBy(desc(rondaAssignments.isLeader), asc(households.houseCode));

  const dayLabel = DAY_LABELS[dayOfWeek];
  const rosterText =
    assigned.length > 0
      ? assigned
          .map(
            (a, idx) =>
              `${idx + 1}. ${a.fullName} (${a.houseCode})${a.isLeader ? ' - Komandan Regu' : ''}`,
          )
          .join('\n')
      : 'Belum ada petugas terjadwal.';

  const messageText = [
    `Pengingat Piket Ronda Malam (${dayLabel})`,
    `${targetSched.shiftName} · ${targetSched.startTime}–${targetSched.endTime} · ${targetSched.postLocation}`,
    '',
    rosterText,
  ].join('\n');

  await ensureDefaultSiagaSetup(tenantId, actorUserId, tenantName);
  const [defaultGroup] = await db
    .select({ id: siagaGroups.id })
    .from(siagaGroups)
    .where(and(eq(siagaGroups.tenantId, tenantId), eq(siagaGroups.isActive, true)))
    .orderBy(desc(siagaGroups.isDefault), asc(siagaGroups.createdAt))
    .limit(1);

  let siagaNotified = false;
  if (defaultGroup) {
    const [savedMsg] = await db
      .insert(siagaMessages)
      .values({
        tenantId,
        groupId: defaultGroup.id,
        senderUserId: actorUserId,
        clientMessageId: crypto.randomUUID(),
        messageType: 'text',
        ciphertextPayload: messageText,
        originMode: 'online',
      })
      .returning();

    broadcastToSiagaGroup(tenantId, defaultGroup.id, 'chat.message', {
      id: savedMsg.id,
      groupId: defaultGroup.id,
      senderUserId: actorUserId,
      senderName: actorName,
      messageType: 'text',
      content: messageText,
      originCreatedAt: savedMsg.originCreatedAt.toISOString(),
    });
    siagaNotified = true;
  }

  const waStatus = await getWaBotStatus();
  let waSentCount = 0;
  if (waStatus.status === 'connected' && assigned.length > 0) {
    for (const person of assigned) {
      if (!person.phone) continue;
      const waBody = `Halo *${person.fullName}* (${person.houseCode}), pengingat piket *${targetSched.shiftName}* malam *${dayLabel}* pukul *${targetSched.startTime}–${targetSched.endTime}* di *${targetSched.postLocation}* (${tenantName}). Terima kasih!`;
      const sent = await sendWaMessage(person.phone, waBody);
      if (sent) waSentCount += 1;
    }
  }

  return {
    dayOfWeek,
    dayLabel,
    assignedCount: assigned.length,
    siagaNotified,
    waConnected: waStatus.status === 'connected',
    waSentCount,
  };
}

const autoRemindedKeys = new Set<string>();

export async function runAutoRondaRemindersIfDue(): Promise<number> {
  const { dayOfWeek, hour, dateKey } = getJakartaClock();
  // Kirim pengingat otomatis mulai pukul 18:00 WIB setiap malam
  if (hour < 18) return 0;

  const activeTenants = await db
    .select({ id: tenants.id, name: tenants.name })
    .from(tenants)
    .where(eq(tenants.status, 'active'));

  if (activeTenants.length === 0) return 0;

  const [fallbackActor] = await db
    .select({ id: users.id, fullName: users.fullName })
    .from(users)
    .where(eq(users.isActive, true))
    .limit(1);

  if (!fallbackActor) return 0;

  let dispatched = 0;
  for (const t of activeTenants) {
    const key = `${t.id}:${dateKey}`;
    if (autoRemindedKeys.has(key)) continue;

    const hasTonightAssignments = await db
      .select({ id: rondaAssignments.id })
      .from(rondaAssignments)
      .innerJoin(rondaSchedules, eq(rondaAssignments.scheduleId, rondaSchedules.id))
      .where(
        and(
          eq(rondaAssignments.tenantId, t.id),
          eq(rondaSchedules.dayOfWeek, dayOfWeek),
          eq(rondaSchedules.isActive, true),
        ),
      )
      .limit(1);

    if (hasTonightAssignments.length === 0) {
      autoRemindedKeys.add(key);
      continue;
    }

    autoRemindedKeys.add(key);
    const res = await dispatchRondaRemindersForTenant({
      tenantId: t.id,
      tenantName: t.name,
      actorUserId: fallbackActor.id,
      actorName: 'Sistem Ronda Otomatis',
      dayOfWeek,
    });
    if (res) dispatched += 1;
  }

  return dispatched;
}

export function startRondaReminderScheduler(intervalMs = 10 * 60 * 1000): () => void {
  const timer = setInterval(() => {
    void runAutoRondaRemindersIfDue().catch((err) => {
      console.error('Auto ronda reminder check failed:', err);
    });
  }, intervalMs);
  if (typeof timer.unref === 'function') {
    timer.unref();
  }
  return () => clearInterval(timer);
}

rondaRouter.post(
  '/remind',
  requireAuth,
  requireTenantRole(['rt_chair', 'staff']),
  async (req: AuthRequest, res) => {
    try {
      const ctx = req.tenantContext!;
      const dbUser = req.dbUser!;
      const dayOfWeek = parseDayOfWeek(req.body?.dayOfWeek) ?? getJakartaDayOfWeek();

      const result = await dispatchRondaRemindersForTenant({
        tenantId: ctx.tenantId,
        tenantName: ctx.tenantName,
        actorUserId: dbUser.id,
        actorName: dbUser.fullName,
        dayOfWeek,
      });

      if (!result) {
        res.status(404).json({ error: { code: 'SCHEDULE_NOT_FOUND', message: 'Jadwal ronda tidak ditemukan atau nonaktif.' } });
        return;
      }

      res.json(result);
    } catch (error) {
      console.error('Error sending ronda reminder:', error);
      res.status(500).json({ error: { code: 'INTERNAL_ERROR', message: 'Gagal mengirim pengingat ronda.' } });
    }
  },
);

// ============================================================
// #4 Presensi / Check-in Piket Ronda & Rekap Kehadiran Bulanan
// ============================================================
rondaRouter.get(
  '/checkins',
  requireAuth,
  requireTenantRole(['rt_chair', 'treasurer', 'staff', 'resident']),
  async (req: AuthRequest, res) => {
    try {
      await ensureCommunityTables();
      const tenantId = req.tenantContext!.tenantId;
      const userId = req.dbUser!.id;
      const clock = getJakartaClock();
      const rawMonth = typeof req.query.month === 'string' ? req.query.month.trim() : '';
      const monthPrefix = /^\d{4}-\d{2}$/.test(rawMonth) ? rawMonth : clock.dateKey.slice(0, 7);

      const [todayRes, recentRes, summaryRes] = await Promise.all([
        pool.query(
          `SELECT * FROM ronda_checkins
           WHERE tenant_id = $1 AND check_in_date = $2
           ORDER BY created_at DESC`,
          [tenantId, clock.dateKey],
        ),
        pool.query(
          `SELECT * FROM ronda_checkins
           WHERE tenant_id = $1 AND check_in_date LIKE $2
           ORDER BY check_in_date DESC, created_at DESC
           LIMIT 60`,
          [tenantId, `${monthPrefix}%`],
        ),
        pool.query(
          `SELECT user_id, full_name, MAX(house_code) AS house_code,
                  COUNT(*)::int AS total_checkins,
                  MAX(check_in_date) AS last_checkin_date
           FROM ronda_checkins
           WHERE tenant_id = $1 AND check_in_date LIKE $2
           GROUP BY user_id, full_name
           ORDER BY total_checkins DESC, full_name ASC`,
          [tenantId, `${monthPrefix}%`],
        ),
      ]);

      const mapRow = (r: Record<string, unknown>) => ({
        id: r.id,
        userId: r.user_id,
        fullName: r.full_name,
        houseCode: r.house_code,
        dayOfWeek: r.day_of_week,
        checkInDate: r.check_in_date,
        note: r.note,
        latitude: r.latitude,
        longitude: r.longitude,
        status: r.status,
        createdAt: r.created_at,
      });

      const todayCheckins = todayRes.rows.map(mapRow);
      res.json({
        todayDate: clock.dateKey,
        month: monthPrefix,
        myCheckedInToday: todayCheckins.some((c) => c.userId === userId),
        todayCheckins,
        recentCheckins: recentRes.rows.map(mapRow),
        monthlySummary: summaryRes.rows.map((r) => ({
          userId: r.user_id,
          fullName: r.full_name,
          houseCode: r.house_code,
          totalCheckins: Number(r.total_checkins) || 0,
          lastCheckinDate: r.last_checkin_date,
        })),
      });
    } catch (err) {
      console.error('[ronda] checkins list error:', err);
      res.status(500).json({ error: { code: 'RONDA_CHECKINS_ERROR', message: 'Gagal memuat presensi ronda.' } });
    }
  },
);

rondaRouter.post(
  '/checkin',
  requireAuth,
  requireTenantRole(['rt_chair', 'treasurer', 'staff', 'resident']),
  async (req: AuthRequest, res) => {
    try {
      await ensureCommunityTables();
      const tenantId = req.tenantContext!.tenantId;
      const user = req.dbUser!;
      const clock = getJakartaClock();
      const body = req.body ?? {};

      const note = String(body.note ?? '').trim().slice(0, 500) || 'Hadir piket ronda · situasi aman terkendali';
      let latitude: string | null = null;
      let longitude: string | null = null;
      if (body.latitude !== undefined && body.longitude !== undefined && body.latitude !== null && body.longitude !== null) {
        const lat = Number(body.latitude);
        const lng = Number(body.longitude);
        if (Number.isFinite(lat) && Number.isFinite(lng) && lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180) {
          latitude = lat.toFixed(7);
          longitude = lng.toFixed(7);
        }
      }

      const resLookup = await pool.query<{ id: string; full_name: string; house_code: string | null }>(
        `SELECT r.id, r.full_name, h.house_code
         FROM residents r
         LEFT JOIN households h ON h.id = r.household_id
         WHERE r.tenant_id = $1 AND r.user_id = $2
         LIMIT 1`,
        [tenantId, user.id],
      );
      const linked = resLookup.rows[0];

      const upserted = await pool.query(
        `INSERT INTO ronda_checkins (
           tenant_id, user_id, resident_id, full_name, house_code,
           day_of_week, check_in_date, note, latitude, longitude, status
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, 'present')
         ON CONFLICT (tenant_id, user_id, check_in_date)
         DO UPDATE SET
           note = EXCLUDED.note,
           latitude = COALESCE(EXCLUDED.latitude, ronda_checkins.latitude),
           longitude = COALESCE(EXCLUDED.longitude, ronda_checkins.longitude),
           created_at = NOW()
         RETURNING *`,
        [
          tenantId,
          user.id,
          linked?.id ?? null,
          linked?.full_name || user.fullName,
          linked?.house_code ?? null,
          clock.dayOfWeek,
          clock.dateKey,
          note,
          latitude,
          longitude,
        ],
      );

      res.status(201).json({ checkin: upserted.rows[0] });
    } catch (err) {
      console.error('[ronda] checkin error:', err);
      res.status(500).json({ error: { code: 'RONDA_CHECKIN_ERROR', message: 'Gagal mencatat check-in piket ronda.' } });
    }
  },
);
