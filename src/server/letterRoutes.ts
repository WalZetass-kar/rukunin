import crypto from 'crypto';
import express from 'express';
import { pool } from '../db/index.ts';
import { requireAuth, requireTenantRole, type AuthRequest } from '../middleware/auth.ts';
import { ensureCommunityTables } from './communityBootstrap.ts';
import { checkRateLimit, getClientIp } from './security.ts';

export const LETTER_TYPE_META: Record<string, { label: string; shortCode: string; formalTitle: string }> = {
  domisili: {
    label: 'Surat Keterangan Domisili',
    shortCode: 'DOM',
    formalTitle: 'SURAT KETERANGAN DOMISILI',
  },
  ktp_kk: {
    label: 'Surat Pengantar KTP / KK',
    shortCode: 'KTP',
    formalTitle: 'SURAT PENGANTAR PEMBUATAN KTP / KK',
  },
  sktm: {
    label: 'Surat Keterangan Tidak Mampu (SKTM)',
    shortCode: 'SKTM',
    formalTitle: 'SURAT KETERANGAN TIDAK MAMPU',
  },
  usaha: {
    label: 'Surat Keterangan Usaha (SKU)',
    shortCode: 'SKU',
    formalTitle: 'SURAT KETERANGAN USAHA',
  },
  nikah: {
    label: 'Surat Pengantar Nikah',
    shortCode: 'NKH',
    formalTitle: 'SURAT PENGANTAR NIKAH',
  },
  kematian: {
    label: 'Surat Keterangan Kematian',
    shortCode: 'KMT',
    formalTitle: 'SURAT KETERANGAN KEMATIAN',
  },
  lainnya: {
    label: 'Surat Pengantar Umum',
    shortCode: 'UMM',
    formalTitle: 'SURAT PENGANTAR RT/RW',
  },
};

const ROMAN_MONTHS = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'];

export function buildOfficialLetterNumber(seq: number, letterType: string, date = new Date()): string {
  const padded = String(Math.max(1, seq)).padStart(3, '0');
  const code = LETTER_TYPE_META[letterType]?.shortCode ?? 'UMM';
  const monthRoman = ROMAN_MONTHS[date.getMonth()] ?? 'I';
  const year = date.getFullYear();
  return `${padded}/SRT-RT/${code}/${monthRoman}/${year}`;
}

export function generateVerifyCode(): string {
  return `RRT-${crypto.randomBytes(6).toString('hex').toUpperCase()}`;
}

function isRtChairRole(role: string | undefined): boolean {
  return role === 'rt_chair';
}

export const letterRouter = express.Router();
letterRouter.use(requireAuth, requireTenantRole(['rt_chair', 'treasurer', 'staff', 'resident']));

// List letters for current RT (PRIVACY: ONLY Ketua RT sees all RT letters; everyone else sees ONLY their own)
letterRouter.get('/', async (req: AuthRequest, res) => {
  try {
    await ensureCommunityTables();
    const tenantId = req.tenantContext!.tenantId;
    const userId = req.dbUser!.id;
    const isChair = isRtChairRole(req.tenantContext!.role);

    const result = isChair
      ? await pool.query(
          `SELECT l.*, t.name AS tenant_name, t.address AS tenant_address, t.district AS tenant_district, t.city AS tenant_city, t.logo_url AS tenant_logo_url
           FROM letter_requests l
           JOIN tenants t ON t.id = l.tenant_id
           WHERE l.tenant_id = $1
           ORDER BY l.created_at DESC
           LIMIT 200`,
          [tenantId],
        )
      : await pool.query(
          `SELECT l.*, t.name AS tenant_name, t.address AS tenant_address, t.district AS tenant_district, t.city AS tenant_city, t.logo_url AS tenant_logo_url
           FROM letter_requests l
           JOIN tenants t ON t.id = l.tenant_id
           WHERE l.tenant_id = $1 AND l.requester_user_id = $2
           ORDER BY l.created_at DESC
           LIMIT 100`,
          [tenantId, userId],
        );

    res.json({
      letters: result.rows.map((r) => ({
        id: r.id,
        tenantId: r.tenant_id,
        tenantName: r.tenant_name,
        tenantAddress: r.tenant_address,
        tenantDistrict: r.tenant_district,
        tenantCity: r.tenant_city,
        tenantLogoUrl: r.tenant_logo_url ?? null,
        householdId: r.household_id,
        residentId: r.resident_id,
        requesterUserId: r.requester_user_id,
        applicantName: r.applicant_name,
        applicantNik: r.applicant_nik,
        houseCode: r.house_code,
        letterType: r.letter_type,
        letterTypeLabel: LETTER_TYPE_META[r.letter_type]?.label ?? 'Surat Pengantar RT/RW',
        formalTitle: LETTER_TYPE_META[r.letter_type]?.formalTitle ?? 'SURAT PENGANTAR RT/RW',
        purpose: r.purpose,
        notes: r.notes,
        status: r.status,
        letterNumber: r.letter_number,
        verifyCode: r.verify_code,
        approvedByName: r.approved_by_name,
        approvedSignatureUrl: r.approved_signature_url ?? null,
        approvedAt: r.approved_at,
        rejectionReason: r.rejection_reason,
        createdAt: r.created_at,
        updatedAt: r.updated_at,
      })),
    });
  } catch (err) {
    console.error('[letters] list error:', err);
    res.status(500).json({ error: { code: 'LETTERS_LIST_ERROR', message: 'Gagal memuat daftar surat pengantar.' } });
  }
});

// Create letter request
letterRouter.post('/', async (req: AuthRequest, res) => {
  try {
    await ensureCommunityTables();
    const tenantId = req.tenantContext!.tenantId;
    const user = req.dbUser!;
    const body = req.body ?? {};

    const letterType = String(body.letterType || 'domisili').trim();
    if (!LETTER_TYPE_META[letterType]) {
      res.status(400).json({ error: { code: 'INVALID_LETTER_TYPE', message: 'Jenis surat tidak valid.' } });
      return;
    }

    const purpose = String(body.purpose || '').trim();
    if (purpose.length < 4) {
      res.status(400).json({
        error: { code: 'PURPOSE_REQUIRED', message: 'Keperluan surat wajib diisi minimal 4 karakter.' },
      });
      return;
    }

    const resLookup = await pool.query<{
      resident_id: string;
      household_id: string;
      full_name: string;
      nik: string | null;
      house_code: string | null;
    }>(
      `SELECT r.id AS resident_id, r.household_id, r.full_name, r.nik, h.house_code
       FROM residents r
       LEFT JOIN households h ON h.id = r.household_id
       WHERE r.tenant_id = $1 AND r.user_id = $2
       LIMIT 1`,
      [tenantId, user.id],
    );
    const linked = resLookup.rows[0];

    const applicantName = String(body.applicantName || linked?.full_name || user.fullName || 'Warga')
      .trim()
      .slice(0, 160);
    const applicantNik = String(body.applicantNik ?? linked?.nik ?? '')
      .replace(/[^0-9]/g, '')
      .slice(0, 20) || null;
    const houseCode = String(body.houseCode ?? linked?.house_code ?? '').trim().slice(0, 32) || null;
    const notes = String(body.notes ?? '').trim().slice(0, 1000) || null;

    const inserted = await pool.query(
      `INSERT INTO letter_requests (
         tenant_id, household_id, resident_id, requester_user_id,
         applicant_name, applicant_nik, house_code, letter_type, purpose, notes
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
       RETURNING *`,
      [
        tenantId,
        linked?.household_id ?? null,
        linked?.resident_id ?? null,
        user.id,
        applicantName,
        applicantNik,
        houseCode,
        letterType,
        purpose.slice(0, 1000),
        notes,
      ],
    );

    const row = inserted.rows[0];
    // Push in-app notification ONLY to Ketua RT (privacy)
    void pool
      .query(
        `INSERT INTO in_app_notifications (tenant_id, user_id, category, title, body, action_path)
         SELECT m.tenant_id, m.user_id, 'letter', $2, $3, '/surat'
         FROM memberships m
         WHERE m.tenant_id = $1 AND m.status = 'active' AND m.role = 'rt_chair' AND m.user_id <> $4`,
        [
          tenantId,
          `Pengajuan ${LETTER_TYPE_META[letterType].label}`,
          `${applicantName}${houseCode ? ` (${houseCode})` : ''} mengajukan surat pengantar.`,
          user.id,
        ],
      )
      .catch(() => {});

    res.status(201).json({
      letter: {
        id: row.id,
        applicantName: row.applicant_name,
        letterType: row.letter_type,
        status: row.status,
        createdAt: row.created_at,
      },
    });
  } catch (err) {
    console.error('[letters] create error:', err);
    res.status(500).json({ error: { code: 'LETTERS_CREATE_ERROR', message: 'Gagal mengajukan surat pengantar.' } });
  }
});

// Approve or Reject letter (Ketua RT only)
letterRouter.patch(
  '/:id/review',
  requireTenantRole(['rt_chair']),
  async (req: AuthRequest, res) => {
    try {
      await ensureCommunityTables();
      const tenantId = req.tenantContext!.tenantId;
      const user = req.dbUser!;
      const { action, rejectionReason } = req.body ?? {};

      if (action !== 'approve' && action !== 'reject') {
        res.status(400).json({ error: { code: 'INVALID_ACTION', message: 'Aksi review harus approve atau reject.' } });
        return;
      }

      const existing = await pool.query(
        `SELECT * FROM letter_requests WHERE id = $1 AND tenant_id = $2 LIMIT 1`,
        [req.params.id, tenantId],
      );
      const letter = existing.rows[0];
      if (!letter) {
        res.status(404).json({ error: { code: 'LETTER_NOT_FOUND', message: 'Pengajuan surat tidak ditemukan.' } });
        return;
      }

      if (action === 'approve') {
        const countRes = await pool.query<{ cnt: string }>(
          `SELECT count(*)::text AS cnt
           FROM letter_requests
           WHERE tenant_id = $1 AND status = 'approved'
             AND date_trunc('year', approved_at) = date_trunc('year', NOW())`,
          [tenantId],
        );
        const seq = Number(countRes.rows[0]?.cnt ?? 0) + 1;
        const letterNumber = letter.letter_number || buildOfficialLetterNumber(seq, letter.letter_type);
        const verifyCode = letter.verify_code || generateVerifyCode();

        const sigRes = await pool.query<{ signature_url: string | null }>(
          `SELECT signature_url FROM users WHERE id = $1 LIMIT 1`,
          [user.id],
        );
        const approverSigUrl = sigRes.rows[0]?.signature_url ?? null;

        const updated = await pool.query(
          `UPDATE letter_requests
           SET status = 'approved',
               letter_number = $1,
               verify_code = $2,
               approved_by_user_id = $3,
               approved_by_name = $4,
               approved_signature_url = $5,
               approved_at = NOW(),
               rejection_reason = NULL,
               updated_at = NOW()
           WHERE id = $6 AND tenant_id = $7
           RETURNING *`,
          [letterNumber, verifyCode, user.id, user.fullName, approverSigUrl, letter.id, tenantId],
        );

        void pool
          .query(
            `INSERT INTO in_app_notifications (tenant_id, user_id, category, title, body, action_path)
             VALUES ($1, $2, 'letter', $3, $4, '/surat')`,
            [
              tenantId,
              letter.requester_user_id,
              'Surat Pengantar Disetujui',
              `${LETTER_TYPE_META[letter.letter_type]?.label ?? 'Surat'} (${letterNumber}) siap dicetak / diunduh PDF.`,
            ],
          )
          .catch(() => {});

        res.json({ letter: updated.rows[0] });
        return;
      }

      const reason = String(rejectionReason ?? '').trim().slice(0, 500) || 'Ditolak oleh pengurus RT.';
      const updated = await pool.query(
        `UPDATE letter_requests
         SET status = 'rejected',
             rejection_reason = $1,
             approved_by_user_id = $2,
             approved_by_name = $3,
             updated_at = NOW()
         WHERE id = $4 AND tenant_id = $5
         RETURNING *`,
        [reason, user.id, user.fullName, letter.id, tenantId],
      );

      void pool
        .query(
          `INSERT INTO in_app_notifications (tenant_id, user_id, category, title, body, action_path)
           VALUES ($1, $2, 'letter', $3, $4, '/surat')`,
          [
            tenantId,
            letter.requester_user_id,
            'Pengajuan Surat Ditolak',
            `${LETTER_TYPE_META[letter.letter_type]?.label ?? 'Surat'} ditolak: ${reason}`,
          ],
        )
        .catch(() => {});

      res.json({ letter: updated.rows[0] });
    } catch (err) {
      console.error('[letters] review error:', err);
      res.status(500).json({ error: { code: 'LETTER_REVIEW_ERROR', message: 'Gagal memproses persetujuan surat.' } });
    }
  },
);

letterRouter.delete('/:id', async (req: AuthRequest, res) => {
  try {
    await ensureCommunityTables();
    const tenantId = req.tenantContext!.tenantId;
    const user = req.dbUser!;
    const isChair = isRtChairRole(req.tenantContext!.role);

    const existing = await pool.query(
      `SELECT id, requester_user_id, status FROM letter_requests WHERE id = $1 AND tenant_id = $2 LIMIT 1`,
      [req.params.id, tenantId],
    );
    const row = existing.rows[0];
    if (!row) {
      res.status(404).json({ error: { code: 'LETTER_NOT_FOUND', message: 'Surat tidak ditemukan.' } });
      return;
    }
    if (!isChair && (row.requester_user_id !== user.id || row.status !== 'pending')) {
      res.status(403).json({
        error: { code: 'FORBIDDEN', message: 'Hanya pengajuan berstatus menunggu milik Anda yang dapat dibatalkan.' },
      });
      return;
    }

    await pool.query(`DELETE FROM letter_requests WHERE id = $1 AND tenant_id = $2`, [row.id, tenantId]);
    res.json({ deleted: true });
  } catch (err) {
    console.error('[letters] delete error:', err);
    res.status(500).json({ error: { code: 'LETTER_DELETE_ERROR', message: 'Gagal menghapus surat.' } });
  }
});

// ============================================================
// PUBLIC QR LETTER VERIFICATION: /api/v1/public/verify-letter/:code
// ============================================================
export const publicLetterVerifyRouter = express.Router();

publicLetterVerifyRouter.get('/verify-letter/:code', async (req, res) => {
  try {
    const ip = getClientIp(req);
    if (!checkRateLimit(`verify-letter:${ip}`, 40, 5 * 60_000)) {
      res.status(429).json({
        error: { code: 'RATE_LIMITED', message: 'Terlalu banyak permintaan verifikasi. Coba sebentar lagi.' },
      });
      return;
    }

    await ensureCommunityTables();
    const code = String(req.params.code || '').trim().toUpperCase().slice(0, 64);
    if (!/^RRT-[A-F0-9]{8,24}$/.test(code)) {
      res.status(404).json({ valid: false, message: 'Kode verifikasi surat tidak ditemukan.' });
      return;
    }

    const result = await pool.query(
      `SELECT l.letter_number, l.letter_type, l.applicant_name, l.house_code, l.purpose,
              l.approved_by_name, l.approved_at, l.status,
              t.name AS tenant_name, t.district AS tenant_district, t.city AS tenant_city, t.logo_url AS tenant_logo_url
       FROM letter_requests l
       JOIN tenants t ON t.id = l.tenant_id
       WHERE l.verify_code = $1 AND l.status = 'approved'
       LIMIT 1`,
      [code],
    );

    const row = result.rows[0];
    if (!row) {
      res.status(404).json({ valid: false, message: 'Surat tidak terdaftar atau belum disetujui pengurus RT.' });
      return;
    }

    res.json({
      valid: true,
      verification: {
        verifyCode: code,
        letterNumber: row.letter_number,
        letterType: row.letter_type,
        letterTypeLabel: LETTER_TYPE_META[row.letter_type]?.label ?? 'Surat Pengantar RT/RW',
        formalTitle: LETTER_TYPE_META[row.letter_type]?.formalTitle ?? 'SURAT PENGANTAR RT/RW',
        applicantName: row.applicant_name,
        houseCode: row.house_code,
        purpose: row.purpose,
        approvedByName: row.approved_by_name,
        approvedAt: row.approved_at,
        tenantName: row.tenant_name,
        tenantDistrict: row.tenant_district,
        tenantCity: row.tenant_city,
        tenantLogoUrl: row.tenant_logo_url ?? null,
      },
    });
  } catch (err) {
    console.error('[letters] public verify error:', err);
    res.status(500).json({ valid: false, message: 'Terjadi kesalahan saat memverifikasi keaslian surat.' });
  }
});
