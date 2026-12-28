# RuangRT — Administrasi, Keuangan & Siaga Warga RT/RW

Platform manajemen lingkungan RT/RW berbasis web (React + Express + PostgreSQL) dan aplikasi Android native (`RUKUNIN-ANDROID`).

## Menjalankan Secara Lokal

Prasyarat: Node.js & PostgreSQL.

1. Salin `.env.example` menjadi `.env` dan sesuaikan koneksi PostgreSQL serta `AUTH_SECRET`.
2. Pasang dependensi:
   ```bash
   npm install
   ```
3. Push skema database & jalankan server pengembangan:
   ```bash
   npm run db:push
   npm run dev
   ```
4. Build produksi:
   ```bash
   npm run build
   npm start
   ```
