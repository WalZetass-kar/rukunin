import crypto from 'crypto';
import express from 'express';
import { and, desc, eq, sql } from 'drizzle-orm';
import { db } from '../db/index.ts';
import {
  auditLogs,
  households,
  memberships,
  residents,
  tenants,
  users,
} from '../db/schema.ts';
import { requireAuth, requirePlatformAdmin, type AuthRequest } from '../middleware/auth.ts';
import {
  connectWaBot,
  disconnectWaBot,
  getWaBotStatus,
  savePlatformWaSettings,
  sendWaMessage,
} from './waBot.ts';

export const platformRouter = express.Router();

function hashReviewToken(raw: string): string {
  return crypto.createHash('sha256').update(raw.trim()).digest('hex');
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

// Step 1 (Read-only): Render confirmation page so link-preview crawlers cannot accidentally approve/reject via GET
platformRouter.get('/tenants/review', async (req, res) => {
  try {
    const rawToken = typeof req.query.token === 'string' ? req.query.token.trim() : '';
    const action = typeof req.query.action === 'string' ? req.query.action.trim() : '';

    if (!rawToken || !['approve', 'reject'].includes(action)) {
      res.status(400).send('<h3>Tautan persetujuan tidak valid.</h3>');
      return;
    }

    const tokenHash = hashReviewToken(rawToken);
    const [tenant] = await db
      .select()
      .from(tenants)
      .where(eq(tenants.reviewTokenHash, tokenHash))
      .limit(1);

    if (!tenant) {
      res.status(404).send('<h3>Token persetujuan tidak ditemukan atau sudah digunakan.</h3>');
      return;
    }

    if (tenant.reviewTokenExpiresAt && new Date(tenant.reviewTokenExpiresAt) < new Date()) {
      res.status(410).send('<h3>Token persetujuan sudah kedaluwarsa. Silakan proses lewat Panel Super Admin.</h3>');
      return;
    }

    const isApprove = action === 'approve';
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.send(`<!doctype html>
<html lang="id">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Konfirmasi RuangRT</title></head>
<body style="font-family:system-ui,sans-serif;background:#F5F7F4;color:#202925;display:flex;align-items:center;justify-content:center;min-height:100vh;margin:0;padding:16px;">
  <div style="max-width:440px;width:100%;background:#fff;border:1px solid #E2E8F0;border-radius:16px;padding:24px;text-align:center;">
    <h2 style="margin:0 0 8px;color:#173C35;">${isApprove ? 'Konfirmasi Setujui Lingkungan RT?' : 'Konfirmasi Tolak Pengajuan RT?'}</h2>
    <p style="margin:0 0 20px;font-size:14px;color:#52605A;">
      <strong>${escapeHtml(tenant.name)}</strong> (${escapeHtml(tenant.tenantCode)})
    </p>
    <form method="POST" action="/api/v1/platform/tenants/review" style="margin:0;">
      <input type="hidden" name="token" value="${escapeHtml(rawToken)}" />
      <input type="hidden" name="action" value="${escapeHtml(action)}" />
      <button type="submit" style="width:100%;padding:12px 16px;border:0;border-radius:10px;font-weight:700;font-size:14px;cursor:pointer;color:#fff;background:${isApprove ? '#173C35' : '#DC2626'};">
        ${isApprove ? 'Ya, Setujui & Aktifkan RT' : 'Ya, Tolak Pengajuan RT'}
      </button>
    </form>
  </div>
</body>
</html>`);
  } catch (error) {
    console.error('Review confirmation error:', error);
    res.status(500).send('<h3>Gagal memuat halaman konfirmasi persetujuan RT.</h3>');
  }
});

// Step 2 (POST): Execute Approval / Rejection only after explicit form submission
platformRouter.post('/tenants/review', async (req, res) => {
  try {
    const rawToken = typeof req.body?.token === 'string' ? req.body.token.trim() : '';
    const action = typeof req.body?.action === 'string' ? req.body.action.trim() : '';

    if (!rawToken || !['approve', 'reject'].includes(action)) {
      res.status(400).send('<h3>Permintaan persetujuan tidak valid.</h3>');
      return;
    }

    const tokenHash = hashReviewToken(rawToken);
    const [tenant] = await db
      .select()
      .from(tenants)
      .where(eq(tenants.reviewTokenHash, tokenHash))
      .limit(1);

    if (!tenant) {
      res.status(404).send('<h3>Token persetujuan tidak ditemukan atau sudah digunakan.</h3>');
      return;
    }

    if (tenant.reviewTokenExpiresAt && new Date(tenant.reviewTokenExpiresAt) < new Date()) {
      res.status(410).send('<h3>Token persetujuan sudah kedaluwarsa. Silakan proses lewat Panel Super Admin.</h3>');
      return;
    }

    const nextStatus = action === 'approve' ? 'active' : 'rejected';
    await db
      .update(tenants)
      .set({
        status: nextStatus,
        reviewedAt: new Date(),
        reviewTokenHash: null,
        reviewTokenExpiresAt: null,
        reviewNote: `Diproses via konfirmasi tautan (${action})`,
      })
      .where(eq(tenants.id, tenant.id));

    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.send(`<!doctype html>
<html lang="id">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Konfirmasi RuangRT</title></head>
<body style="font-family:system-ui,sans-serif;background:#F5F7F4;color:#202925;display:flex;align-items:center;justify-content:center;min-height:100vh;margin:0;padding:16px;">
  <div style="max-width:440px;width:100%;background:#fff;border:1px solid #E2E8F0;border-radius:16px;padding:24px;text-align:center;">
    <div style="font-size:32px;margin-bottom:8px;">${nextStatus === 'active' ? '✅' : '❌'}</div>
    <h2 style="margin:0 0 8px;color:#173C35;">${nextStatus === 'active' ? 'Lingkungan RT Disetujui' : 'Pengajuan RT Ditolak'}</h2>
    <p style="margin:0;font-size:14px;color:#52605A;">
      <strong>${escapeHtml(tenant.name)}</strong> (${escapeHtml(tenant.tenantCode)}) kini berstatus <strong>${nextStatus}</strong>.
    </p>
  </div>
</body>
</html>`);
  } catch (error) {
    console.error('Review link error:', error);
    res.status(500).send('<h3>Gagal memproses persetujuan RT.</h3>');
  }
});

// Super Admin Protected Endpoints
platformRouter.use(requireAuth, requirePlatformAdmin);

platformRouter.get('/overview', async (_req: AuthRequest, res) => {
  try {
    const [tenantStats] = await db
      .select({
        total: sql<number>`count(*)::int`,
        pending: sql<number>`count(*) filter (where ${tenants.status} = 'pending_review')::int`,
        active: sql<number>`count(*) filter (where ${tenants.status} = 'active')::int`,
        suspended: sql<number>`count(*) filter (where ${tenants.status} = 'suspended')::int`,
        rejected: sql<number>`count(*) filter (where ${tenants.status} = 'rejected')::int`,
      })
      .from(tenants);

    const [userStats] = await db
      .select({
        total: sql<number>`count(*)::int`,
        admins: sql<number>`count(*) filter (where ${users.isPlatformAdmin} = true)::int`,
        active: sql<number>`count(*) filter (where ${users.isActive} = true)::int`,
      })
      .from(users);

    const [householdStats] = await db
      .select({ total: sql<number>`count(*)::int` })
      .from(households);

    const [residentStats] = await db
      .select({ total: sql<number>`count(*)::int` })
      .from(residents);

    const wa = await getWaBotStatus();

    res.json({
      overview: {
        tenants: tenantStats ?? { total: 0, pending: 0, active: 0, suspended: 0, rejected: 0 },
        users: userStats ?? { total: 0, admins: 0, active: 0 },
        households: householdStats?.total ?? 0,
        residents: residentStats?.total ?? 0,
        waStatus: wa.status,
      },
    });
  } catch (error) {
    console.error('Overview error:', error);
    res.status(500).json({ error: { code: 'OVERVIEW_ERROR', message: 'Gagal memuat ringkasan platform.' } });
  }
});

platformRouter.get('/wa/status', async (_req: AuthRequest, res) => {
  try {
    const status = await getWaBotStatus();
    res.json({ wa: status });
  } catch (error) {
    res.status(500).json({ error: { code: 'WA_STATUS_ERROR', message: 'Gagal memuat status bot WhatsApp.' } });
  }
});

platformRouter.patch('/wa/settings', async (req: AuthRequest, res) => {
  try {
    const { adminNotifyPhone, botPhoneNumber } = req.body ?? {};
    const status = await savePlatformWaSettings({
      adminNotifyPhone: typeof adminNotifyPhone === 'string' ? adminNotifyPhone : undefined,
      botPhoneNumber: typeof botPhoneNumber === 'string' ? botPhoneNumber : undefined,
    });
    res.json({ wa: status });
  } catch (error) {
    res.status(500).json({ error: { code: 'WA_SETTINGS_ERROR', message: 'Gagal menyimpan nomor WhatsApp bot.' } });
  }
});

platformRouter.post('/wa/connect', async (req: AuthRequest, res) => {
  try {
    const { mode, botPhoneNumber } = req.body ?? {};
    const safeMode = mode === 'pairing' ? 'pairing' : 'qr';
    const status = await connectWaBot(
      safeMode,
      typeof botPhoneNumber === 'string' ? botPhoneNumber : undefined,
    );
    res.json({ wa: status });
  } catch (error) {
    res.status(500).json({
      error: {
        code: 'WA_CONNECT_ERROR',
        message: error instanceof Error ? error.message : 'Gagal menghubungkan bot WhatsApp.',
      },
    });
  }
});

platformRouter.post('/wa/disconnect', async (_req: AuthRequest, res) => {
  try {
    const status = await disconnectWaBot();
    res.json({ wa: status });
  } catch (error) {
    res.status(500).json({ error: { code: 'WA_DISCONNECT_ERROR', message: 'Gagal memutuskan sesi bot.' } });
  }
});

platformRouter.post('/wa/test', async (req: AuthRequest, res) => {
  try {
    const status = await getWaBotStatus();
    const target =
      typeof req.body?.phone === 'string' && req.body.phone.trim()
        ? req.body.phone.trim()
        : status.adminNotifyPhone;
    if (!target) {
      res.status(400).json({
        error: { code: 'MISSING_PHONE', message: 'Isi nomor WhatsApp Admin penerima notifikasi terlebih dahulu.' },
      });
      return;
    }
    const ok = await sendWaMessage(
      target,
      '✅ *Tes Koneksi Bot RuangRT*\nBot WhatsApp Super Admin berhasil terhubung dan siap mengirim notifikasi persetujuan RT.',
    );
    if (!ok) {
      res.status(400).json({
        error: { code: 'WA_NOT_CONNECTED', message: 'Bot WhatsApp belum terhubung. Scan QR atau masukkan kode pairing dahulu.' },
      });
      return;
    }
    res.json({ ok: true });
  } catch (error) {
    res.status(500).json({ error: { code: 'WA_TEST_ERROR', message: 'Gagal mengirim pesan tes.' } });
  }
});

platformRouter.get('/tenants', async (_req: AuthRequest, res) => {
  try {
    const tenantRows = await db
      .select({
        id: tenants.id,
        name: tenants.name,
        tenantCode: tenants.tenantCode,
        address: tenants.address,
        district: tenants.district,
        city: tenants.city,
        status: tenants.status,
        reviewNote: tenants.reviewNote,
        reviewedAt: tenants.reviewedAt,
        createdAt: tenants.createdAt,
      })
      .from(tenants)
      .orderBy(desc(tenants.createdAt));

    const [memberCounts, householdCounts, residentCounts, chairRows] = await Promise.all([
      db
        .select({
          tenantId: memberships.tenantId,
          count: sql<number>`count(*)::int`,
        })
        .from(memberships)
        .where(eq(memberships.status, 'active'))
        .groupBy(memberships.tenantId),
      db
        .select({
          tenantId: households.tenantId,
          count: sql<number>`count(*)::int`,
        })
        .from(households)
        .groupBy(households.tenantId),
      db
        .select({
          tenantId: residents.tenantId,
          count: sql<number>`count(*)::int`,
        })
        .from(residents)
        .groupBy(residents.tenantId),
      db
        .select({
          tenantId: memberships.tenantId,
          fullName: users.fullName,
          email: users.email,
          phone: users.phone,
        })
        .from(memberships)
        .innerJoin(users, eq(memberships.userId, users.id))
        .where(eq(memberships.role, 'rt_chair'))
        .orderBy(memberships.joinedAt),
    ]);

    const memberMap = new Map(memberCounts.map((r) => [r.tenantId, r.count]));
    const householdMap = new Map(householdCounts.map((r) => [r.tenantId, r.count]));
    const residentMap = new Map(residentCounts.map((r) => [r.tenantId, r.count]));
    const chairMap = new Map<string, { fullName: string; email: string; phone: string | null }>();
    for (const c of chairRows) {
      if (!chairMap.has(c.tenantId)) {
        chairMap.set(c.tenantId, { fullName: c.fullName, email: c.email, phone: c.phone });
      }
    }

    const list = tenantRows.map((t) => {
      const chair = chairMap.get(t.id);
      return {
        ...t,
        memberCount: memberMap.get(t.id) ?? 0,
        householdCount: householdMap.get(t.id) ?? 0,
        residentCount: residentMap.get(t.id) ?? 0,
        creatorName: chair?.fullName ?? null,
        creatorEmail: chair?.email ?? null,
        creatorPhone: chair?.phone ?? null,
      };
    });

    res.json({ tenants: list });
  } catch (error) {
    console.error('List tenants error:', error);
    res.status(500).json({ error: { code: 'PLATFORM_TENANTS_ERROR', message: 'Gagal memuat daftar RT.' } });
  }
});

platformRouter.post('/tenants/:id/review', async (req: AuthRequest, res) => {
  try {
    const { action, note } = req.body ?? {};
    const statusMap: Record<string, string> = {
      approve: 'active',
      activate: 'active',
      reject: 'rejected',
      suspend: 'suspended',
    };
    const nextStatus = statusMap[String(action)];
    if (!nextStatus) {
      res.status(400).json({ error: { code: 'INVALID_ACTION', message: 'Aksi tidak valid.' } });
      return;
    }

    const [updated] = await db
      .update(tenants)
      .set({
        status: nextStatus,
        reviewedAt: new Date(),
        reviewTokenHash: null,
        reviewTokenExpiresAt: null,
        reviewNote:
          typeof note === 'string' && note.trim()
            ? note.trim().slice(0, 300)
            : `Diproses Super Admin (${action})`,
      })
      .where(eq(tenants.id, req.params.id))
      .returning();

    if (!updated) {
      res.status(404).json({ error: { code: 'TENANT_NOT_FOUND', message: 'RT tidak ditemukan.' } });
      return;
    }

    res.json({ tenant: updated });
  } catch (error) {
    res.status(500).json({ error: { code: 'REVIEW_ERROR', message: 'Gagal memperbarui status RT.' } });
  }
});

platformRouter.delete('/tenants/:id', async (req: AuthRequest, res) => {
  try {
    const [target] = await db
      .select({ id: tenants.id, name: tenants.name, status: tenants.status })
      .from(tenants)
      .where(eq(tenants.id, req.params.id))
      .limit(1);

    if (!target) {
      res.status(404).json({ error: { code: 'TENANT_NOT_FOUND', message: 'RT tidak ditemukan.' } });
      return;
    }

    if (target.status === 'active') {
      res.status(400).json({
        error: {
          code: 'CANNOT_DELETE_ACTIVE',
          message: 'Tangguhkan atau tolak RT terlebih dahulu sebelum menghapus permanen.',
        },
      });
      return;
    }

    await db.delete(tenants).where(eq(tenants.id, target.id));
    res.json({ deletedId: target.id });
  } catch (error) {
    console.error('Delete tenant error:', error);
    res.status(500).json({ error: { code: 'DELETE_TENANT_ERROR', message: 'Gagal menghapus lingkungan RT.' } });
  }
});

platformRouter.get('/users', async (_req: AuthRequest, res) => {
  try {
    const list = await db
      .select({
        id: users.id,
        fullName: users.fullName,
        email: users.email,
        phone: users.phone,
        isActive: users.isActive,
        isPlatformAdmin: users.isPlatformAdmin,
        createdAt: users.createdAt,
        tenantCount: sql<number>`(select count(*)::int from ${memberships} where ${memberships.userId} = ${users.id} and ${memberships.status} = 'active')`,
      })
      .from(users)
      .orderBy(desc(users.createdAt))
      .limit(100);

    res.json({ users: list });
  } catch (error) {
    res.status(500).json({ error: { code: 'USERS_ERROR', message: 'Gagal memuat daftar pengguna.' } });
  }
});

platformRouter.patch('/users/:id', async (req: AuthRequest, res) => {
  try {
    const actor = req.dbUser!;
    const { isActive, isPlatformAdmin } = req.body ?? {};

    if (req.params.id === actor.id && (isActive === false || isPlatformAdmin === false)) {
      res.status(400).json({
        error: { code: 'CANNOT_SELF_REVOKE', message: 'Tidak dapat menonaktifkan atau mencabut hak Super Admin akun sendiri.' },
      });
      return;
    }

    const updates: Partial<typeof users.$inferInsert> = {};
    if (typeof isActive === 'boolean') updates.isActive = isActive;
    if (typeof isPlatformAdmin === 'boolean') updates.isPlatformAdmin = isPlatformAdmin;

    if (Object.keys(updates).length === 0) {
      res.status(400).json({ error: { code: 'NO_CHANGES', message: 'Tidak ada perubahan yang dikirim.' } });
      return;
    }

    const [updated] = await db
      .update(users)
      .set(updates)
      .where(and(eq(users.id, req.params.id)))
      .returning({
        id: users.id,
        fullName: users.fullName,
        email: users.email,
        phone: users.phone,
        isActive: users.isActive,
        isPlatformAdmin: users.isPlatformAdmin,
        createdAt: users.createdAt,
      });

    if (!updated) {
      res.status(404).json({ error: { code: 'USER_NOT_FOUND', message: 'Pengguna tidak ditemukan.' } });
      return;
    }

    res.json({ user: updated });
  } catch (error) {
    res.status(500).json({ error: { code: 'UPDATE_USER_ERROR', message: 'Gagal memperbarui pengguna.' } });
  }
});

platformRouter.get('/audit-logs', async (_req: AuthRequest, res) => {
  try {
    const logs = await db
      .select({
        id: auditLogs.id,
        tenantId: auditLogs.tenantId,
        tenantName: tenants.name,
        actorName: auditLogs.actorName,
        action: auditLogs.action,
        entityType: auditLogs.entityType,
        reason: auditLogs.reason,
        createdAt: auditLogs.createdAt,
      })
      .from(auditLogs)
      .leftJoin(tenants, eq(auditLogs.tenantId, tenants.id))
      .orderBy(desc(auditLogs.createdAt))
      .limit(50);

    res.json({ logs });
  } catch (error) {
    res.status(500).json({ error: { code: 'AUDIT_LOGS_ERROR', message: 'Gagal memuat log aktivitas.' } });
  }
});
