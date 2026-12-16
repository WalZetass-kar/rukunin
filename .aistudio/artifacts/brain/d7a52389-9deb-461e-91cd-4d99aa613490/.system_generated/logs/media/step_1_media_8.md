# 03 — Database Design

## 1. Prinsip desain

- PostgreSQL sebagai relational database.
- Primary key UUID.
- Timestamp disimpan dalam UTC; UI menampilkan zona `Asia/Jakarta`.
- Nominal uang memakai `NUMERIC`, bukan `FLOAT`.
- Tabel domain tenant memiliki `tenant_id`.
- Gunakan soft delete hanya untuk data master yang memang dapat dinonaktifkan. Jangan menghapus ledger keuangan.
- Tambahkan `created_at`, `updated_at`, dan `created_by` sesuai kebutuhan audit.

## 2. Entitas inti

```mermaid
erDiagram
    USERS ||--o{ MEMBERSHIPS : has
    TENANTS ||--o{ MEMBERSHIPS : contains
    TENANTS ||--o{ HOUSEHOLDS : owns
    HOUSEHOLDS ||--o{ RESIDENTS : contains
    TENANTS ||--o{ INVITATIONS : creates
    TENANTS ||--o{ FEE_TYPES : configures
    FEE_TYPES ||--o{ INVOICES : generates
    HOUSEHOLDS ||--o{ INVOICES : receives
    INVOICES ||--o{ PAYMENT_ALLOCATIONS : settled_by
    PAYMENTS ||--o{ PAYMENT_ALLOCATIONS : allocates
    TENANTS ||--o{ CASH_ACCOUNTS : owns
    CASH_ACCOUNTS ||--o{ LEDGER_ENTRIES : records
    PAYMENTS ||--o{ LEDGER_ENTRIES : posts
    EXPENSES ||--o{ LEDGER_ENTRIES : posts
```

## 3. Tabel utama

### `users`
- `id UUID PK`
- `phone VARCHAR(20) UNIQUE NOT NULL`
- `password_hash TEXT NOT NULL`
- `full_name VARCHAR(150) NOT NULL`
- `is_platform_admin BOOLEAN DEFAULT FALSE`
- `is_active BOOLEAN DEFAULT TRUE`
- `created_at TIMESTAMPTZ`

### `tenants`
Satu tenant mewakili satu RT pada MVP. Dukungan RW/multi-RT dapat ditambahkan dengan relasi organisasi pada tahap berikutnya.
- `id UUID PK`
- `name VARCHAR(150) NOT NULL`
- `tenant_code VARCHAR(40) UNIQUE`
- `address TEXT`
- `province/city/district/village` sesuai kebutuhan
- `timezone VARCHAR(60) DEFAULT 'Asia/Jakarta'`
- `status VARCHAR(20)` — `pending`, `active`, `suspended`
- `created_at TIMESTAMPTZ`

### `memberships`
- `id UUID PK`
- `tenant_id UUID FK`
- `user_id UUID FK`
- `role VARCHAR(30)`
- `status VARCHAR(20)` — `pending`, `active`, `revoked`
- `joined_at TIMESTAMPTZ`
- Unique: `(tenant_id, user_id)`

### `households`
- `id UUID PK`
- `tenant_id UUID FK`
- `house_code VARCHAR(50) NOT NULL`
- `address_detail TEXT`
- `occupancy_status VARCHAR(20)` — `occupied`, `vacant`, `inactive`
- `primary_resident_id UUID NULL`
- Unique: `(tenant_id, house_code)`

### `residents`
- `id UUID PK`
- `tenant_id UUID FK`
- `household_id UUID FK`
- `user_id UUID NULL FK`
- `full_name VARCHAR(150) NOT NULL`
- `phone VARCHAR(20) NULL`
- `relationship VARCHAR(40) NULL`
- `is_primary_payer BOOLEAN DEFAULT FALSE`
- `status VARCHAR(20)` — `active`, `moved`, `inactive`
- `created_at TIMESTAMPTZ`

### `invitations`
- `id UUID PK`
- `tenant_id UUID FK`
- `household_id UUID NULL FK`
- `token_hash TEXT UNIQUE NOT NULL`
- `purpose VARCHAR(30)` — `resident_join`, `staff_join`
- `max_uses INT DEFAULT 1`
- `used_count INT DEFAULT 0`
- `expires_at TIMESTAMPTZ`
- `created_by UUID FK users`
- `revoked_at TIMESTAMPTZ NULL`

### `cash_accounts`
- `id UUID PK`
- `tenant_id UUID FK`
- `name VARCHAR(100)` — contoh Kas Sampah, Kas Ronda
- `account_type VARCHAR(30)` — `waste`, `security`, `general`, `social`
- `opening_balance NUMERIC(14,2) DEFAULT 0`
- `is_active BOOLEAN DEFAULT TRUE`

### `fee_types`
- `id UUID PK`
- `tenant_id UUID FK`
- `cash_account_id UUID FK`
- `name VARCHAR(100)`
- `amount NUMERIC(14,2) NOT NULL`
- `frequency VARCHAR(20)` — `monthly`, `weekly`, `yearly`, `one_time`
- `due_day SMALLINT NULL`
- `is_active BOOLEAN DEFAULT TRUE`

### `invoices`
- `id UUID PK`
- `tenant_id UUID FK`
- `household_id UUID FK`
- `fee_type_id UUID FK`
- `period_start DATE`
- `period_end DATE`
- `due_date DATE`
- `amount NUMERIC(14,2) NOT NULL`
- `paid_amount NUMERIC(14,2) DEFAULT 0`
- `status VARCHAR(20)`
- Unique: `(tenant_id, household_id, fee_type_id, period_start, period_end)`

### `payments`
- `id UUID PK`
- `tenant_id UUID FK`
- `household_id UUID FK`
- `amount NUMERIC(14,2) NOT NULL`
- `channel VARCHAR(30)` — `cash`, `bank_transfer`, `qris_manual`, `other`
- `reference_number VARCHAR(100) NULL`
- `status VARCHAR(20)` — `pending`, `verified`, `rejected`, `reversed`
- `paid_at TIMESTAMPTZ`
- `recorded_by UUID FK users`
- `verified_by UUID NULL FK users`
- `note TEXT`

### `payment_allocations`
- `id UUID PK`
- `tenant_id UUID FK`
- `payment_id UUID FK`
- `invoice_id UUID FK`
- `amount NUMERIC(14,2) NOT NULL`
- Unique/constraint memastikan alokasi tidak melebihi nilai pembayaran atau sisa tagihan.

### `expenses`
- `id UUID PK`
- `tenant_id UUID FK`
- `cash_account_id UUID FK`
- `category VARCHAR(80)`
- `description TEXT NOT NULL`
- `amount NUMERIC(14,2) NOT NULL`
- `expense_date DATE NOT NULL`
- `status VARCHAR(20)` — `draft`, `pending_approval`, `approved`, `rejected`, `posted`, `voided`
- `created_by UUID FK users`
- `approved_by UUID NULL FK users`

### `ledger_entries`
- `id UUID PK`
- `tenant_id UUID FK`
- `cash_account_id UUID FK`
- `entry_type VARCHAR(20)` — `income`, `expense`, `reversal`, `opening_balance`
- `amount NUMERIC(14,2) NOT NULL CHECK (amount > 0)`
- `direction SMALLINT NOT NULL` — `1` pemasukan, `-1` pengeluaran
- `source_type VARCHAR(30)`
- `source_id UUID`
- `description TEXT`
- `posted_at TIMESTAMPTZ`
- `posted_by UUID FK users`
- `reversal_of UUID NULL FK ledger_entries`

### `audit_logs`
- `id UUID PK`
- `tenant_id UUID NULL`
- `actor_user_id UUID NULL`
- `action VARCHAR(100)`
- `entity_type VARCHAR(80)`
- `entity_id UUID NULL`
- `before_data JSONB NULL`
- `after_data JSONB NULL`
- `reason TEXT NULL`
- `ip_hash TEXT NULL`
- `created_at TIMESTAMPTZ`

### `announcements`
- `id UUID PK`
- `tenant_id UUID FK`
- `title VARCHAR(180)`
- `body TEXT`
- `visibility VARCHAR(20)` — `residents`, `public`
- `published_at TIMESTAMPTZ NULL`
- `created_by UUID FK users`

## 4. Tabel SaaS tahap berikutnya

### `plans`
- `id UUID PK`
- `name`
- `price_monthly NUMERIC(14,2)`
- `limits JSONB`
- `features JSONB`
- `is_active BOOLEAN`

### `tenant_subscriptions`
- `id UUID PK`
- `tenant_id UUID FK`
- `plan_id UUID FK`
- `status VARCHAR(20)`
- `starts_at TIMESTAMPTZ`
- `ends_at TIMESTAMPTZ`
- `provider_reference VARCHAR(150) NULL`

## 5. Indeks yang disarankan

- `memberships(user_id, status)`
- `memberships(tenant_id, role, status)`
- `households(tenant_id, house_code)`
- `residents(tenant_id, household_id)`
- `invoices(tenant_id, status, due_date)`
- `invoices(tenant_id, household_id, period_start)`
- `payments(tenant_id, paid_at, status)`
- `ledger_entries(tenant_id, cash_account_id, posted_at)`
- `audit_logs(tenant_id, created_at)`

## 6. Constraint dan validasi

- `amount > 0` untuk pembayaran, pengeluaran, dan ledger.
- `paid_amount >= 0 AND paid_amount <= amount` untuk invoice.
- Semua relasi antar entitas tenant harus divalidasi agar tidak menghubungkan data dari tenant berbeda.
- Gunakan composite foreign key yang menyertakan `tenant_id` pada relasi penting bila sesuai.
- Idempotency key untuk endpoint pencatatan pembayaran.
- Unique constraint mencegah invoice periode yang sama dibuat dua kali.

## 7. Catatan implementasi

Skema ini adalah logical baseline, bukan migration siap produksi. Sebelum membuat migration, finalisasi aturan pembayaran sebagian, denda, pembatalan invoice, approval pengeluaran, serta apakah satu tenant dapat memiliki beberapa rekening kas untuk satu kategori.
