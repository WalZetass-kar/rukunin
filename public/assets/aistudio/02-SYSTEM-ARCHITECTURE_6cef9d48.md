# 02 — System Architecture

## 1. Arsitektur tingkat tinggi

Rukunin menggunakan arsitektur modular monolith pada tahap awal. Ini lebih sederhana untuk dikembangkan dan dioperasikan daripada microservices, tetapi batas modul dibuat jelas agar dapat dipisah jika skala dan kebutuhan benar-benar menuntutnya.

```mermaid
flowchart TD
    U[Warga / Pengurus] --> PWA[Next.js PWA]
    PWA -->|HTTPS JSON API| API[FastAPI]
    API --> AUTH[Auth & RBAC]
    API --> TENANT[Tenant Context]
    API --> MOD[Domain Modules]
    MOD --> DB[(PostgreSQL)]
    MOD --> FILES[Object Storage]
    API --> JOBS[Background Jobs]
    JOBS --> MSG[Email / WhatsApp / Push Provider]
    API --> OBS[Logs & Monitoring]
```

## 2. Komponen teknologi

| Lapisan | Teknologi | Tanggung jawab |
|---|---|---|
| Web/PWA | Next.js + TypeScript | UI, routing, SSR/CSR sesuai kebutuhan, manifest |
| UI system | Tailwind CSS + shadcn/ui | Komponen dan konsistensi visual |
| API | FastAPI | Business logic, validasi, otorisasi |
| Schema | Pydantic | Validasi request/response |
| ORM | SQLAlchemy 2 | Akses database |
| Migration | Alembic | Perubahan skema terkontrol |
| Database | PostgreSQL | Data transaksi dan administrasi |
| Background jobs | RQ/Celery + Redis (opsional) | Pengingat dan pekerjaan terjadwal |
| File storage | S3-compatible storage | Bukti pembayaran dan pengeluaran |
| Charts | Recharts | Visualisasi laporan |
| Deployment | Docker + Nginx | Menjalankan API dan layanan pendukung |

## 3. Gaya arsitektur backend

Gunakan modular monolith dengan pemisahan lapisan:

```text
backend/
  app/
    main.py
    core/
      config.py
      security.py
      permissions.py
      tenant_context.py
      database.py
    modules/
      auth/
      tenants/
      memberships/
      households/
      residents/
      invitations/
      fees/
      invoices/
      payments/
      ledger/
      expenses/
      reports/
      announcements/
      audit/
    common/
      exceptions.py
      pagination.py
      dependencies.py
  migrations/
  tests/
```

Setiap modul sebaiknya memiliki `router.py`, `schemas.py`, `models.py`, `service.py`, dan `repository.py` bila kompleksitasnya membutuhkan.

## 4. Multi-tenancy

Model awal: shared database, shared schema, dengan `tenant_id` pada setiap tabel domain tenant.

Persyaratan:
- Semua query tenant-scoped wajib menyertakan tenant context dari token/session yang tervalidasi.
- Jangan menerima tenant ID dari body request sebagai sumber otoritatif.
- Membership menentukan akses pengguna ke tenant.
- Unique constraint dan foreign key harus mempertimbangkan tenant.
- Terapkan PostgreSQL Row-Level Security (RLS) sebagai lapisan pertahanan tambahan setelah mekanisme aplikasi stabil.
- Uji akses lintas tenant secara otomatis.

Untuk tabel global seperti `users`, `plans`, dan `platform_subscriptions`, tenant ID mungkin tidak berlaku.

## 5. Autentikasi dan otorisasi

- Access token berumur pendek.
- Refresh token dikelola secara aman dan dapat dicabut.
- Password di-hash menggunakan Argon2id atau bcrypt dengan konfigurasi kuat.
- Role disimpan dalam membership, bukan atribut global user.
- Setiap aksi sensitif diperiksa di backend.
- Frontend menyembunyikan tombol sesuai role hanya untuk UX; itu bukan pengganti otorisasi backend.

Role awal:
- `platform_super_admin`
- `rt_chair`
- `treasurer`
- `staff`
- `resident`

Izin perlu berbasis permission agar role dapat dikembangkan tanpa menulis banyak kondisi khusus.

## 6. Alur request

1. Client mengirim request HTTPS dengan token.
2. Middleware/dependency memvalidasi token.
3. Backend memuat user dan membership aktif.
4. Backend membentuk tenant context dari membership yang dipilih dan tervalidasi.
5. Service memeriksa permission.
6. Repository menjalankan query dengan tenant scope.
7. Perubahan keuangan dijalankan dalam database transaction.
8. Audit log ditulis dalam transaksi yang sama untuk aksi kritis.
9. API mengembalikan response dengan bentuk konsisten.

## 7. Integritas keuangan

- Gunakan tabel ledger sebagai sumber kebenaran.
- Simpan nominal sebagai `NUMERIC(14,2)` atau skala yang disepakati.
- Gunakan transaksi database untuk pembayaran, alokasi, perubahan status invoice, dan ledger.
- Cegah pembayaran ganda menggunakan idempotency key atau external reference unik.
- Jangan menghitung saldo dari cache sebagai satu-satunya sumber kebenaran.
- Jangan mengubah saldo langsung melalui form admin.

## 8. File dan dokumen

Bukti pembayaran dan pengeluaran disimpan di object storage privat. Database hanya menyimpan metadata, object key, ukuran, MIME type, uploader, dan relasi transaksi.

Gunakan signed URL berumur pendek untuk akses file. Validasi tipe file dan ukuran di server. Jangan mempercayai ekstensi file dari client.

## 9. Keputusan deployment

Tahap awal:
- Frontend Next.js: Vercel atau VPS.
- FastAPI: Docker container di Ubuntu VPS.
- PostgreSQL: managed database atau VPS terpisah dengan backup.
- Nginx: reverse proxy dan TLS.
- Object storage: S3-compatible.
- Redis/background worker hanya saat fitur terjadwal mulai dibutuhkan.

Jangan menaruh database produksi tanpa backup di container ephemeral.
