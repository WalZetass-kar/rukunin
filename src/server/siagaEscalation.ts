import { and, eq, lt, lte } from 'drizzle-orm';
import { db } from '../db/index.ts';
import { siagaAuditLogs, siagaGroups, siagaSosAlerts, siagaSosResponses } from '../db/schema.ts';
import { broadcastToSiagaTenant } from './siagaWs.ts';

/**
 * Checks for triggered SOS alerts whose escalation deadline has passed
 * and automatically bumps escalationLevel up to level 2.
 */
export async function processDueSosEscalations(now: Date = new Date()): Promise<number> {
  const dueAlerts = await db
    .select({
      id: siagaSosAlerts.id,
      tenantId: siagaSosAlerts.tenantId,
      groupId: siagaSosAlerts.groupId,
      senderUserId: siagaSosAlerts.senderUserId,
      escalationLevel: siagaSosAlerts.escalationLevel,
      sosEscalationSec: siagaGroups.sosEscalationSec,
    })
    .from(siagaSosAlerts)
    .innerJoin(siagaGroups, eq(siagaSosAlerts.groupId, siagaGroups.id))
    .where(
      and(
        eq(siagaSosAlerts.status, 'triggered'),
        lt(siagaSosAlerts.escalationLevel, 2),
        lte(siagaSosAlerts.nextEscalationAt, now),
      ),
    );

  let escalatedCount = 0;

  for (const alert of dueAlerts) {
    const nextLevel = Math.min(2, alert.escalationLevel + 1);
    const escSec = Math.max(30, alert.sosEscalationSec || 120);
    const nextEscAt = nextLevel < 2 ? new Date(now.getTime() + escSec * 1000) : null;

    const updatedRows = await db
      .update(siagaSosAlerts)
      .set({
        escalationLevel: nextLevel,
        nextEscalationAt: nextEscAt,
        updatedAt: now,
      })
      .where(
        and(
          eq(siagaSosAlerts.id, alert.id),
          eq(siagaSosAlerts.status, 'triggered'),
          eq(siagaSosAlerts.escalationLevel, alert.escalationLevel),
        ),
      )
      .returning();

    if (updatedRows.length === 0) continue;

    const reason = 'Eskalasi otomatis sistem: belum ada respons ACK dalam batas waktu.';
    const [respRow] = await db
      .insert(siagaSosResponses)
      .values({
        tenantId: alert.tenantId,
        sosAlertId: alert.id,
        responderUserId: alert.senderUserId,
        responseType: 'escalated',
        note: `Eskalasi ke Level ${nextLevel}: ${reason}`,
        respondedAt: now,
      })
      .returning();

    await db.insert(siagaAuditLogs).values({
      tenantId: alert.tenantId,
      actorUserId: null,
      action: 'sos.auto_escalated',
      entityType: 'siaga_sos_alert',
      entityId: alert.id,
      metadataJson: { escalationLevel: nextLevel, reason },
    });

    broadcastToSiagaTenant(alert.tenantId, 'sos.escalated', {
      sos_alert_id: alert.id,
      escalation_level: nextLevel,
      reason,
      auto_escalated: true,
      response: { ...respRow, responderName: 'Sistem Siaga Otomatis' },
    });

    escalatedCount += 1;
  }

  return escalatedCount;
}

export function startSiagaEscalationScheduler(intervalMs = 15_000): () => void {
  const timer = setInterval(() => {
    void processDueSosEscalations().catch((err) => {
      console.error('Siaga SOS auto-escalation check failed:', err);
    });
  }, intervalMs);
  if (typeof timer.unref === 'function') {
    timer.unref();
  }
  return () => clearInterval(timer);
}
