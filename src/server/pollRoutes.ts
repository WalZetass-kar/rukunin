import crypto from 'crypto';
import express from 'express';
import { pool } from '../db/index.ts';
import { requireAuth, requireTenantRole, type AuthRequest } from '../middleware/auth.ts';
import { ensureCommunityTables } from './communityBootstrap.ts';

export interface PollOption {
  id: string;
  label: string;
}

export function buildHouseholdVoterScopeKey(householdId: string | null, userId: string): string {
  return householdId ? `hh:${householdId}` : `usr:${userId}`;
}

export const pollRouter = express.Router();
pollRouter.use(requireAuth, requireTenantRole(['rt_chair', 'treasurer', 'staff', 'resident']));

pollRouter.get('/', async (req: AuthRequest, res) => {
  try {
    await ensureCommunityTables();
    const tenantId = req.tenantContext!.tenantId;
    const userId = req.dbUser!.id;

    const hhRes = await pool.query<{ household_id: string; house_code: string | null }>(
      `SELECT r.household_id, h.house_code
       FROM residents r
       LEFT JOIN households h ON h.id = r.household_id
       WHERE r.tenant_id = $1 AND r.user_id = $2
       LIMIT 1`,
      [tenantId, userId],
    );
    const myHouseholdId = hhRes.rows[0]?.household_id ?? null;
    const myScopeKey = buildHouseholdVoterScopeKey(myHouseholdId, userId);

    const [pollsRes, votesRes] = await Promise.all([
      pool.query(
        `SELECT * FROM community_polls
         WHERE tenant_id = $1
         ORDER BY CASE status WHEN 'open' THEN 0 ELSE 1 END, created_at DESC
         LIMIT 100`,
        [tenantId],
      ),
      pool.query(
        `SELECT poll_id, option_id, voter_scope_key, voter_name, house_code, created_at
         FROM community_poll_votes
         WHERE tenant_id = $1`,
        [tenantId],
      ),
    ]);

    const votesByPoll = new Map<string, Array<Record<string, unknown>>>();
    for (const v of votesRes.rows) {
      const list = votesByPoll.get(v.poll_id) ?? [];
      list.push(v);
      votesByPoll.set(v.poll_id, list);
    }

    const now = Date.now();
    const polls = pollsRes.rows.map((p) => {
      const rawOptions = Array.isArray(p.options_json) ? (p.options_json as PollOption[]) : [];
      const pollVotes = votesByPoll.get(p.id) ?? [];
      const totalVotes = pollVotes.length;
      const myVote = pollVotes.find((v) => v.voter_scope_key === myScopeKey) ?? null;

      const isExpired = Boolean(p.closes_at && new Date(p.closes_at).getTime() <= now);
      const effectiveStatus = p.status === 'closed' || isExpired ? 'closed' : 'open';

      const options = rawOptions.map((opt) => {
        const count = pollVotes.filter((v) => v.option_id === opt.id).length;
        const percentage = totalVotes > 0 ? Math.round((count / totalVotes) * 100) : 0;
        return {
          id: opt.id,
          label: opt.label,
          votes: count,
          percentage,
        };
      });

      return {
        id: p.id,
        title: p.title,
        description: p.description,
        createdByName: p.created_by_name,
        status: effectiveStatus,
        closesAt: p.closes_at,
        createdAt: p.created_at,
        totalVotes,
        options,
        myVote: myVote
          ? {
              optionId: myVote.option_id,
              voterName: myVote.voter_name,
              houseCode: myVote.house_code,
              votedAt: myVote.created_at,
            }
          : null,
      };
    });

    res.json({
      polls,
      myHouseCode: hhRes.rows[0]?.house_code ?? null,
    });
  } catch (err) {
    console.error('[polls] list error:', err);
    res.status(500).json({ error: { code: 'POLLS_LIST_ERROR', message: 'Gagal memuat daftar musyawarah & voting.' } });
  }
});

pollRouter.post(
  '/',
  requireTenantRole(['rt_chair', 'staff']),
  async (req: AuthRequest, res) => {
    try {
      await ensureCommunityTables();
      const tenantId = req.tenantContext!.tenantId;
      const user = req.dbUser!;
      const body = req.body ?? {};

      const title = String(body.title ?? '').trim().slice(0, 200);
      const description = String(body.description ?? '').trim().slice(0, 1500) || null;
      const rawOptions = Array.isArray(body.options) ? body.options : [];

      const cleanedOptions: PollOption[] = rawOptions
        .map((item: unknown) => String(item ?? '').trim().slice(0, 120))
        .filter((s: string) => s.length > 0)
        .slice(0, 8)
        .map((label: string, idx: number) => ({
          id: `opt_${idx + 1}_${crypto.randomBytes(3).toString('hex')}`,
          label,
        }));

      if (title.length < 4 || cleanedOptions.length < 2) {
        res.status(400).json({
          error: {
            code: 'INVALID_POLL',
            message: 'Judul voting dan minimal 2 pilihan jawaban wajib diisi.',
          },
        });
        return;
      }

      let closesAt: Date | null = null;
      if (body.closesAt) {
        const parsed = new Date(String(body.closesAt));
        if (!Number.isNaN(parsed.getTime())) closesAt = parsed;
      }

      const inserted = await pool.query(
        `INSERT INTO community_polls (tenant_id, created_by_user_id, created_by_name, title, description, options_json, closes_at)
         VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7)
         RETURNING *`,
        [tenantId, user.id, user.fullName, title, description, JSON.stringify(cleanedOptions), closesAt],
      );

      void pool
        .query(
          `INSERT INTO in_app_notifications (tenant_id, user_id, category, title, body, action_path)
           SELECT m.tenant_id, m.user_id, 'poll', $2, $3, '/musyawarah'
           FROM memberships m
           WHERE m.tenant_id = $1 AND m.status = 'active' AND m.user_id <> $4`,
          [tenantId, `Voting Baru: ${title.slice(0, 90)}`, 'Gunakan hak suara rumah tangga Anda (1 rumah = 1 suara).', user.id],
        )
        .catch(() => {});

      res.status(201).json({ poll: inserted.rows[0] });
    } catch (err) {
      console.error('[polls] create error:', err);
      res.status(500).json({ error: { code: 'POLL_CREATE_ERROR', message: 'Gagal membuat musyawarah/polling.' } });
    }
  },
);

// Cast or change 1-Household-1-Vote (allowed to switch choice while poll is open!)
pollRouter.post('/:id/vote', async (req: AuthRequest, res) => {
  try {
    await ensureCommunityTables();
    const tenantId = req.tenantContext!.tenantId;
    const user = req.dbUser!;
    const optionId = String(req.body?.optionId ?? '').trim();

    const pollRes = await pool.query(
      `SELECT * FROM community_polls WHERE id = $1 AND tenant_id = $2 LIMIT 1`,
      [req.params.id, tenantId],
    );
    const poll = pollRes.rows[0];
    if (!poll) {
      res.status(404).json({ error: { code: 'POLL_NOT_FOUND', message: 'Polling tidak ditemukan.' } });
      return;
    }
    if (poll.status === 'closed' || (poll.closes_at && new Date(poll.closes_at).getTime() <= Date.now())) {
      res.status(409).json({ error: { code: 'POLL_CLOSED', message: 'Voting ini sudah ditutup.' } });
      return;
    }

    const options = Array.isArray(poll.options_json) ? (poll.options_json as PollOption[]) : [];
    if (!options.some((o) => o.id === optionId)) {
      res.status(400).json({ error: { code: 'INVALID_OPTION', message: 'Pilihan suara tidak valid.' } });
      return;
    }

    const hhRes = await pool.query<{ household_id: string; house_code: string | null }>(
      `SELECT r.household_id, h.house_code
       FROM residents r
       LEFT JOIN households h ON h.id = r.household_id
       WHERE r.tenant_id = $1 AND r.user_id = $2
       LIMIT 1`,
      [tenantId, user.id],
    );
    const householdId = hhRes.rows[0]?.household_id ?? null;
    const houseCode = hhRes.rows[0]?.house_code ?? null;
    const scopeKey = buildHouseholdVoterScopeKey(householdId, user.id);

    const prevRes = await pool.query<{ option_id: string }>(
      `SELECT option_id FROM community_poll_votes WHERE poll_id = $1 AND voter_scope_key = $2 LIMIT 1`,
      [poll.id, scopeKey],
    );
    const changed = Boolean(prevRes.rows[0]);

    await pool.query(
      `INSERT INTO community_poll_votes (poll_id, tenant_id, voter_scope_key, household_id, user_id, voter_name, house_code, option_id)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       ON CONFLICT (poll_id, voter_scope_key)
       DO UPDATE SET
         option_id = EXCLUDED.option_id,
         user_id = EXCLUDED.user_id,
         voter_name = EXCLUDED.voter_name,
         house_code = COALESCE(EXCLUDED.house_code, community_poll_votes.house_code),
         created_at = NOW()`,
      [poll.id, tenantId, scopeKey, householdId, user.id, user.fullName, houseCode, optionId],
    );

    res.status(changed ? 200 : 201).json({ voted: true, changed, optionId });
  } catch (err) {
    console.error('[polls] vote error:', err);
    res.status(500).json({ error: { code: 'POLL_VOTE_ERROR', message: 'Gagal menyimpan suara Anda.' } });
  }
});

pollRouter.patch(
  '/:id/status',
  requireTenantRole(['rt_chair', 'staff']),
  async (req: AuthRequest, res) => {
    try {
      await ensureCommunityTables();
      const tenantId = req.tenantContext!.tenantId;
      const status = req.body?.status === 'closed' ? 'closed' : 'open';

      const updated = await pool.query(
        `UPDATE community_polls SET status = $1, updated_at = NOW()
         WHERE id = $2 AND tenant_id = $3
         RETURNING *`,
        [status, req.params.id, tenantId],
      );
      if (!updated.rows[0]) {
        res.status(404).json({ error: { code: 'POLL_NOT_FOUND', message: 'Polling tidak ditemukan.' } });
        return;
      }
      res.json({ poll: updated.rows[0] });
    } catch (err) {
      console.error('[polls] status error:', err);
      res.status(500).json({ error: { code: 'POLL_STATUS_ERROR', message: 'Gagal mengubah status polling.' } });
    }
  },
);

pollRouter.delete(
  '/:id',
  requireTenantRole(['rt_chair', 'staff']),
  async (req: AuthRequest, res) => {
    try {
      await ensureCommunityTables();
      await pool.query(`DELETE FROM community_polls WHERE id = $1 AND tenant_id = $2`, [
        req.params.id,
        req.tenantContext!.tenantId,
      ]);
      res.json({ deleted: true });
    } catch (err) {
      console.error('[polls] delete error:', err);
      res.status(500).json({ error: { code: 'POLL_DELETE_ERROR', message: 'Gagal menghapus polling.' } });
    }
  },
);
