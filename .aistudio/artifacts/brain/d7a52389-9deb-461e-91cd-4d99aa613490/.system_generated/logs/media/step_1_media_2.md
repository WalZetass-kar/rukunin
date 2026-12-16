# 09 — Roadmap and Acceptance Criteria

## 1. Urutan pengembangan

### Phase 0 — Validasi kebutuhan
- Wawancara beberapa ketua RT dan bendahara.
- Amati proses pencatatan iuran saat ini.
- Validasi aturan kas, jatuh tempo, pembayaran sebagian, approval, dan laporan.
- Buat prototype UI untuk diuji sebelum coding penuh.

**Output:** kebutuhan terkonfirmasi dan keputusan bisnis terdokumentasi.

### Phase 1 — Foundation
- Setup repository dan environment.
- Setup Next.js dan FastAPI.
- PostgreSQL, SQLAlchemy, Alembic.
- Authentication, membership, tenant context.
- Logging dan test baseline.

**Output:** pengurus dapat login dan data tenant terisolasi.

### Phase 2 — Operasional RT
- Profil RT.
- Rumah tangga dan warga.
- Invitation dan approval warga.
- Jenis iuran dan akun kas.

**Output:** pengurus dapat mengelola data dasar.

### Phase 3 — Keuangan MVP
- Generate invoice.
- Pencatatan dan verifikasi pembayaran.
- Ledger.
- Pengeluaran dan approval sederhana.
- Saldo dan laporan.
- Audit trail.

**Output:** satu RT dapat menjalankan pencatatan iuran dan kas dari awal hingga laporan.

### Phase 4 — PWA dan stabilisasi
- Manifest, service worker, ikon.
- Responsive UI.
- PDF/CSV export.
- Security tests, backup/restore, UAT.

**Output:** MVP siap pilot pada RT terbatas.

### Phase 5 — SaaS
- Platform admin.
- Paket dan subscription.
- Billing langganan.
- Tenant lifecycle dan dukungan.
- Monitoring penggunaan.

### Phase 6 — Integrasi
- WhatsApp notification provider.
- Web push.
- Payment gateway.
- Rekonsiliasi pembayaran otomatis.
- Dukungan RW/multi-RT.

## 2. Definition of Done

Sebuah fitur dinyatakan selesai jika:
- business rules terdokumentasi;
- validasi frontend dan backend tersedia;
- permission diperiksa di backend;
- tenant isolation diperiksa;
- loading, empty, error, dan success states tersedia;
- automated tests untuk skenario utama lulus;
- UI responsif;
- audit log ditambahkan jika aksi sensitif;
- dokumentasi API diperbarui.

## 3. Acceptance criteria MVP

### Tenant isolation
- User tenant A tidak dapat membaca data tenant B dengan mengganti UUID di URL.
- User tenant A tidak dapat membuat pembayaran untuk invoice tenant B.
- Query list, detail, export, dan file access semuanya tenant-scoped.

### Invoice
- Generate periode yang sama dua kali tidak membuat invoice duplikat.
- Perubahan tarif baru tidak mengubah invoice lama.
- Invoice dapat difilter berdasarkan periode dan status.

### Payment
- Pembayaran yang belum diverifikasi tidak mengubah saldo kas final.
- Pembayaran terverifikasi memperbarui invoice dan ledger dalam satu transaksi database.
- Request duplikat dengan idempotency key yang sama tidak membuat pembayaran ganda.
- Reversal membuat jejak koreksi dan tidak menghapus riwayat awal.

### Expense
- Pengeluaran yang menunggu approval belum mengurangi saldo.
- Pengeluaran yang diposting menghasilkan ledger entry.
- Pengeluaran yang dibatalkan memiliki alasan dan audit log.

### Reports
- Saldo laporan cocok dengan penjumlahan ledger.
- Filter periode bekerja.
- Data pribadi tidak muncul di laporan publik.

### PWA
- Layout dapat digunakan pada ponsel.
- App dapat di-install pada browser yang mendukung.
- Aksi finansial memerlukan koneksi server.

## 4. Risiko dan mitigasi

| Risiko | Mitigasi |
|---|---|
| Pengurus enggan mengubah kebiasaan | Onboarding sederhana dan input manual tetap tersedia |
| Data awal tidak rapi | Import dengan preview, validasi, dan error report |
| Kesalahan pencatatan uang | Approval, audit log, reversal |
| Kebocoran data antar-RT | Tenant context, RLS, automated isolation tests |
| Pengguna tidak memiliki email | Login berbasis nomor telepon dengan verifikasi |
| Biaya operasional membesar | Modular monolith, monitoring, batas penggunaan |
| Payment gateway sulit direkonsiliasi | Mulai dari pencatatan manual, integrasi setelah alur stabil |

## 5. Paket SaaS — hipotesis awal

Harga berikut hanya hipotesis untuk uji pasar, bukan harga final:
- Free: uji coba dengan batas jumlah rumah tangga.
- Basic: fitur inti dan laporan.
- Pro: notifikasi dan fitur pengurus tambahan.
- Premium: multi-RT/RW, integrasi, dan dukungan prioritas.

Validasi willingness-to-pay sebelum menetapkan nominal.
