import { pool } from '../db/index.ts';

let communityTablesReady = false;
let communityTablesPromise: Promise<void> | null = null;

/**
 * Idempotent runtime bootstrap for RuangRT community & operational modules:
 * #1 Digital Letters (letter_requests)
 * #2 Resident Reports / Ticketing (resident_reports)
 * #3 1x24h Guest Book (guest_logs)
 * #4 Ronda Check-in & Attendance (ronda_checkins)
 * #5 Community Polls 1-House-1-Vote (community_polls, community_poll_votes)
 * #7 RT Inventory & Loans (inventory_assets, inventory_loans)
 * #8 Production Push Tokens & In-App Notifications (device_push_tokens, in_app_notifications)
 */
export async function ensureCommunityTables(): Promise<void> {
  if (communityTablesReady) return;
  if (communityTablesPromise) return communityTablesPromise;

  communityTablesPromise = (async () => {
    await pool.query(`
      -- #1 Digital RT Letters
      CREATE TABLE IF NOT EXISTS letter_requests (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
        household_id UUID REFERENCES households(id) ON DELETE SET NULL,
        resident_id UUID REFERENCES residents(id) ON DELETE SET NULL,
        requester_user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        applicant_name VARCHAR(160) NOT NULL,
        applicant_nik VARCHAR(32),
        house_code VARCHAR(32),
        letter_type VARCHAR(40) NOT NULL,
        purpose TEXT NOT NULL,
        notes TEXT,
        status VARCHAR(24) NOT NULL DEFAULT 'pending',
        letter_number VARCHAR(80),
        verify_code VARCHAR(64) UNIQUE,
        approved_by_user_id UUID REFERENCES users(id) ON DELETE SET NULL,
        approved_by_name VARCHAR(160),
        approved_at TIMESTAMPTZ,
        rejection_reason TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS letter_requests_tenant_idx ON letter_requests(tenant_id, created_at DESC);
      CREATE INDEX IF NOT EXISTS letter_requests_verify_idx ON letter_requests(verify_code);

      -- #2 Resident Reports / Complaints Ticketing
      CREATE TABLE IF NOT EXISTS resident_reports (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
        household_id UUID REFERENCES households(id) ON DELETE SET NULL,
        reporter_user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        reporter_name VARCHAR(160) NOT NULL,
        house_code VARCHAR(32),
        category VARCHAR(40) NOT NULL DEFAULT 'infrastruktur',
        title VARCHAR(180) NOT NULL,
        description TEXT NOT NULL,
        photo_url TEXT,
        location_note VARCHAR(200),
        latitude VARCHAR(32),
        longitude VARCHAR(32),
        status VARCHAR(24) NOT NULL DEFAULT 'submitted',
        response_note TEXT,
        resolution_photo_url TEXT,
        handled_by_user_id UUID REFERENCES users(id) ON DELETE SET NULL,
        handled_by_name VARCHAR(160),
        resolved_at TIMESTAMPTZ,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS resident_reports_tenant_idx ON resident_reports(tenant_id, created_at DESC);

      -- #3 Guest Book (Lapor Tamu 1x24 Jam)
      CREATE TABLE IF NOT EXISTS guest_logs (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
        household_id UUID REFERENCES households(id) ON DELETE SET NULL,
        reported_by_user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        reported_by_name VARCHAR(160) NOT NULL,
        house_code VARCHAR(32) NOT NULL,
        guest_name VARCHAR(160) NOT NULL,
        guest_id_number VARCHAR(40),
        guest_phone VARCHAR(30),
        guest_count INT NOT NULL DEFAULT 1,
        visit_type VARCHAR(32) NOT NULL DEFAULT 'menginap',
        purpose TEXT NOT NULL,
        id_photo_url TEXT,
        vehicle_plate VARCHAR(32),
        check_in_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        expected_check_out_at TIMESTAMPTZ,
        checked_out_at TIMESTAMPTZ,
        status VARCHAR(24) NOT NULL DEFAULT 'active',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS guest_logs_tenant_idx ON guest_logs(tenant_id, status, check_in_at DESC);

      -- #4 Ronda Patrol Check-in & Attendance Log
      CREATE TABLE IF NOT EXISTS ronda_checkins (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
        user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        resident_id UUID REFERENCES residents(id) ON DELETE SET NULL,
        full_name VARCHAR(160) NOT NULL,
        house_code VARCHAR(32),
        day_of_week INT NOT NULL,
        check_in_date VARCHAR(16) NOT NULL,
        note TEXT,
        latitude VARCHAR(32),
        longitude VARCHAR(32),
        status VARCHAR(24) NOT NULL DEFAULT 'present',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE UNIQUE INDEX IF NOT EXISTS ronda_checkins_unique_day_idx
        ON ronda_checkins(tenant_id, user_id, check_in_date);
      CREATE INDEX IF NOT EXISTS ronda_checkins_tenant_date_idx
        ON ronda_checkins(tenant_id, check_in_date DESC);

      -- #5 Community Polls (1 Household = 1 Vote)
      CREATE TABLE IF NOT EXISTS community_polls (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
        created_by_user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        created_by_name VARCHAR(160) NOT NULL,
        title VARCHAR(200) NOT NULL,
        description TEXT,
        options_json JSONB NOT NULL DEFAULT '[]'::jsonb,
        status VARCHAR(24) NOT NULL DEFAULT 'open',
        closes_at TIMESTAMPTZ,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS community_polls_tenant_idx ON community_polls(tenant_id, created_at DESC);

      CREATE TABLE IF NOT EXISTS community_poll_votes (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        poll_id UUID NOT NULL REFERENCES community_polls(id) ON DELETE CASCADE,
        tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
        voter_scope_key VARCHAR(80) NOT NULL,
        household_id UUID REFERENCES households(id) ON DELETE SET NULL,
        user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        voter_name VARCHAR(160) NOT NULL,
        house_code VARCHAR(32),
        option_id VARCHAR(40) NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE UNIQUE INDEX IF NOT EXISTS community_poll_votes_unique_scope_idx
        ON community_poll_votes(poll_id, voter_scope_key);

      -- #7 RT Inventory & Asset Loans
      CREATE TABLE IF NOT EXISTS inventory_assets (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
        name VARCHAR(160) NOT NULL,
        category VARCHAR(60) NOT NULL DEFAULT 'umum',
        total_qty INT NOT NULL DEFAULT 1,
        available_qty INT NOT NULL DEFAULT 1,
        condition VARCHAR(32) NOT NULL DEFAULT 'baik',
        storage_location VARCHAR(160),
        notes TEXT,
        photo_url TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS inventory_assets_tenant_idx ON inventory_assets(tenant_id, name);

      CREATE TABLE IF NOT EXISTS inventory_loans (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
        asset_id UUID NOT NULL REFERENCES inventory_assets(id) ON DELETE CASCADE,
        household_id UUID REFERENCES households(id) ON DELETE SET NULL,
        borrower_user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        borrower_name VARCHAR(160) NOT NULL,
        house_code VARCHAR(32),
        qty INT NOT NULL DEFAULT 1,
        purpose TEXT NOT NULL,
        needed_date VARCHAR(20),
        due_return_date VARCHAR(20),
        status VARCHAR(24) NOT NULL DEFAULT 'requested',
        approved_by_name VARCHAR(160),
        returned_at TIMESTAMPTZ,
        return_condition VARCHAR(32),
        notes TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS inventory_loans_tenant_idx ON inventory_loans(tenant_id, status, created_at DESC);

      -- #8 Device Push Tokens (FCM Android / Web) & In-App Notification Feed
      CREATE TABLE IF NOT EXISTS device_push_tokens (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        tenant_id UUID REFERENCES tenants(id) ON DELETE CASCADE,
        platform VARCHAR(24) NOT NULL DEFAULT 'android',
        token TEXT NOT NULL UNIQUE,
        device_label VARCHAR(120),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS device_push_tokens_tenant_idx ON device_push_tokens(tenant_id, user_id);

      CREATE TABLE IF NOT EXISTS in_app_notifications (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
        user_id UUID REFERENCES users(id) ON DELETE CASCADE,
        category VARCHAR(40) NOT NULL DEFAULT 'info',
        title VARCHAR(180) NOT NULL,
        body TEXT NOT NULL,
        action_path VARCHAR(180),
        is_read BOOLEAN NOT NULL DEFAULT FALSE,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS in_app_notifications_lookup_idx
        ON in_app_notifications(tenant_id, user_id, created_at DESC);

      -- User handwritten/uploaded signature link for all roles + letter approver signature snapshot + custom RT logo
      ALTER TABLE users ADD COLUMN IF NOT EXISTS signature_url TEXT;
      ALTER TABLE letter_requests ADD COLUMN IF NOT EXISTS approved_signature_url TEXT;
      ALTER TABLE tenants ADD COLUMN IF NOT EXISTS logo_url TEXT;
      ALTER TABLE tenants ADD COLUMN IF NOT EXISTS qris_payload TEXT;
    `);

    communityTablesReady = true;
  })().catch((err) => {
    communityTablesPromise = null;
    throw err;
  });

  return communityTablesPromise;
}
