import {
  boolean,
  date,
  integer,
  jsonb,
  numeric,
  pgTable,
  smallint,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
  index,
} from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
  id: uuid('id').defaultRandom().primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull(),
  passwordHash: text('password_hash'),
  fullName: varchar('full_name', { length: 150 }).notNull(),
  phone: varchar('phone', { length: 30 }),
  isActive: boolean('is_active').default(true).notNull(),
  isPlatformAdmin: boolean('is_platform_admin').default(false).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

export const tenants = pgTable('tenants', {
  id: uuid('id').defaultRandom().primaryKey(),
  name: varchar('name', { length: 150 }).notNull(),
  tenantCode: varchar('tenant_code', { length: 40 }).notNull().unique(),
  address: text('address'),
  district: varchar('district', { length: 120 }),
  city: varchar('city', { length: 120 }),
  timezone: varchar('timezone', { length: 60 }).default('Asia/Jakarta').notNull(),
  allowPartialPayments: boolean('allow_partial_payments').default(true).notNull(),
  expenseApprovalThreshold: numeric('expense_approval_threshold', { precision: 14, scale: 2 })
    .default('500000.00')
    .notNull(),
  qrisImageUrl: text('qris_image_url'),
  qrisLabel: varchar('qris_label', { length: 120 }),
  qrisPayload: text('qris_payload'),
  bankAccountInfo: text('bank_account_info'),
  logoUrl: text('logo_url'),
  status: varchar('status', { length: 20 }).default('active').notNull(),
  reviewTokenHash: text('review_token_hash'),
  reviewTokenExpiresAt: timestamp('review_token_expires_at', { withTimezone: true }),
  reviewedAt: timestamp('reviewed_at', { withTimezone: true }),
  reviewNote: text('review_note'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

export const platformSettings = pgTable('platform_settings', {
  id: varchar('id', { length: 32 }).primaryKey().default('default'),
  adminNotifyPhone: varchar('admin_notify_phone', { length: 30 }),
  botPhoneNumber: varchar('bot_phone_number', { length: 30 }),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

export const memberships = pgTable(
  'memberships',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    role: varchar('role', { length: 30 }).notNull(), // rt_chair | treasurer | staff | resident
    status: varchar('status', { length: 20 }).default('active').notNull(), // pending | active | revoked
    joinedAt: timestamp('joined_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex('memberships_tenant_user_uidx').on(t.tenantId, t.userId),
    index('memberships_user_status_idx').on(t.userId, t.status),
    index('memberships_tenant_role_status_idx').on(t.tenantId, t.role, t.status),
  ],
);

export const households = pgTable(
  'households',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    houseCode: varchar('house_code', { length: 50 }).notNull(),
    addressDetail: text('address_detail'),
    latitude: numeric('latitude', { precision: 10, scale: 7 }),
    longitude: numeric('longitude', { precision: 10, scale: 7 }),
    locationUpdatedAt: timestamp('location_updated_at', { withTimezone: true }),
    occupancyStatus: varchar('occupancy_status', { length: 20 }).default('occupied').notNull(), // occupied | vacant | inactive
    primaryResidentId: uuid('primary_resident_id'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex('households_tenant_code_uidx').on(t.tenantId, t.houseCode),
    index('households_tenant_idx').on(t.tenantId),
  ],
);

export const residents = pgTable(
  'residents',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    householdId: uuid('household_id')
      .notNull()
      .references(() => households.id, { onDelete: 'cascade' }),
    userId: uuid('user_id').references(() => users.id, { onDelete: 'set null' }),
    fullName: varchar('full_name', { length: 150 }).notNull(),
    nik: varchar('nik', { length: 16 }),
    noKk: varchar('no_kk', { length: 16 }),
    birthPlace: varchar('birth_place', { length: 80 }),
    birthDate: date('birth_date'),
    gender: varchar('gender', { length: 20 }),
    occupation: varchar('occupation', { length: 80 }),
    residencyStatus: varchar('residency_status', { length: 30 }).default('tetap').notNull(),
    phone: varchar('phone', { length: 30 }),
    relationship: varchar('relationship', { length: 40 }).default('Kepala Keluarga'),
    isPrimaryPayer: boolean('is_primary_payer').default(false).notNull(),
    status: varchar('status', { length: 20 }).default('active').notNull(), // active | moved | inactive
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index('residents_tenant_household_idx').on(t.tenantId, t.householdId),
    index('residents_user_idx').on(t.userId),
  ],
);

export const invitations = pgTable(
  'invitations',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    householdId: uuid('household_id').references(() => households.id, { onDelete: 'set null' }),
    tokenHash: text('token_hash').notNull().unique(),
    inviteCode: varchar('invite_code', { length: 24 }).notNull(),
    purpose: varchar('purpose', { length: 30 }).default('resident_join').notNull(), // resident_join | staff_join
    assignedRole: varchar('assigned_role', { length: 30 }).default('resident').notNull(),
    maxUses: integer('max_uses').default(100).notNull(),
    usedCount: integer('used_count').default(0).notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    createdBy: uuid('created_by')
      .notNull()
      .references(() => users.id),
    revokedAt: timestamp('revoked_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('invitations_tenant_idx').on(t.tenantId)],
);

export const joinRequests = pgTable(
  'join_requests',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    invitationId: uuid('invitation_id')
      .notNull()
      .references(() => invitations.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    householdId: uuid('household_id').references(() => households.id, { onDelete: 'set null' }),
    requestedHouseCode: varchar('requested_house_code', { length: 50 }),
    requestedAddressDetail: text('requested_address_detail'),
    latitude: numeric('latitude', { precision: 10, scale: 7 }),
    longitude: numeric('longitude', { precision: 10, scale: 7 }),
    fullName: varchar('full_name', { length: 150 }).notNull(),
    nik: varchar('nik', { length: 16 }),
    noKk: varchar('no_kk', { length: 16 }),
    birthPlace: varchar('birth_place', { length: 80 }),
    birthDate: date('birth_date'),
    gender: varchar('gender', { length: 20 }),
    occupation: varchar('occupation', { length: 80 }),
    residencyStatus: varchar('residency_status', { length: 30 }).default('tetap').notNull(),
    phone: varchar('phone', { length: 30 }),
    note: text('note'),
    status: varchar('status', { length: 20 }).default('pending').notNull(), // pending | approved | rejected
    reviewedBy: uuid('reviewed_by').references(() => users.id),
    reviewedAt: timestamp('reviewed_at', { withTimezone: true }),
    rejectionReason: text('rejection_reason'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('join_requests_tenant_status_idx').on(t.tenantId, t.status)],
);

export const cashAccounts = pgTable(
  'cash_accounts',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    name: varchar('name', { length: 100 }).notNull(),
    accountType: varchar('account_type', { length: 30 }).notNull(), // waste | security | general | social
    openingBalance: numeric('opening_balance', { precision: 14, scale: 2 }).default('0.00').notNull(),
    isActive: boolean('is_active').default(true).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('cash_accounts_tenant_idx').on(t.tenantId)],
);

export const feeTypes = pgTable(
  'fee_types',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    cashAccountId: uuid('cash_account_id')
      .notNull()
      .references(() => cashAccounts.id),
    name: varchar('name', { length: 100 }).notNull(),
    amount: numeric('amount', { precision: 14, scale: 2 }).notNull(),
    frequency: varchar('frequency', { length: 20 }).default('monthly').notNull(), // monthly | weekly | yearly | one_time
    dueDay: smallint('due_day').default(10),
    isActive: boolean('is_active').default(true).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('fee_types_tenant_idx').on(t.tenantId)],
);

export const invoices = pgTable(
  'invoices',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    householdId: uuid('household_id')
      .notNull()
      .references(() => households.id),
    feeTypeId: uuid('fee_type_id')
      .notNull()
      .references(() => feeTypes.id),
    feeNameSnapshot: varchar('fee_name_snapshot', { length: 100 }).notNull(),
    periodLabel: varchar('period_label', { length: 40 }).notNull(),
    periodStart: date('period_start').notNull(),
    periodEnd: date('period_end').notNull(),
    dueDate: date('due_date').notNull(),
    amount: numeric('amount', { precision: 14, scale: 2 }).notNull(),
    paidAmount: numeric('paid_amount', { precision: 14, scale: 2 }).default('0.00').notNull(),
    status: varchar('status', { length: 20 }).default('unpaid').notNull(), // unpaid | partially_paid | paid | overdue | cancelled
    cancelReason: text('cancel_reason'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex('invoices_unique_period_uidx').on(
      t.tenantId,
      t.householdId,
      t.feeTypeId,
      t.periodStart,
      t.periodEnd,
    ),
    index('invoices_tenant_status_due_idx').on(t.tenantId, t.status, t.dueDate),
    index('invoices_tenant_household_period_idx').on(t.tenantId, t.householdId, t.periodStart),
  ],
);

export const payments = pgTable(
  'payments',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    householdId: uuid('household_id')
      .notNull()
      .references(() => households.id),
    amount: numeric('amount', { precision: 14, scale: 2 }).notNull(),
    channel: varchar('channel', { length: 30 }).notNull(), // cash | bank_transfer | qris_manual | other
    referenceNumber: varchar('reference_number', { length: 100 }),
    proofLabel: varchar('proof_label', { length: 150 }),
    proofDataUrl: text('proof_data_url'),
    status: varchar('status', { length: 20 }).default('pending').notNull(), // pending | verified | rejected | reversed
    paidAt: timestamp('paid_at', { withTimezone: true }).defaultNow().notNull(),
    recordedBy: uuid('recorded_by')
      .notNull()
      .references(() => users.id),
    verifiedBy: uuid('verified_by').references(() => users.id),
    verifiedAt: timestamp('verified_at', { withTimezone: true }),
    rejectionReason: text('rejection_reason'),
    reversalReason: text('reversal_reason'),
    idempotencyKey: varchar('idempotency_key', { length: 120 }),
    note: text('note'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex('payments_tenant_idempotency_uidx').on(t.tenantId, t.idempotencyKey),
    index('payments_tenant_paid_status_idx').on(t.tenantId, t.paidAt, t.status),
  ],
);

export const paymentAllocations = pgTable(
  'payment_allocations',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    paymentId: uuid('payment_id')
      .notNull()
      .references(() => payments.id, { onDelete: 'cascade' }),
    invoiceId: uuid('invoice_id')
      .notNull()
      .references(() => invoices.id),
    amount: numeric('amount', { precision: 14, scale: 2 }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index('payment_allocations_payment_idx').on(t.paymentId),
    index('payment_allocations_invoice_idx').on(t.invoiceId),
  ],
);

export const expenses = pgTable(
  'expenses',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    cashAccountId: uuid('cash_account_id')
      .references(() => cashAccounts.id),
    fundingSourceLabel: varchar('funding_source_label', { length: 120 }),
    category: varchar('category', { length: 80 }).notNull(),
    description: text('description').notNull(),
    amount: numeric('amount', { precision: 14, scale: 2 }).notNull(),
    expenseDate: date('expense_date').notNull(),
    proofLabel: varchar('proof_label', { length: 150 }),
    status: varchar('status', { length: 20 }).default('draft').notNull(), // draft | pending_approval | approved | rejected | posted | voided
    createdBy: uuid('created_by')
      .notNull()
      .references(() => users.id),
    approvedBy: uuid('approved_by').references(() => users.id),
    rejectionReason: text('rejection_reason'),
    voidReason: text('void_reason'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('expenses_tenant_status_idx').on(t.tenantId, t.status, t.expenseDate)],
);

export const ledgerEntries = pgTable(
  'ledger_entries',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    cashAccountId: uuid('cash_account_id')
      .notNull()
      .references(() => cashAccounts.id),
    entryType: varchar('entry_type', { length: 20 }).notNull(), // income | expense | reversal | opening_balance
    amount: numeric('amount', { precision: 14, scale: 2 }).notNull(),
    direction: smallint('direction').notNull(), // 1 | -1
    sourceType: varchar('source_type', { length: 30 }).notNull(), // payment | expense | manual_income | opening_balance | reversal
    sourceId: uuid('source_id'),
    description: text('description').notNull(),
    postedAt: timestamp('posted_at', { withTimezone: true }).defaultNow().notNull(),
    postedBy: uuid('posted_by')
      .notNull()
      .references(() => users.id),
    reversalOf: uuid('reversal_of'),
  },
  (t) => [index('ledger_tenant_account_posted_idx').on(t.tenantId, t.cashAccountId, t.postedAt)],
);

export const auditLogs = pgTable(
  'audit_logs',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id').references(() => tenants.id, { onDelete: 'cascade' }),
    actorUserId: uuid('actor_user_id').references(() => users.id),
    actorName: varchar('actor_name', { length: 150 }),
    action: varchar('action', { length: 100 }).notNull(),
    entityType: varchar('entity_type', { length: 80 }).notNull(),
    entityId: uuid('entity_id'),
    beforeData: jsonb('before_data'),
    afterData: jsonb('after_data'),
    reason: text('reason'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('audit_logs_tenant_created_idx').on(t.tenantId, t.createdAt)],
);

export const announcements = pgTable(
  'announcements',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    title: varchar('title', { length: 180 }).notNull(),
    body: text('body').notNull(),
    category: varchar('category', { length: 40 }).default('Umum').notNull(),
    visibility: varchar('visibility', { length: 20 }).default('residents').notNull(), // residents | public
    publishedAt: timestamp('published_at', { withTimezone: true }).defaultNow().notNull(),
    createdBy: uuid('created_by')
      .notNull()
      .references(() => users.id),
  },
  (t) => [index('announcements_tenant_pub_idx').on(t.tenantId, t.publishedAt)],
);

// ============================================================================
// RUKUNIN SIAGA — Hybrid Communication, Safety & Emergency Coordination Tables
// ============================================================================

export const siagaGroups = pgTable(
  'siaga_groups',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    name: varchar('name', { length: 120 }).notNull(),
    slug: varchar('slug', { length: 80 }).notNull(),
    groupType: varchar('group_type', { length: 30 }).default('neighborhood_rt').notNull(), // neighborhood_rt | ronda_security | emergency_response | custom
    description: text('description'),
    isDefault: boolean('is_default').default(false).notNull(),
    isActive: boolean('is_active').default(true).notNull(),
    pttMaxDurationSec: smallint('ptt_max_duration_sec').default(30).notNull(),
    sosEscalationSec: smallint('sos_escalation_sec').default(120).notNull(),
    bridgeEnabled: boolean('bridge_enabled').default(true).notNull(),
    e2eeMode: varchar('e2ee_mode', { length: 30 }).default('group_sender_key').notNull(),
    createdBy: uuid('created_by')
      .notNull()
      .references(() => users.id),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex('siaga_groups_tenant_slug_uidx').on(t.tenantId, t.slug),
    index('siaga_groups_tenant_active_idx').on(t.tenantId, t.isActive),
  ],
);

export const siagaGroupMembers = pgTable(
  'siaga_group_members',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    groupId: uuid('group_id')
      .notNull()
      .references(() => siagaGroups.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    membershipId: uuid('membership_id')
      .notNull()
      .references(() => memberships.id, { onDelete: 'cascade' }),
    groupRole: varchar('group_role', { length: 30 }).default('member').notNull(), // group_admin | coordinator | member | listener_only
    canPtt: boolean('can_ptt').default(true).notNull(),
    canSendSos: boolean('can_send_sos').default(true).notNull(),
    canShareLocation: boolean('can_share_location').default(true).notNull(),
    canActAsBridge: boolean('can_act_as_bridge').default(false).notNull(),
    canOverridePtt: boolean('can_override_ptt').default(false).notNull(),
    isMutedByAdmin: boolean('is_muted_by_admin').default(false).notNull(),
    status: varchar('status', { length: 20 }).default('active').notNull(), // active | muted | removed
    joinedAt: timestamp('joined_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex('siaga_group_members_tenant_group_user_uidx').on(t.tenantId, t.groupId, t.userId),
    index('siaga_group_members_tenant_user_status_idx').on(t.tenantId, t.userId, t.status),
  ],
);

export const siagaChannels = pgTable(
  'siaga_channels',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    groupId: uuid('group_id')
      .notNull()
      .references(() => siagaGroups.id, { onDelete: 'cascade' }),
    name: varchar('name', { length: 100 }).notNull(),
    channelCode: varchar('channel_code', { length: 50 }).notNull(),
    channelType: varchar('channel_type', { length: 30 }).default('ptt_voice').notNull(), // ptt_voice | emergency_override | text_only
    pttAdminOnly: boolean('ptt_admin_only').default(true).notNull(),
    priorityLevel: smallint('priority_level').default(1).notNull(),
    isActive: boolean('is_active').default(true).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex('siaga_channels_tenant_group_code_uidx').on(t.tenantId, t.groupId, t.channelCode),
    index('siaga_channels_tenant_group_idx').on(t.tenantId, t.groupId, t.isActive),
  ],
);

export const siagaDevices = pgTable(
  'siaga_devices',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    deviceUuid: varchar('device_uuid', { length: 128 }).notNull(),
    deviceName: varchar('device_name', { length: 120 }).notNull(),
    platform: varchar('platform', { length: 20 }).default('web_pwa').notNull(), // android | web_pwa
    osVersion: varchar('os_version', { length: 40 }),
    appVersion: varchar('app_version', { length: 30 }).default('1.0.0'),
    publicIdentityKey: text('public_identity_key').notNull(),
    publicSigningKey: text('public_signing_key').notNull(),
    fcmTokenEncrypted: text('fcm_token_encrypted'),
    supportsWifiDirect: boolean('supports_wifi_direct').default(false).notNull(),
    supportsBle: boolean('supports_ble').default(false).notNull(),
    supportsWifiAware: boolean('supports_wifi_aware').default(false).notNull(),
    batteryOptimizationExempt: boolean('battery_optimization_exempt').default(false).notNull(),
    trustStatus: varchar('trust_status', { length: 20 }).default('trusted').notNull(), // pending | trusted | revoked
    lastSeenAt: timestamp('last_seen_at', { withTimezone: true }).defaultNow(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex('siaga_devices_tenant_user_uuid_uidx').on(t.tenantId, t.userId, t.deviceUuid),
    index('siaga_devices_tenant_trust_idx').on(t.tenantId, t.trustStatus),
  ],
);

export const siagaSessions = pgTable(
  'siaga_sessions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    deviceId: uuid('device_id')
      .notNull()
      .references(() => siagaDevices.id, { onDelete: 'cascade' }),
    connectionMode: varchar('connection_mode', { length: 30 }).default('online_ws').notNull(), // online_ws | offline_wifi_direct | hybrid
    wsConnectionId: varchar('ws_connection_id', { length: 120 }),
    startedAt: timestamp('started_at', { withTimezone: true }).defaultNow().notNull(),
    lastHeartbeatAt: timestamp('last_heartbeat_at', { withTimezone: true }).defaultNow().notNull(),
    endedAt: timestamp('ended_at', { withTimezone: true }),
    isActive: boolean('is_active').default(true).notNull(),
  },
  (t) => [index('siaga_sessions_tenant_active_idx').on(t.tenantId, t.isActive, t.userId)],
);

export const siagaPttSessions = pgTable(
  'siaga_ptt_sessions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    groupId: uuid('group_id')
      .notNull()
      .references(() => siagaGroups.id, { onDelete: 'cascade' }),
    channelId: uuid('channel_id')
      .notNull()
      .references(() => siagaChannels.id, { onDelete: 'cascade' }),
    speakerUserId: uuid('speaker_user_id')
      .notNull()
      .references(() => users.id),
    speakerDeviceId: uuid('speaker_device_id').references(() => siagaDevices.id, {
      onDelete: 'set null',
    }),
    clientSessionId: uuid('client_session_id').notNull(),
    transportMode: varchar('transport_mode', { length: 30 }).default('sfu_online').notNull(), // sfu_online | wifi_direct_local | hybrid_bridge
    priority: varchar('priority', { length: 20 }).default('normal').notNull(), // normal | urgent | emergency
    startedAt: timestamp('started_at', { withTimezone: true }).defaultNow().notNull(),
    endedAt: timestamp('ended_at', { withTimezone: true }),
    durationMs: integer('duration_ms'),
    terminationReason: varchar('termination_reason', { length: 30 }), // released | max_duration | preempted_sos | timeout | disconnected
    recordingObjectKey: text('recording_object_key'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex('siaga_ptt_sessions_client_uidx').on(t.tenantId, t.clientSessionId),
    index('siaga_ptt_sessions_tenant_group_idx').on(t.tenantId, t.groupId, t.startedAt),
  ],
);

export const siagaMessages = pgTable(
  'siaga_messages',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    groupId: uuid('group_id').references(() => siagaGroups.id, { onDelete: 'cascade' }),
    channelId: uuid('channel_id').references(() => siagaChannels.id, { onDelete: 'set null' }),
    senderUserId: uuid('sender_user_id')
      .notNull()
      .references(() => users.id),
    senderDeviceId: uuid('sender_device_id').references(() => siagaDevices.id, {
      onDelete: 'set null',
    }),
    recipientUserId: uuid('recipient_user_id').references(() => users.id),
    clientMessageId: uuid('client_message_id').notNull(),
    messageType: varchar('message_type', { length: 30 }).default('text').notNull(), // text | location | sos_ref | system
    encryptionScheme: varchar('encryption_scheme', { length: 30 }).default('tls_server').notNull(),
    ciphertextPayload: text('ciphertext_payload').notNull(),
    senderSignature: text('sender_signature').default('web_session_verified').notNull(),
    metadataJson: jsonb('metadata_json'),
    originMode: varchar('origin_mode', { length: 30 }).default('online').notNull(), // online | wifi_direct | bridge_relay
    hopCount: smallint('hop_count').default(0).notNull(),
    ttlExpiresAt: timestamp('ttl_expires_at', { withTimezone: true }),
    originCreatedAt: timestamp('origin_created_at', { withTimezone: true }).defaultNow().notNull(),
    serverReceivedAt: timestamp('server_received_at', { withTimezone: true }).defaultNow().notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex('siaga_messages_tenant_client_uidx').on(t.tenantId, t.senderUserId, t.clientMessageId),
    index('siaga_messages_tenant_group_time_idx').on(t.tenantId, t.groupId, t.originCreatedAt),
  ],
);

export const siagaMessageReceipts = pgTable(
  'siaga_message_receipts',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    messageId: uuid('message_id')
      .notNull()
      .references(() => siagaMessages.id, { onDelete: 'cascade' }),
    recipientUserId: uuid('recipient_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    recipientDeviceId: uuid('recipient_device_id').references(() => siagaDevices.id, {
      onDelete: 'set null',
    }),
    status: varchar('status', { length: 20 }).default('delivered').notNull(), // queued | sent | delivered | read
    deliveredAt: timestamp('delivered_at', { withTimezone: true }).defaultNow(),
    readAt: timestamp('read_at', { withTimezone: true }),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex('siaga_msg_receipts_tenant_msg_user_uidx').on(
      t.tenantId,
      t.messageId,
      t.recipientUserId,
    ),
  ],
);

export const siagaSosAlerts = pgTable(
  'siaga_sos_alerts',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    groupId: uuid('group_id')
      .notNull()
      .references(() => siagaGroups.id, { onDelete: 'cascade' }),
    senderUserId: uuid('sender_user_id')
      .notNull()
      .references(() => users.id),
    senderDeviceId: uuid('sender_device_id').references(() => siagaDevices.id, {
      onDelete: 'set null',
    }),
    clientSosId: uuid('client_sos_id').notNull(),
    emergencyType: varchar('emergency_type', { length: 30 }).notNull(), // fire | accident | crime_security | medical | disaster | other
    severity: varchar('severity', { length: 20 }).default('critical').notNull(), // high | critical
    title: varchar('title', { length: 160 }).notNull(),
    description: text('description'),
    latitude: numeric('latitude', { precision: 9, scale: 6 }),
    longitude: numeric('longitude', { precision: 9, scale: 6 }),
    accuracyMeters: integer('accuracy_meters'),
    locationFreshness: varchar('location_freshness', { length: 20 })
      .default('unavailable')
      .notNull(), // realtime | last_known | unavailable
    status: varchar('status', { length: 20 }).default('triggered').notNull(), // triggered | acknowledged | responding | resolved | false_alarm | cancelled
    escalationLevel: smallint('escalation_level').default(0).notNull(),
    nextEscalationAt: timestamp('next_escalation_at', { withTimezone: true }),
    originMode: varchar('origin_mode', { length: 30 }).default('online').notNull(), // online | wifi_direct | ble_beacon | bridge_relay
    hopCount: smallint('hop_count').default(0).notNull(),
    triggeredAt: timestamp('triggered_at', { withTimezone: true }).defaultNow().notNull(),
    acknowledgedAt: timestamp('acknowledged_at', { withTimezone: true }),
    resolvedAt: timestamp('resolved_at', { withTimezone: true }),
    resolvedByUserId: uuid('resolved_by_user_id').references(() => users.id),
    resolutionNote: text('resolution_note'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex('siaga_sos_alerts_client_uidx').on(t.tenantId, t.senderUserId, t.clientSosId),
    index('siaga_sos_alerts_tenant_status_idx').on(t.tenantId, t.status, t.triggeredAt),
  ],
);

export const siagaSosResponses = pgTable(
  'siaga_sos_responses',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    sosAlertId: uuid('sos_alert_id')
      .notNull()
      .references(() => siagaSosAlerts.id, { onDelete: 'cascade' }),
    responderUserId: uuid('responder_user_id')
      .notNull()
      .references(() => users.id),
    responderDeviceId: uuid('responder_device_id').references(() => siagaDevices.id, {
      onDelete: 'set null',
    }),
    responseType: varchar('response_type', { length: 30 }).notNull(), // ack | en_route | on_site | escalated | resolved | note
    etaMinutes: smallint('eta_minutes'),
    note: text('note'),
    respondedAt: timestamp('responded_at', { withTimezone: true }).defaultNow().notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('siaga_sos_responses_alert_idx').on(t.tenantId, t.sosAlertId, t.respondedAt)],
);

export const siagaLocationShares = pgTable(
  'siaga_location_shares',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    groupId: uuid('group_id')
      .notNull()
      .references(() => siagaGroups.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    deviceId: uuid('device_id').references(() => siagaDevices.id, { onDelete: 'set null' }),
    shareMode: varchar('share_mode', { length: 30 }).default('timed_live').notNull(), // off | sos_only | timed_live | patrol_shift
    precisionLevel: varchar('precision_level', { length: 30 }).default('exact').notNull(), // exact | approximate_100m
    isActive: boolean('is_active').default(true).notNull(),
    startedAt: timestamp('started_at', { withTimezone: true }).defaultNow().notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    stoppedAt: timestamp('stopped_at', { withTimezone: true }),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('siaga_loc_shares_tenant_group_idx').on(t.tenantId, t.groupId, t.isActive)],
);

export const siagaLocationUpdates = pgTable(
  'siaga_location_updates',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    locationShareId: uuid('location_share_id')
      .notNull()
      .references(() => siagaLocationShares.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    deviceId: uuid('device_id').references(() => siagaDevices.id, { onDelete: 'set null' }),
    latitude: numeric('latitude', { precision: 9, scale: 6 }).notNull(),
    longitude: numeric('longitude', { precision: 9, scale: 6 }).notNull(),
    accuracyMeters: integer('accuracy_meters'),
    freshnessState: varchar('freshness_state', { length: 20 }).default('realtime').notNull(), // realtime | last_known | expired
    recordedAt: timestamp('recorded_at', { withTimezone: true }).defaultNow().notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    receivedAt: timestamp('received_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('siaga_loc_updates_tenant_user_idx').on(t.tenantId, t.userId, t.recordedAt)],
);

export const siagaMemberStatus = pgTable(
  'siaga_member_status',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    lastDeviceId: uuid('last_device_id').references(() => siagaDevices.id, { onDelete: 'set null' }),
    safetyStatus: varchar('safety_status', { length: 20 }).default('unknown').notNull(), // safe | need_help | injured | unknown | offline
    statusNote: varchar('status_note', { length: 255 }),
    relatedSosId: uuid('related_sos_id').references(() => siagaSosAlerts.id, {
      onDelete: 'set null',
    }),
    clientUpdatedAt: timestamp('client_updated_at', { withTimezone: true }).defaultNow().notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    serverUpdatedAt: timestamp('server_updated_at', { withTimezone: true }).defaultNow().notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex('siaga_member_status_tenant_user_uidx').on(t.tenantId, t.userId),
    index('siaga_member_status_tenant_state_idx').on(t.tenantId, t.safetyStatus, t.expiresAt),
  ],
);

export const siagaBridgeNodes = pgTable(
  'siaga_bridge_nodes',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    deviceId: uuid('device_id')
      .notNull()
      .references(() => siagaDevices.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    isBridgeEnabled: boolean('is_bridge_enabled').default(false).notNull(),
    bridgeMode: varchar('bridge_mode', { length: 30 }).default('online_gateway').notNull(), // online_gateway | offline_store_forward | dual
    batterySaverPolicy: varchar('battery_saver_policy', { length: 30 })
      .default('above_30_pct')
      .notNull(), // always_on_charging | above_30_pct | above_50_pct | manual_only
    maxHopLimit: smallint('max_hop_limit').default(2).notNull(),
    maxQueueMb: smallint('max_queue_mb').default(10).notNull(),
    currentHealthStatus: varchar('current_health_status', { length: 20 })
      .default('standby')
      .notNull(), // active | standby | low_battery | paused | offline
    forwardedCount: integer('forwarded_count').default(0).notNull(),
    lastHeartbeatAt: timestamp('last_heartbeat_at', { withTimezone: true }),
    approvedBy: uuid('approved_by').references(() => users.id),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex('siaga_bridge_nodes_tenant_device_uidx').on(t.tenantId, t.deviceId),
    index('siaga_bridge_nodes_tenant_enabled_idx').on(
      t.tenantId,
      t.isBridgeEnabled,
      t.currentHealthStatus,
    ),
  ],
);

export const siagaRelayRoutes = pgTable(
  'siaga_relay_routes',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    bridgeNodeId: uuid('bridge_node_id')
      .notNull()
      .references(() => siagaBridgeNodes.id, { onDelete: 'cascade' }),
    sourceDeviceId: uuid('source_device_id')
      .notNull()
      .references(() => siagaDevices.id, { onDelete: 'cascade' }),
    targetScope: varchar('target_scope', { length: 30 }).notNull(), // tenant_server | group_cluster | device_peer
    targetId: varchar('target_id', { length: 100 }).notNull(),
    transportType: varchar('transport_type', { length: 30 }).notNull(), // wifi_direct | ble_gatt | nearby_cluster | cellular_uplink
    hopCount: smallint('hop_count').default(1).notNull(),
    rssiDbm: smallint('rssi_dbm'),
    estimatedLatencyMs: integer('estimated_latency_ms'),
    isActive: boolean('is_active').default(true).notNull(),
    lastVerifiedAt: timestamp('last_verified_at', { withTimezone: true }).defaultNow().notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  },
  (t) => [index('siaga_relay_routes_tenant_bridge_idx').on(t.tenantId, t.bridgeNodeId, t.isActive)],
);

export const siagaRelayEnvelopes = pgTable(
  'siaga_relay_envelopes',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    envelopeId: uuid('envelope_id').notNull(),
    originDeviceId: uuid('origin_device_id')
      .notNull()
      .references(() => siagaDevices.id, { onDelete: 'cascade' }),
    lastBridgeNodeId: uuid('last_bridge_node_id').references(() => siagaBridgeNodes.id, {
      onDelete: 'set null',
    }),
    payloadType: varchar('payload_type', { length: 30 }).notNull(), // sos | chat | location | status
    hopCount: smallint('hop_count').default(1).notNull(),
    maxHops: smallint('max_hops').default(2).notNull(),
    ttlExpiresAt: timestamp('ttl_expires_at', { withTimezone: true }).notNull(),
    signatureValid: boolean('signature_valid').default(true).notNull(),
    receivedAt: timestamp('received_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex('siaga_relay_envelopes_tenant_env_uidx').on(t.tenantId, t.envelopeId),
    index('siaga_relay_envelopes_tenant_time_idx').on(t.tenantId, t.receivedAt),
  ],
);

export const siagaSyncQueue = pgTable(
  'siaga_sync_queue',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    targetUserId: uuid('target_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    targetDeviceId: uuid('target_device_id')
      .notNull()
      .references(() => siagaDevices.id, { onDelete: 'cascade' }),
    entityType: varchar('entity_type', { length: 30 }).notNull(), // message | sos_alert | sos_response | member_status
    entityId: uuid('entity_id').notNull(),
    payloadJson: jsonb('payload_json').notNull(),
    status: varchar('status', { length: 20 }).default('pending').notNull(), // pending | dispatched | acked | expired
    retryCount: smallint('retry_count').default(0).notNull(),
    nextRetryAt: timestamp('next_retry_at', { withTimezone: true }).defaultNow().notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    ackedAt: timestamp('acked_at', { withTimezone: true }),
  },
  (t) => [
    index('siaga_sync_queue_target_idx').on(t.tenantId, t.targetDeviceId, t.status, t.nextRetryAt),
  ],
);

export const siagaAuditLogs = pgTable(
  'siaga_audit_logs',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    actorUserId: uuid('actor_user_id').references(() => users.id, { onDelete: 'set null' }),
    actorDeviceId: uuid('actor_device_id').references(() => siagaDevices.id, {
      onDelete: 'set null',
    }),
    action: varchar('action', { length: 100 }).notNull(),
    entityType: varchar('entity_type', { length: 60 }).notNull(),
    entityId: uuid('entity_id'),
    metadataJson: jsonb('metadata_json'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('siaga_audit_logs_tenant_created_idx').on(t.tenantId, t.createdAt)],
);

export const communityNews = pgTable(
  'community_news',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    authorUserId: uuid('author_user_id').references(() => users.id, { onDelete: 'set null' }),
    title: varchar('title', { length: 180 }).notNull(),
    slug: varchar('slug', { length: 200 }).notNull().unique(),
    category: varchar('category', { length: 60 }).default('Kegiatan Warga').notNull(),
    summary: text('summary').notNull(),
    content: text('content').notNull(),
    coverImageUrl: text('cover_image_url'),
    galleryImageUrls: jsonb('gallery_image_urls').$type<string[]>().default([]).notNull(),
    location: varchar('location', { length: 140 }),
    eventDate: varchar('event_date', { length: 80 }),
    isPublished: boolean('is_published').default(true).notNull(),
    publishedAt: timestamp('published_at', { withTimezone: true }).defaultNow().notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index('community_news_published_idx').on(t.isPublished, t.publishedAt),
    index('community_news_tenant_idx').on(t.tenantId, t.createdAt),
  ],
);

export const rondaSchedules = pgTable(
  'ronda_schedules',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    dayOfWeek: smallint('day_of_week').notNull(), // 0 = Minggu .. 6 = Sabtu
    shiftName: varchar('shift_name', { length: 120 }).default('Ronda Malam').notNull(),
    startTime: varchar('start_time', { length: 10 }).default('22:00').notNull(),
    endTime: varchar('end_time', { length: 10 }).default('04:00').notNull(),
    postLocation: varchar('post_location', { length: 160 }).default('Pos Kamling Utama').notNull(),
    notes: text('notes'),
    isActive: boolean('is_active').default(true).notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [uniqueIndex('ronda_schedules_tenant_day_uidx').on(t.tenantId, t.dayOfWeek)],
);

export const rondaAssignments = pgTable(
  'ronda_assignments',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    scheduleId: uuid('schedule_id')
      .notNull()
      .references(() => rondaSchedules.id, { onDelete: 'cascade' }),
    residentId: uuid('resident_id')
      .notNull()
      .references(() => residents.id, { onDelete: 'cascade' }),
    isLeader: boolean('is_leader').default(false).notNull(),
    note: varchar('note', { length: 160 }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex('ronda_assignments_schedule_res_uidx').on(t.tenantId, t.scheduleId, t.residentId),
    index('ronda_assignments_tenant_idx').on(t.tenantId, t.scheduleId),
  ],
);

