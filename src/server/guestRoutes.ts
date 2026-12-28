import express from 'express';
import { pool } from '../db/index.ts';
import { requireAuth, requireTenantRole, type AuthRequest } from '../middleware/auth.ts';
import { ensureCommunityTables } from './communityBootstrap.ts';
import { resolveAndNormalizeImageInput } from './uploadRoutes.ts';

const VALID_VISIT_TYPES = new Set(['menginap', 'tukang', 'penyewa', 'kunjungan_keluarga', 'lainnya']);

function isGuestSecurityManagerRole(role: string | undefined): boolean {
  return role === 'rt_chair' || role === 'staff';
}

export const guestRouter = express.Router();
guestRouter.use(requireAuth, requireTenantRole(['rt_chair', 'treasurer', 'staff', 'resident']));

guestRouter.get('/', async (req: AuthRequest, res) => {
  try {
    await ensureCommunityTables();
    const tenantId = req.tenantContext!.tenantId;
    const userId = req.dbUser!.id;
    const manager = isGuestSecurityManagerRole(req.tenantContext!.role);

    const result = manager
      ? await pool.query(
          `SELECT * FROM guest_logs
           WHERE tenant_id = $1
           ORDER BY CASE status WHEN 'active' THEN 0 ELSE 1 END, check_in_at DESC
           LIMIT 200`,
          [tenantId],
        )
      : await pool.query(
          `SELECT * FROM guest_logs
           WHERE tenant_id = $1 AND reported_by_user_id = $2
           ORDER BY CASE status WHEN 'active' THEN 0 ELSE 1 END, check_in_at DESC
           LIMIT 100`,
          [tenantId, userId],
        );

    res.json({
      guests: result.rows.map((r) => ({
        id: r.id,
        tenantId: r.tenant_id,
        householdId: r.household_id,
        reportedByUserId: r.reported_by_user_id,
        reportedByName: r.reported_by_name,
        houseCode: r.house_code,
        guestName: r.guest_name,
        guestIdNumber: r.guest_id_number,
        guestPhone: r.guest_phone,
        guestCount: r.guest_count,
        visitType: r.visit_type,
        purpose: r.purpose,
        idPhotoUrl: r.id_photo_url,
        vehiclePlate: r.vehicle_plate,
        checkInAt: r.check_in_at,
        expectedCheckOutAt: r.expected_check_out_at,
        checkedOutAt: r.checked_out_at,
        status: r.status,
        createdAt: r.created_at,
      })),
    });
  } catch (err) {
    console.error('[guests] list error:', err);
    res.status(500).json({ error: { code: 'GUESTS_LIST_ERROR', message: 'Gagal memuat buku tamu.' } });
  }
});

guestRouter.post('/', async (req: AuthRequest, res) => {
  try {
    await ensureCommunityTables();
    const tenantId = req.tenantContext!.tenantId;
    const user = req.dbUser!;
    const body = req.body ?? {};

    const guestName = String(body.guestName ?? '').trim().slice(0, 160);
    const purpose = String(body.purpose ?? '').trim().slice(0, 1000);
    if (guestName.length < 2 || purpose.length < 3) {
      res.status(400).json({
        error: { code: 'INVALID_GUEST', message: 'Nama tamu dan keperluan kunjungan wajib diisi.' },
      });
      return;
    }

    const resLookup = await pool.query<{ household_id: string; house_code: string | null }>(
      `SELECT r.household_id, h.house_code
       FROM residents r
       LEFT JOIN households h ON h.id = r.household_id
       WHERE r.tenant_id = $1 AND r.user_id = $2
       LIMIT 1`,
      [tenantId, user.id],
    );
    const linked = resLookup.rows[0];

    const houseCode = String(body.houseCode ?? linked?.house_code ?? '').trim().slice(0, 32);
    if (!houseCode) {
      res.status(400).json({
        error: { code: 'HOUSE_CODE_REQUIRED', message: 'Blok / nomor rumah tujuan tamu wajib diisi.' },
      });
      return;
    }

    const visitType = VALID_VISIT_TYPES.has(String(body.visitType)) ? String(body.visitType) : 'menginap';
    const guestCount = Math.max(1, Math.min(50, Math.floor(Number(body.guestCount) || 1)));
    const guestIdNumber = String(body.guestIdNumber ?? '').trim().slice(0, 40) || null;
    const guestPhone = String(body.guestPhone ?? '').trim().slice(0, 30) || null;
    const vehiclePlate = String(body.vehiclePlate ?? '').trim().toUpperCase().slice(0, 32) || null;
    const idPhotoUrl = body.idPhotoUrl ? resolveAndNormalizeImageInput(body.idPhotoUrl, 'guests') : null;

    let expectedCheckOutAt: Date | null = null;
    if (body.expectedCheckOutAt) {
      const parsed = new Date(String(body.expectedCheckOutAt));
      if (!Number.isNaN(parsed.getTime())) {
        expectedCheckOutAt = parsed;
      }
    }

    const inserted = await pool.query(
      `INSERT INTO guest_logs (
         tenant_id, household_id, reported_by_user_id, reported_by_name,
         house_code, guest_name, guest_id_number, guest_phone, guest_count,
         visit_type, purpose, id_photo_url, vehicle_plate, expected_check_out_at
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
       RETURNING *`,
      [
        tenantId,
        linked?.household_id ?? null,
        user.id,
        user.fullName,
        houseCode,
        guestName,
        guestIdNumber,
        guestPhone,
        guestCount,
        visitType,
        purpose,
        idPhotoUrl,
        vehiclePlate,
        expectedCheckOutAt,
      ],
    );

    void pool
      .query(
        `INSERT INTO in_app_notifications (tenant_id, user_id, category, title, body, action_path)
         SELECT m.tenant_id, m.user_id, 'guest', $2, $3, '/buku-tamu'
         FROM memberships m
         WHERE m.tenant_id = $1 AND m.status = 'active' AND m.role IN ('rt_chair', 'staff') AND m.user_id <> $4`,
        [
          tenantId,
          `Lapor Tamu 1x24 Jam · Rumah ${houseCode}`,
          `${guestName} (${guestCount} orang · ${visitType}) dilaporkan oleh ${user.fullName}.`,
          user.id,
        ],
      )
      .catch(() => {});

    res.status(201).json({ guest: inserted.rows[0] });
  } catch (err) {
    console.error('[guests] create error:', err);
    res.status(500).json({ error: { code: 'GUEST_CREATE_ERROR', message: 'Gagal mencatat laporan tamu.' } });
  }
});

guestRouter.patch('/:id/checkout', async (req: AuthRequest, res) => {
  try {
    await ensureCommunityTables();
    const tenantId = req.tenantContext!.tenantId;
    const user = req.dbUser!;
    const manager = isGuestSecurityManagerRole(req.tenantContext!.role);

    const existing = await pool.query(
      `SELECT id, reported_by_user_id FROM guest_logs WHERE id = $1 AND tenant_id = $2 LIMIT 1`,
      [req.params.id, tenantId],
    );
    const row = existing.rows[0];
    if (!row) {
      res.status(404).json({ error: { code: 'GUEST_NOT_FOUND', message: 'Data tamu tidak ditemukan.' } });
      return;
    }
    if (!manager && row.reported_by_user_id !== user.id) {
      res.status(403).json({ error: { code: 'FORBIDDEN', message: 'Anda tidak memiliki izin mengubah status tamu ini.' } });
      return;
    }

    const updated = await pool.query(
      `UPDATE guest_logs
       SET status = 'checked_out', checked_out_at = NOW()
       WHERE id = $1 AND tenant_id = $2
       RETURNING *`,
      [row.id, tenantId],
    );
    res.json({ guest: updated.rows[0] });
  } catch (err) {
    console.error('[guests] checkout error:', err);
    res.status(500).json({ error: { code: 'GUEST_CHECKOUT_ERROR', message: 'Gagal memperbarui status kepulangan tamu.' } });
  }
});

guestRouter.delete('/:id', async (req: AuthRequest, res) => {
  try {
    await ensureCommunityTables();
    const tenantId = req.tenantContext!.tenantId;
    const user = req.dbUser!;
    const manager = isGuestSecurityManagerRole(req.tenantContext!.role);

    const existing = await pool.query(
      `SELECT id, reported_by_user_id FROM guest_logs WHERE id = $1 AND tenant_id = $2 LIMIT 1`,
      [req.params.id, tenantId],
    );
    const row = existing.rows[0];
    if (!row) {
      res.status(404).json({ error: { code: 'GUEST_NOT_FOUND', message: 'Data tamu tidak ditemukan.' } });
      return;
    }
    if (!manager && row.reported_by_user_id !== user.id) {
      res.status(403).json({ error: { code: 'FORBIDDEN', message: 'Anda hanya dapat menghapus laporan tamu milik sendiri.' } });
      return;
    }

    await pool.query(`DELETE FROM guest_logs WHERE id = $1 AND tenant_id = $2`, [row.id, tenantId]);
    res.json({ deleted: true });
  } catch (err) {
    console.error('[guests] delete error:', err);
    res.status(500).json({ error: { code: 'GUEST_DELETE_ERROR', message: 'Gagal menghapus data tamu.' } });
  }
});
