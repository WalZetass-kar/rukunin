# Rukunin — Project Documentation

**Tagline:** Lingkungan Tertata, Warga Sejahtera.  
**Product:** SaaS administrasi dan keuangan RT/RW dengan pendekatan multi-tenant dan Progressive Web App (PWA).

## Isi dokumentasi

| Dokumen | Isi |
|---|---|
| `01-PRD.md` | Product Requirements Document, tujuan, pengguna, ruang lingkup, kebutuhan fungsional dan nonfungsional |
| `02-SYSTEM-ARCHITECTURE.md` | Arsitektur sistem, komponen, alur komunikasi, deployment, multi-tenancy |
| `03-DATABASE-DESIGN.md` | Model data PostgreSQL, tabel, relasi, indeks, aturan integritas |
| `04-API-SPECIFICATION.md` | Konvensi API dan endpoint awal |
| `05-USER-FLOWS.md` | Alur pengurus, warga, pembayaran, dan onboarding RT |
| `06-UI-UX-GUIDELINES.md` | Design system, navigasi, halaman utama, responsivitas |
| `07-SECURITY-AND-PRIVACY.md` | Keamanan, otorisasi, privasi, audit trail, backup |
| `08-PWA-AND-OFFLINE.md` | Instalasi PWA, cache, offline behavior, notifikasi |
| `09-ROADMAP-AND-ACCEPTANCE.md` | Tahapan implementasi, prioritas, acceptance criteria |
| `10-DEPLOYMENT-AND-DEVOPS.md` | Lingkungan pengembangan, CI/CD, deployment dan observability |

## Ringkasan keputusan awal

- Frontend: **Next.js + TypeScript**
- Backend: **FastAPI + Python**
- Database: **PostgreSQL**
- ORM/migrations: **SQLAlchemy 2 + Alembic**
- Validasi backend: **Pydantic**
- UI: **Tailwind CSS + shadcn/ui**
- Charts: **Recharts**
- PWA: **Web App Manifest + Service Worker**
- Deployment awal: **Vercel untuk frontend**, **Ubuntu VPS + Docker + Nginx untuk API dan PostgreSQL**.
- Arsitektur: satu aplikasi SaaS multi-tenant; setiap RT/RW memiliki ruang data terisolasi.
- Model tagihan: default per rumah tangga, bukan per anggota keluarga.
- Catatan keuangan: transaksi yang sudah tercatat tidak dihapus permanen; koreksi dilakukan melalui void/reversal dengan jejak audit.

> Dokumen ini adalah baseline rancangan. Detail operasional seperti harga paket, aturan denda, siklus tagihan, dan metode pembayaran perlu dikonfirmasi bersama calon pengguna sebelum produksi.
