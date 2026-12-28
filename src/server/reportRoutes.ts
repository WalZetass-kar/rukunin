import express from 'express';
import { pool } from '../db/index.ts';
import { requireAuth, requireTenantRole, type AuthRequest } from '../middleware/auth.ts';
import { ensureCommunityTables } from './communityBootstrap.ts';
import { resolveAndNormalizeImageInput } from './uploadRoutes.ts';

const VALID_CATEGORIES = new Set(['infrastruktur', 'kebersihan', 'keamanan', 'fasilitas_umum', 'lainnya']);
const VALID_STATUSES = new Set(['submitted', 'in_progress', 'resolved', 'rejected']);

function isManagerRole(role: string | undefined): boolean {
  return role === 'rt_chair' || role === 'staff';
}

export const residentReportRouter = express.Router();
residentReportRouter.use(requireAuth, requireTenantRole(['rt_chair', 'treasurer', 'staff', 'resident']));

residentReportRouter.get('/', async (req: AuthRequest, res) => {
  try {
    await ensureCommunityTables();
    const tenantId = req.tenantContext!.tenantId;

    const result = await pool.query(
      `SELECT *
       FROM resident_reports
       WHERE tenant_id = $1
       ORDER BY
         CASE status WHEN 'submitted' THEN 0 WHEN 'in_progress' THEN 1 ELSE 2 END,
         created_at DESC
       LIMIT 200`,
      [tenantId],
    );

    res.json({
      reports: result.rows.map((r) => ({
        id: r.id,
        tenantId: r.tenant_id,
        householdId: r.household_id,
        reporterUserId: r.reporter_user_id,
        reporterName: r.reporter_name,
        houseCode: r.house_code,
        category: r.category,
        title: r.title,
        description: r.description,
        photoUrl: r.photo_url,
        locationNote: r.location_note,
        latitude: r.latitude,
        longitude: r.longitude,
        status: r.status,
        responseNote: r.response_note,
        resolutionPhotoUrl: r.resolution_photo_url,
        handledByName: r.handled_by_name,
        resolvedAt: r.resolved_at,
        createdAt: r.created_at,
        updatedAt: r.updated_at,
      })),
    });
  } catch (err) {
    console.error('[resident-reports] list error:', err);
    res.status(500).json({ error: { code: 'REPORTS_LIST_ERROR', message: 'Gagal memuat laporan warga.' } });
  }
});

residentReportRouter.post('/', async (req: AuthRequest, res) => {
  try {
    await ensureCommunityTables();
    const tenantId = req.tenantContext!.tenantId;
    const user = req.dbUser!;
    const body = req.body ?? {};

    const category = VALID_CATEGORIES.has(String(body.category)) ? String(body.category) : 'infrastruktur';
    const title = String(body.title ?? '').trim().slice(0, 180);
    const description = String(body.description ?? '').trim().slice(0, 2000);
    if (title.length < 3 || description.length < 5) {
      res.status(400).json({
        error: { code: 'INVALID_REPORT', message: 'Judul dan deskripsi laporan wajib diisi dengan jelas.' },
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

    const photoUrl = body.photoUrl ? resolveAndNormalizeImageInput(body.photoUrl, 'reports') : null;
    const locationNote = String(body.locationNote ?? '').trim().slice(0, 200) || null;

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

    const inserted = await pool.query(
      `INSERT INTO resident_reports (
         tenant_id, household_id, reporter_user_id, reporter_name, house_code,
         category, title, description, photo_url, location_note, latitude, longitude
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
       RETURNING *`,
      [
        tenantId,
        linked?.household_id ?? null,
        user.id,
        user.fullName,
        linked?.house_code ?? null,
        category,
        title,
        description,
        photoUrl,
        locationNote,
        latitude,
        longitude,
      ],
    );

    void pool
      .query(
        `INSERT INTO in_app_notifications (tenant_id, user_id, category, title, body, action_path)
         SELECT m.tenant_id, m.user_id, 'report', $2, $3, '/pengaduan'
         FROM memberships m
         WHERE m.tenant_id = $1 AND m.status = 'active' AND m.role IN ('rt_chair', 'treasurer', 'staff') AND m.user_id <> $4`,
        [
          tenantId,
          `Laporan Warga Baru: ${title.slice(0, 80)}`,
          `${user.fullName}${linked?.house_code ? ` (${linked.house_code})` : ''}: ${description.slice(0, 100)}`,
          user.id,
        ],
      )
      .catch(() => {});

    res.status(201).json({ report: inserted.rows[0] });
  } catch (err) {
    console.error('[resident-reports] create error:', err);
    res.status(500).json({ error: { code: 'REPORT_CREATE_ERROR', message: 'Gagal mengirim laporan warga.' } });
  }
});

residentReportRouter.patch(
  '/:id/status',
  requireTenantRole(['rt_chair', 'staff']),
  async (req: AuthRequest, res) => {
    try {
      await ensureCommunityTables();
      const tenantId = req.tenantContext!.tenantId;
      const user = req.dbUser!;
      const body = req.body ?? {};

      const status = String(body.status ?? '').trim();
      if (!VALID_STATUSES.has(status)) {
        res.status(400).json({ error: { code: 'INVALID_STATUS', message: 'Status laporan tidak valid.' } });
        return;
      }

      const existing = await pool.query(
        `SELECT * FROM resident_reports WHERE id = $1 AND tenant_id = $2 LIMIT 1`,
        [req.params.id, tenantId],
      );
      const row = existing.rows[0];
      if (!row) {
        res.status(404).json({ error: { code: 'REPORT_NOT_FOUND', message: 'Laporan tidak ditemukan.' } });
        return;
      }

      const responseNote =
        body.responseNote !== undefined ? String(body.responseNote).trim().slice(0, 1000) || null : row.response_note;
      const resolutionPhotoUrl = body.resolutionPhotoUrl
        ? resolveAndNormalizeImageInput(body.resolutionPhotoUrl, 'reports')
        : row.resolution_photo_url;

      const updated = await pool.query(
        `UPDATE resident_reports
         SET status = $1,
             response_note = $2,
             resolution_photo_url = $3,
             handled_by_user_id = $4,
             handled_by_name = $5,
             resolved_at = CASE WHEN $1 = 'resolved' THEN NOW() ELSE resolved_at END,
             updated_at = NOW()
         WHERE id = $6 AND tenant_id = $7
         RETURNING *`,
        [status, responseNote, resolutionPhotoUrl, user.id, user.fullName, row.id, tenantId],
      );

      const statusText =
        status === 'in_progress'
          ? 'Sedang Diproses'
          : status === 'resolved'
            ? 'Selesai Ditangani'
            : status === 'rejected'
              ? 'Ditolak'
              : 'Diterima';

      void pool
        .query(
          `INSERT INTO in_app_notifications (tenant_id, user_id, category, title, body, action_path)
           VALUES ($1, $2, 'report', $3, $4, '/pengaduan')`,
          [
            tenantId,
            row.reporter_user_id,
            `Status Laporan: ${statusText}`,
            `"${row.title}" diperbarui oleh ${user.fullName}.${responseNote ? ` Catatan: ${responseNote.slice(0, 90)}` : ''}`,
          ],
        )
        .catch(() => {});

      res.json({ report: updated.rows[0] });
    } catch (err) {
      console.error('[resident-reports] status update error:', err);
      res.status(500).json({ error: { code: 'REPORT_UPDATE_ERROR', message: 'Gagal memperbarui status laporan.' } });
    }
  },
);

residentReportRouter.delete('/:id', async (req: AuthRequest, res) => {
  try {
    await ensureCommunityTables();
    const tenantId = req.tenantContext!.tenantId;
    const user = req.dbUser!;
    const manager = isManagerRole(req.tenantContext!.role);

    const existing = await pool.query(
      `SELECT id, reporter_user_id, status FROM resident_reports WHERE id = $1 AND tenant_id = $2 LIMIT 1`,
      [req.params.id, tenantId],
    );
    const row = existing.rows[0];
    if (!row) {
      res.status(404).json({ error: { code: 'REPORT_NOT_FOUND', message: 'Laporan tidak ditemukan.' } });
      return;
    }
    if (!manager && (row.reporter_user_id !== user.id || row.status !== 'submitted')) {
      res.status(403).json({
        error: { code: 'FORBIDDEN', message: 'Anda hanya dapat menghapus laporan baru milik sendiri.' },
      });
      return;
    }

    await pool.query(`DELETE FROM resident_reports WHERE id = $1 AND tenant_id = $2`, [row.id, tenantId]);
    res.json({ deleted: true });
  } catch (err) {
    console.error('[resident-reports] delete error:', err);
    res.status(500).json({ error: { code: 'REPORT_DELETE_ERROR', message: 'Gagal menghapus laporan.' } });
  }
});
