# 10 — Deployment and DevOps

## 1. Repository layout

```text
rukunin/
  apps/
    web/                 # Next.js PWA
    api/                 # FastAPI
  infra/
    docker/
    nginx/
  docs/
  .github/
    workflows/
  README.md
```

Monorepo memudahkan sinkronisasi dokumentasi, frontend, dan backend. Pemisahan repository dapat dilakukan bila tim dan pipeline sudah membutuhkan.

## 2. Environment

Development:
- Frontend: `localhost:3000`
- API: `localhost:8000`
- PostgreSQL: `localhost:5432`
- Redis (opsional): `localhost:6379`

Production:
- Domain web: `app.<domain>`
- API: `api.<domain>`
- HTTPS untuk semua akses.
- Database tidak diekspos langsung ke internet.

## 3. Environment variables

Contoh nama variabel, bukan nilai rahasia:

```env
# API
APP_ENV=production
APP_SECRET_KEY=
DATABASE_URL=
ACCESS_TOKEN_EXPIRE_MINUTES=
REFRESH_TOKEN_SECRET=
CORS_ORIGINS=
STORAGE_ENDPOINT=
STORAGE_BUCKET=
STORAGE_ACCESS_KEY=
STORAGE_SECRET_KEY=

# Web
NEXT_PUBLIC_API_BASE_URL=
```

Jangan menyimpan file `.env` produksi di Git. Gunakan secret manager atau environment secrets dari platform deployment.

## 4. Docker services

Tahap awal dapat menggunakan:
- `api`
- `web` jika tidak memakai Vercel
- `postgres` hanya jika database dikelola sendiri
- `nginx`
- `redis` dan `worker` saat background jobs dibutuhkan

Gunakan Docker volumes untuk data persisten. Jangan mengandalkan container filesystem untuk database atau upload.

## 5. CI pipeline

Pada setiap pull request:
1. Install dependencies.
2. Lint frontend/backend.
3. Type check frontend.
4. Run unit tests.
5. Run API integration tests dengan database sementara.
6. Build frontend dan backend image.
7. Jalankan migration check.
8. Dependency/security scan.

Deployment production hanya dari branch/release yang disetujui.

## 6. Database migration

- Migration dibuat melalui Alembic.
- Review migration sebelum production.
- Backup sebelum migration berisiko.
- Hindari migration destruktif dalam satu langkah.
- Uji migration pada salinan data staging.
- Siapkan rollback atau forward-fix plan.

## 7. Observability

Minimal:
- structured application logs;
- request ID;
- error monitoring;
- health endpoint;
- CPU/RAM/disk monitoring;
- database connection monitoring;
- alert untuk backup gagal;
- audit log terpisah dari log aplikasi umum.

Jangan log token, password, OTP, atau isi dokumen sensitif.

## 8. Backup baseline

- Backup PostgreSQL otomatis harian.
- Simpan salinan terenkripsi di lokasi terpisah.
- Retensi disesuaikan biaya dan kebutuhan.
- Uji restore secara berkala.
- Catat siapa yang dapat mengakses backup.

## 9. Go-live checklist

- [ ] Domain dan DNS benar.
- [ ] HTTPS valid.
- [ ] Environment production terpisah dari staging.
- [ ] Database tidak terbuka untuk publik.
- [ ] Migration production berhasil.
- [ ] Backup dan restore diuji.
- [ ] CORS dan rate limit benar.
- [ ] Error monitoring aktif.
- [ ] Tenant isolation test lulus.
- [ ] Admin awal dibuat melalui prosedur aman.
- [ ] Kebijakan privasi dan syarat penggunaan tersedia.
- [ ] Pengurus pilot sudah mendapat panduan penggunaan.
