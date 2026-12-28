import express from 'express';
import { pool } from '../db/index.ts';
import { requireAuth, requireTenantRole, type AuthRequest } from '../middleware/auth.ts';
import { ensureCommunityTables } from './communityBootstrap.ts';

const VALID_CONDITIONS = new Set(['baik', 'perlu_perawatan', 'rusak']);

export const inventoryRouter = express.Router();
inventoryRouter.use(requireAuth, requireTenantRole(['rt_chair', 'treasurer', 'staff', 'resident']));

inventoryRouter.get('/', async (req: AuthRequest, res) => {
  try {
    await ensureCommunityTables();
    const tenantId = req.tenantContext!.tenantId;
    const role = req.tenantContext!.role;
    const userId = req.dbUser!.id;
    const canSeeAllLoans = role === 'rt_chair' || role === 'treasurer' || role === 'staff';

    const [assetsRes, loansRes] = await Promise.all([
      pool.query(
        `SELECT * FROM inventory_assets WHERE tenant_id = $1 ORDER BY name ASC`,
        [tenantId],
      ),
      canSeeAllLoans
        ? pool.query(
            `SELECT l.*, a.name AS asset_name, a.category AS asset_category
             FROM inventory_loans l
             JOIN inventory_assets a ON a.id = l.asset_id
             WHERE l.tenant_id = $1
             ORDER BY
               CASE l.status WHEN 'requested' THEN 0 WHEN 'borrowed' THEN 1 ELSE 2 END,
               l.created_at DESC
             LIMIT 200`,
            [tenantId],
          )
        : pool.query(
            `SELECT l.*, a.name AS asset_name, a.category AS asset_category
             FROM inventory_loans l
             JOIN inventory_assets a ON a.id = l.asset_id
             WHERE l.tenant_id = $1 AND l.borrower_user_id = $2
             ORDER BY
               CASE l.status WHEN 'requested' THEN 0 WHEN 'borrowed' THEN 1 ELSE 2 END,
               l.created_at DESC
             LIMIT 100`,
            [tenantId, userId],
          ),
    ]);

    res.json({
      assets: assetsRes.rows.map((a) => ({
        id: a.id,
        name: a.name,
        category: a.category,
        totalQty: a.total_qty,
        availableQty: a.available_qty,
        condition: a.condition,
        storageLocation: a.storage_location,
        notes: a.notes,
        createdAt: a.created_at,
      })),
      loans: loansRes.rows.map((l) => ({
        id: l.id,
        assetId: l.asset_id,
        assetName: l.asset_name,
        assetCategory: l.asset_category,
        borrowerUserId: l.borrower_user_id,
        borrowerName: l.borrower_name,
        houseCode: l.house_code,
        qty: l.qty,
        purpose: l.purpose,
        neededDate: l.needed_date,
        dueReturnDate: l.due_return_date,
        status: l.status,
        approvedByName: l.approved_by_name,
        returnedAt: l.returned_at,
        returnCondition: l.return_condition,
        notes: l.notes,
        createdAt: l.created_at,
      })),
    });
  } catch (err) {
    console.error('[inventory] list error:', err);
    res.status(500).json({ error: { code: 'INVENTORY_LIST_ERROR', message: 'Gagal memuat data inventaris RT.' } });
  }
});

inventoryRouter.post(
  '/assets',
  requireTenantRole(['rt_chair', 'treasurer', 'staff']),
  async (req: AuthRequest, res) => {
    try {
      await ensureCommunityTables();
      const tenantId = req.tenantContext!.tenantId;
      const body = req.body ?? {};

      const name = String(body.name ?? '').trim().slice(0, 160);
      if (name.length < 2) {
        res.status(400).json({ error: { code: 'INVALID_ASSET', message: 'Nama barang inventaris wajib diisi.' } });
        return;
      }
      const category = String(body.category ?? 'umum').trim().slice(0, 60) || 'umum';
      const totalQty = Math.max(1, Math.min(10000, Math.floor(Number(body.totalQty) || 1)));
      const condition = VALID_CONDITIONS.has(String(body.condition)) ? String(body.condition) : 'baik';
      const storageLocation = String(body.storageLocation ?? '').trim().slice(0, 160) || null;
      const notes = String(body.notes ?? '').trim().slice(0, 1000) || null;

      const inserted = await pool.query(
        `INSERT INTO inventory_assets (tenant_id, name, category, total_qty, available_qty, condition, storage_location, notes)
         VALUES ($1, $2, $3, $4, $4, $5, $6, $7)
         RETURNING *`,
        [tenantId, name, category, totalQty, condition, storageLocation, notes],
      );
      res.status(201).json({ asset: inserted.rows[0] });
    } catch (err) {
      console.error('[inventory] create asset error:', err);
      res.status(500).json({ error: { code: 'ASSET_CREATE_ERROR', message: 'Gagal menambahkan barang inventaris.' } });
    }
  },
);

inventoryRouter.delete(
  '/assets/:id',
  requireTenantRole(['rt_chair', 'treasurer', 'staff']),
  async (req: AuthRequest, res) => {
    try {
      await ensureCommunityTables();
      await pool.query(`DELETE FROM inventory_assets WHERE id = $1 AND tenant_id = $2`, [
        req.params.id,
        req.tenantContext!.tenantId,
      ]);
      res.json({ deleted: true });
    } catch (err) {
      console.error('[inventory] delete asset error:', err);
      res.status(500).json({ error: { code: 'ASSET_DELETE_ERROR', message: 'Gagal menghapus barang inventaris.' } });
    }
  },
);

// Request or direct-record loan
inventoryRouter.post('/loans', async (req: AuthRequest, res) => {
  try {
    await ensureCommunityTables();
    const tenantId = req.tenantContext!.tenantId;
    const user = req.dbUser!;
    const body = req.body ?? {};

    const assetId = String(body.assetId ?? '').trim();
    const qty = Math.max(1, Math.min(1000, Math.floor(Number(body.qty) || 1)));
    const purpose = String(body.purpose ?? '').trim().slice(0, 500);
    if (!assetId || purpose.length < 3) {
      res.status(400).json({ error: { code: 'INVALID_LOAN', message: 'Pilih barang dan isi keperluan peminjaman.' } });
      return;
    }

    const assetRes = await pool.query(
      `SELECT * FROM inventory_assets WHERE id = $1 AND tenant_id = $2 LIMIT 1`,
      [assetId, tenantId],
    );
    const asset = assetRes.rows[0];
    if (!asset) {
      res.status(404).json({ error: { code: 'ASSET_NOT_FOUND', message: 'Barang inventaris tidak ditemukan.' } });
      return;
    }
    if (asset.available_qty < qty) {
      res.status(409).json({
        error: {
          code: 'INSUFFICIENT_STOCK',
          message: `Stok tersedia ${asset.name} hanya ${asset.available_qty} unit.`,
        },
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

    const borrowerName = String(body.borrowerName || user.fullName).trim().slice(0, 160);
    const houseCode = String(body.houseCode ?? linked?.house_code ?? '').trim().slice(0, 32) || null;
    const neededDate = String(body.neededDate ?? '').trim().slice(0, 20) || null;
    const dueReturnDate = String(body.dueReturnDate ?? '').trim().slice(0, 20) || null;

    const inserted = await pool.query(
      `INSERT INTO inventory_loans (
         tenant_id, asset_id, household_id, borrower_user_id, borrower_name,
         house_code, qty, purpose, needed_date, due_return_date, status
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, 'requested')
       RETURNING *`,
      [
        tenantId,
        asset.id,
        linked?.household_id ?? null,
        user.id,
        borrowerName,
        houseCode,
        qty,
        purpose,
        neededDate,
        dueReturnDate,
      ],
    );

    void pool
      .query(
        `INSERT INTO in_app_notifications (tenant_id, user_id, category, title, body, action_path)
         SELECT m.tenant_id, m.user_id, 'inventory', $2, $3, '/inventaris'
         FROM memberships m
         WHERE m.tenant_id = $1 AND m.status = 'active' AND m.role IN ('rt_chair', 'treasurer', 'staff') AND m.user_id <> $4`,
        [
          tenantId,
          `Pengajuan Pinjam Aset: ${asset.name}`,
          `${borrowerName}${houseCode ? ` (${houseCode})` : ''} mengajukan pinjam ${qty} unit untuk ${purpose.slice(0, 80)}.`,
          user.id,
        ],
      )
      .catch(() => {});

    res.status(201).json({ loan: inserted.rows[0] });
  } catch (err) {
    console.error('[inventory] create loan error:', err);
    res.status(500).json({ error: { code: 'LOAN_CREATE_ERROR', message: 'Gagal mengajukan peminjaman aset.' } });
  }
});

// Approve / Return / Reject loan with transactional stock adjustment
inventoryRouter.patch(
  '/loans/:id',
  requireTenantRole(['rt_chair', 'treasurer', 'staff']),
  async (req: AuthRequest, res) => {
    const client = await pool.connect();
    try {
      await ensureCommunityTables();
      const tenantId = req.tenantContext!.tenantId;
      const user = req.dbUser!;
      const action = String(req.body?.action ?? '').trim();
      const returnCondition = VALID_CONDITIONS.has(String(req.body?.returnCondition))
        ? String(req.body?.returnCondition)
        : 'baik';
      const notes = String(req.body?.notes ?? '').trim().slice(0, 500) || null;

      if (!['approve', 'return', 'reject'].includes(action)) {
        res.status(400).json({ error: { code: 'INVALID_ACTION', message: 'Aksi harus approve, return, atau reject.' } });
        return;
      }

      await client.query('BEGIN');
      const loanRes = await client.query(
        `SELECT * FROM inventory_loans WHERE id = $1 AND tenant_id = $2 FOR UPDATE`,
        [req.params.id, tenantId],
      );
      const loan = loanRes.rows[0];
      if (!loan) {
        await client.query('ROLLBACK');
        res.status(404).json({ error: { code: 'LOAN_NOT_FOUND', message: 'Data peminjaman tidak ditemukan.' } });
        return;
      }

      if (action === 'approve') {
        if (loan.status !== 'requested') {
          await client.query('ROLLBACK');
          res.status(409).json({ error: { code: 'INVALID_TRANSITION', message: 'Peminjaman tidak dalam status menunggu.' } });
          return;
        }
        const assetRes = await client.query(
          `SELECT * FROM inventory_assets WHERE id = $1 AND tenant_id = $2 FOR UPDATE`,
          [loan.asset_id, tenantId],
        );
        const asset = assetRes.rows[0];
        if (!asset || asset.available_qty < loan.qty) {
          await client.query('ROLLBACK');
          res.status(409).json({
            error: { code: 'INSUFFICIENT_STOCK', message: 'Stok tersedia tidak mencukupi untuk disetujui.' },
          });
          return;
        }
        await client.query(
          `UPDATE inventory_assets SET available_qty = available_qty - $1, updated_at = NOW() WHERE id = $2`,
          [loan.qty, asset.id],
        );
        const updated = await client.query(
          `UPDATE inventory_loans
           SET status = 'borrowed', approved_by_name = $1, notes = COALESCE($2, notes), updated_at = NOW()
           WHERE id = $3
           RETURNING *`,
          [user.fullName, notes, loan.id],
        );
        await client.query('COMMIT');
        res.json({ loan: updated.rows[0] });
        return;
      }

      if (action === 'return') {
        if (loan.status !== 'borrowed') {
          await client.query('ROLLBACK');
          res.status(409).json({ error: { code: 'INVALID_TRANSITION', message: 'Barang tidak sedang dipinjam.' } });
          return;
        }
        await client.query(
          `UPDATE inventory_assets
           SET available_qty = LEAST(total_qty, available_qty + $1),
               condition = $2,
               updated_at = NOW()
           WHERE id = $3`,
          [loan.qty, returnCondition, loan.asset_id],
        );
        const updated = await client.query(
          `UPDATE inventory_loans
           SET status = 'returned', returned_at = NOW(), return_condition = $1, notes = COALESCE($2, notes), updated_at = NOW()
           WHERE id = $3
           RETURNING *`,
          [returnCondition, notes, loan.id],
        );
        await client.query('COMMIT');
        res.json({ loan: updated.rows[0] });
        return;
      }

      // Reject
      const updated = await client.query(
        `UPDATE inventory_loans
         SET status = 'rejected', approved_by_name = $1, notes = COALESCE($2, notes), updated_at = NOW()
         WHERE id = $3
         RETURNING *`,
        [user.fullName, notes, loan.id],
      );
      await client.query('COMMIT');
      res.json({ loan: updated.rows[0] });
    } catch (err) {
      await client.query('ROLLBACK').catch(() => {});
      console.error('[inventory] update loan error:', err);
      res.status(500).json({ error: { code: 'LOAN_UPDATE_ERROR', message: 'Gagal memperbarui status peminjaman.' } });
    } finally {
      client.release();
    }
  },
);
