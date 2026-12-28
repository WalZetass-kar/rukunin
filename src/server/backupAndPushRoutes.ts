import express from 'express';
import { pool } from '../db/index.ts';
import { requireAuth, requireTenantRole, type AuthRequest } from '../middleware/auth.ts';
import { ensureCommunityTables } from './communityBootstrap.ts';
import { resolveAndNormalizeImageInput } from './uploadRoutes.ts';
import { checkRateLimit, getClientIp } from './security.ts';

function csvCell(val: unknown): string {
  const s = String(val ?? '');
  const safe = /^[=+\-@]/.test(s) ? `'${s}` : s;
  return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

function rowsToCsv(rows: Array<Record<string, unknown>>): string {
  if (rows.length === 0) return 'kosong\n';
  const headers = Object.keys(rows[0]);
  const lines = [
    headers.map(csvCell).join(','),
    ...rows.map((r) => headers.map((h) => csvCell(r[h])).join(',')),
  ];
  return `${lines.join('\n')}\n`;
}

// ============================================================
// #8A RT Backup & Archive Export Router (/api/v1/backup)
// ============================================================
export const backupRouter = express.Router();
backupRouter.use(requireAuth, requireTenantRole(['rt_chair', 'treasurer']));

backupRouter.get('/summary', async (req: AuthRequest, res) => {
  try {
    await ensureCommunityTables();
    const tenantId = req.tenantContext!.tenantId;
    const counts = await pool.query(
      `SELECT
        (SELECT count(*)::int FROM households WHERE tenant_id = $1) AS households,
        (SELECT count(*)::int FROM residents WHERE tenant_id = $1) AS residents,
        (SELECT count(*)::int FROM invoices WHERE tenant_id = $1) AS invoices,
        (SELECT count(*)::int FROM payments WHERE tenant_id = $1) AS payments,
        (SELECT count(*)::int FROM ledger_entries WHERE tenant_id = $1) AS ledger_entries,
        (SELECT count(*)::int FROM letter_requests WHERE tenant_id = $1) AS letters,
        (SELECT count(*)::int FROM resident_reports WHERE tenant_id = $1) AS reports,
        (SELECT count(*)::int FROM guest_logs WHERE tenant_id = $1) AS guests,
        (SELECT count(*)::int FROM ronda_checkins WHERE tenant_id = $1) AS ronda_checkins,
        (SELECT count(*)::int FROM community_polls WHERE tenant_id = $1) AS polls,
        (SELECT count(*)::int FROM inventory_assets WHERE tenant_id = $1) AS inventory_assets`,
      [tenantId],
    );
    res.json({ counts: counts.rows[0] ?? {} });
  } catch (err) {
    console.error('[backup] summary error:', err);
    res.status(500).json({ error: { code: 'BACKUP_SUMMARY_ERROR', message: 'Gagal memuat ringkasan arsip RT.' } });
  }
});

backupRouter.get('/export', async (req: AuthRequest, res) => {
  try {
    const tenantId = req.tenantContext!.tenantId;
    const ip = getClientIp(req);
    if (!checkRateLimit(`backup:${tenantId}:${ip}`, 10, 10 * 60_000)) {
      res.status(429).json({
        error: { code: 'RATE_LIMITED', message: 'Batas unduhan backup tercapai. Coba lagi beberapa menit lagi.' },
      });
      return;
    }

    await ensureCommunityTables();
    const dataset = typeof req.query.dataset === 'string' ? req.query.dataset.trim() : 'all';
    const dateStamp = new Date().toISOString().slice(0, 10);

    const tenantRes = await pool.query(
      `SELECT id, name, tenant_code, address, district, city, created_at FROM tenants WHERE id = $1 LIMIT 1`,
      [tenantId],
    );
    const tenant = tenantRes.rows[0];
    const safeCode = String(tenant?.tenant_code || 'RT').replace(/[^a-zA-Z0-9_-]/g, '');

    if (dataset !== 'all') {
      const queries: Record<string, string> = {
        households: `SELECT house_code, block, address_detail, status, latitude, longitude, created_at FROM households WHERE tenant_id = $1 ORDER BY house_code`,
        residents: `SELECT full_name, nik, phone, relationship, is_primary_payer, status, created_at FROM residents WHERE tenant_id = $1 ORDER BY full_name`,
        letters: `SELECT letter_number, letter_type, applicant_name, house_code, purpose, status, approved_by_name, approved_at, created_at FROM letter_requests WHERE tenant_id = $1 ORDER BY created_at DESC`,
        reports: `SELECT category, title, reporter_name, house_code, status, response_note, handled_by_name, created_at FROM resident_reports WHERE tenant_id = $1 ORDER BY created_at DESC`,
        guests: `SELECT guest_name, house_code, visit_type, guest_count, vehicle_plate, purpose, status, check_in_at, checked_out_at FROM guest_logs WHERE tenant_id = $1 ORDER BY check_in_at DESC`,
        ronda: `SELECT full_name, house_code, check_in_date, note, latitude, longitude, created_at FROM ronda_checkins WHERE tenant_id = $1 ORDER BY check_in_date DESC`,
        inventory: `SELECT name, category, total_qty, available_qty, condition, storage_location, notes FROM inventory_assets WHERE tenant_id = $1 ORDER BY name`,
      };
      const sqlQuery = queries[dataset];
      if (!sqlQuery) {
        res.status(400).json({ error: { code: 'INVALID_DATASET', message: 'Jenis dataset CSV tidak dikenali.' } });
        return;
      }
      const qRes = await pool.query(sqlQuery, [tenantId]);
      const csv = rowsToCsv(qRes.rows);
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="RuangRT-${safeCode}-${dataset}-${dateStamp}.csv"`);
      res.send(csv);
      return;
    }

    const [
      householdsRes,
      residentsRes,
      cashAccountsRes,
      invoicesRes,
      paymentsRes,
      expensesRes,
      ledgerRes,
      announcementsRes,
      lettersRes,
      reportsRes,
      guestsRes,
      rondaRes,
      pollsRes,
      pollVotesRes,
      assetsRes,
      loansRes,
    ] = await Promise.all([
      pool.query(`SELECT * FROM households WHERE tenant_id = $1 ORDER BY house_code`, [tenantId]),
      pool.query(`SELECT * FROM residents WHERE tenant_id = $1 ORDER BY full_name`, [tenantId]),
      pool.query(`SELECT * FROM cash_accounts WHERE tenant_id = $1 ORDER BY name`, [tenantId]),
      pool.query(`SELECT * FROM invoices WHERE tenant_id = $1 ORDER BY created_at DESC`, [tenantId]),
      pool.query(`SELECT * FROM payments WHERE tenant_id = $1 ORDER BY paid_at DESC`, [tenantId]),
      pool.query(`SELECT * FROM expenses WHERE tenant_id = $1 ORDER BY created_at DESC`, [tenantId]),
      pool.query(`SELECT * FROM ledger_entries WHERE tenant_id = $1 ORDER BY entry_date DESC`, [tenantId]),
      pool.query(`SELECT * FROM announcements WHERE tenant_id = $1 ORDER BY published_at DESC`, [tenantId]),
      pool.query(`SELECT * FROM letter_requests WHERE tenant_id = $1 ORDER BY created_at DESC`, [tenantId]),
      pool.query(`SELECT * FROM resident_reports WHERE tenant_id = $1 ORDER BY created_at DESC`, [tenantId]),
      pool.query(`SELECT * FROM guest_logs WHERE tenant_id = $1 ORDER BY check_in_at DESC`, [tenantId]),
      pool.query(`SELECT * FROM ronda_checkins WHERE tenant_id = $1 ORDER BY check_in_date DESC`, [tenantId]),
      pool.query(`SELECT * FROM community_polls WHERE tenant_id = $1 ORDER BY created_at DESC`, [tenantId]),
      pool.query(`SELECT * FROM community_poll_votes WHERE tenant_id = $1 ORDER BY created_at DESC`, [tenantId]),
      pool.query(`SELECT * FROM inventory_assets WHERE tenant_id = $1 ORDER BY name`, [tenantId]),
      pool.query(`SELECT * FROM inventory_loans WHERE tenant_id = $1 ORDER BY created_at DESC`, [tenantId]),
    ]);

    const archive = {
      schemaVersion: 'ruangrt-archive-v1',
      exportedAt: new Date().toISOString(),
      exportedBy: req.dbUser?.fullName ?? 'Pengurus RT',
      tenant,
      data: {
        households: householdsRes.rows,
        residents: residentsRes.rows,
        cashAccounts: cashAccountsRes.rows,
        invoices: invoicesRes.rows,
        payments: paymentsRes.rows,
        expenses: expensesRes.rows,
        ledgerEntries: ledgerRes.rows,
        announcements: announcementsRes.rows,
        letterRequests: lettersRes.rows,
        residentReports: reportsRes.rows,
        guestLogs: guestsRes.rows,
        rondaCheckins: rondaRes.rows,
        communityPolls: pollsRes.rows,
        communityPollVotes: pollVotesRes.rows,
        inventoryAssets: assetsRes.rows,
        inventoryLoans: loansRes.rows,
      },
    };

    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="Arsip-RuangRT-${safeCode}-${dateStamp}.json"`);
    res.send(JSON.stringify(archive, null, 2));
  } catch (err) {
    console.error('[backup] export error:', err);
    res.status(500).json({ error: { code: 'BACKUP_EXPORT_ERROR', message: 'Gagal mengekspor arsip database RT.' } });
  }
});

// ============================================================
// #8B Notifications & Android/Web FCM Device Token Router (/api/v1/notifications)
// ============================================================
export const notificationRouter = express.Router();
notificationRouter.use(requireAuth, requireTenantRole(['rt_chair', 'treasurer', 'staff', 'resident']));

notificationRouter.get('/', async (req: AuthRequest, res) => {
  try {
    await ensureCommunityTables();
    const tenantId = req.tenantContext!.tenantId;
    const userId = req.dbUser!.id;

    const [itemsRes, unreadRes, devicesRes] = await Promise.all([
      pool.query(
        `SELECT id, category, title, body, action_path, is_read, created_at
         FROM in_app_notifications
         WHERE tenant_id = $1 AND (user_id = $2 OR user_id IS NULL)
         ORDER BY created_at DESC
         LIMIT 30`,
        [tenantId, userId],
      ),
      pool.query<{ cnt: number }>(
        `SELECT count(*)::int AS cnt
         FROM in_app_notifications
         WHERE tenant_id = $1 AND (user_id = $2 OR user_id IS NULL) AND is_read = FALSE`,
        [tenantId, userId],
      ),
      pool.query<{ cnt: number }>(
        `SELECT count(*)::int AS cnt
         FROM device_push_tokens
         WHERE user_id = $1`,
        [userId],
      ),
    ]);

    res.json({
      notifications: itemsRes.rows.map((n) => ({
        id: n.id,
        category: n.category,
        title: n.title,
        body: n.body,
        actionPath: n.action_path,
        isRead: Boolean(n.is_read),
        createdAt: n.created_at,
      })),
      unreadCount: unreadRes.rows[0]?.cnt ?? 0,
      registeredDevices: devicesRes.rows[0]?.cnt ?? 0,
    });
  } catch (err) {
    console.error('[notifications] list error:', err);
    res.status(500).json({ error: { code: 'NOTIFICATIONS_LIST_ERROR', message: 'Gagal memuat notifikasi.' } });
  }
});

notificationRouter.patch('/read-all', async (req: AuthRequest, res) => {
  try {
    await ensureCommunityTables();
    await pool.query(
      `UPDATE in_app_notifications
       SET is_read = TRUE
       WHERE tenant_id = $1 AND (user_id = $2 OR user_id IS NULL) AND is_read = FALSE`,
      [req.tenantContext!.tenantId, req.dbUser!.id],
    );
    res.json({ ok: true });
  } catch (err) {
    console.error('[notifications] read-all error:', err);
    res.status(500).json({ error: { code: 'NOTIFICATIONS_READ_ERROR', message: 'Gagal menandai notifikasi.' } });
  }
});

notificationRouter.post('/device-token', async (req: AuthRequest, res) => {
  try {
    await ensureCommunityTables();
    const token = String(req.body?.token ?? '').trim();
    const platform = ['android', 'ios', 'web'].includes(String(req.body?.platform))
      ? String(req.body?.platform)
      : 'android';
    const deviceLabel = String(req.body?.deviceLabel ?? '').trim().slice(0, 120) || null;

    if (token.length < 16 || token.length > 4096) {
      res.status(400).json({ error: { code: 'INVALID_PUSH_TOKEN', message: 'Token push perangkat tidak valid.' } });
      return;
    }

    await pool.query(
      `INSERT INTO device_push_tokens (user_id, tenant_id, platform, token, device_label)
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (token) DO UPDATE
       SET user_id = EXCLUDED.user_id,
           tenant_id = EXCLUDED.tenant_id,
           platform = EXCLUDED.platform,
           device_label = COALESCE(EXCLUDED.device_label, device_push_tokens.device_label),
           updated_at = NOW()`,
      [req.dbUser!.id, req.tenantContext!.tenantId, platform, token, deviceLabel],
    );

    res.status(201).json({ registered: true, platform });
  } catch (err) {
    console.error('[notifications] register token error:', err);
    res.status(500).json({ error: { code: 'TOKEN_REGISTER_ERROR', message: 'Gagal mendaftarkan token notifikasi.' } });
  }
});

notificationRouter.delete('/device-token', async (req: AuthRequest, res) => {
  try {
    await ensureCommunityTables();
    const token = String(req.body?.token ?? '').trim();
    if (token) {
      await pool.query(`DELETE FROM device_push_tokens WHERE user_id = $1 AND token = $2`, [
        req.dbUser!.id,
        token,
      ]);
    }
    res.json({ removed: true });
  } catch (err) {
    console.error('[notifications] delete token error:', err);
    res.status(500).json({ error: { code: 'TOKEN_DELETE_ERROR', message: 'Gagal menghapus token notifikasi.' } });
  }
});

// ============================================================
// User Signature Endpoints for ALL roles (/api/v1/profile/signature)
// ============================================================
export const profileSignatureRouter = express.Router();
profileSignatureRouter.use(requireAuth);

profileSignatureRouter.get('/signature', async (req: AuthRequest, res) => {
  try {
    await ensureCommunityTables();
    const q = await pool.query<{ signature_url: string | null }>(
      `SELECT signature_url FROM users WHERE id = $1 LIMIT 1`,
      [req.dbUser!.id],
    );
    res.json({ signatureUrl: q.rows[0]?.signature_url ?? null });
  } catch (err) {
    console.error('[signature] get error:', err);
    res.status(500).json({ error: { code: 'SIGNATURE_GET_ERROR', message: 'Gagal memuat tanda tangan.' } });
  }
});

profileSignatureRouter.put('/signature', async (req: AuthRequest, res) => {
  try {
    await ensureCommunityTables();
    const raw = req.body?.signatureUrl ?? req.body?.dataUrl;
    const normalizedUrl = resolveAndNormalizeImageInput(raw, 'signatures', 1_800_000);
    if (!normalizedUrl) {
      res.status(400).json({
        error: { code: 'INVALID_SIGNATURE', message: 'Gambar tanda tangan tidak valid (gunakan PNG/JPG).' },
      });
      return;
    }

    await pool.query(`UPDATE users SET signature_url = $1 WHERE id = $2`, [
      normalizedUrl,
      req.dbUser!.id,
    ]);
    res.json({ signatureUrl: normalizedUrl });
  } catch (err) {
    console.error('[signature] save error:', err);
    res.status(500).json({ error: { code: 'SIGNATURE_SAVE_ERROR', message: 'Gagal menyimpan tanda tangan.' } });
  }
});

profileSignatureRouter.delete('/signature', async (req: AuthRequest, res) => {
  try {
    await ensureCommunityTables();
    await pool.query(`UPDATE users SET signature_url = NULL WHERE id = $1`, [req.dbUser!.id]);
    res.json({ signatureUrl: null });
  } catch (err) {
    console.error('[signature] delete error:', err);
    res.status(500).json({ error: { code: 'SIGNATURE_DELETE_ERROR', message: 'Gagal menghapus tanda tangan.' } });
  }
});
