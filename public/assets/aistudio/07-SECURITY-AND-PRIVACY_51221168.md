# 07 — Security and Privacy

## 1. Prinsip

- Least privilege: pengguna hanya mendapat akses minimum.
- Defense in depth: validasi di frontend bukan pengganti validasi backend.
- Tenant isolation: semua data tenant harus terisolasi.
- Data minimization: jangan mengumpulkan NIK atau data sensitif jika tidak diperlukan.
- Auditability: perubahan penting dapat ditelusuri.

## 2. Kontrol wajib

### Authentication
- Hash password dengan Argon2id atau bcrypt.
- Rate limit login dan reset password.
- Token access berumur pendek.
- Refresh token dapat dicabut.
- Jangan menyimpan token sensitif di localStorage jika arsitektur cookie HttpOnly dapat digunakan.
- Cookie auth harus memakai `HttpOnly`, `Secure`, dan `SameSite` yang sesuai.

### Authorization
- Periksa permission pada setiap endpoint.
- Periksa membership aktif dan tenant context.
- Jangan percaya `role`, `user_id`, atau `tenant_id` dari client.
- Uji akses lintas role dan lintas tenant.

### Invitation
- Token acak kuat dan disimpan dalam bentuk hash.
- Masa berlaku dan jumlah penggunaan terbatas.
- Token dapat dicabut.
- Endpoint validasi di-rate-limit.
- Tenant ditentukan dari token undangan yang valid.

### Upload
- Allowlist MIME type dan ekstensi.
- Batas ukuran file.
- Nama file/object key dibuat server.
- Simpan di bucket privat.
- Gunakan signed URL berumur pendek.
- Jangan mengeksekusi file upload.

### Financial data
- Nominal `NUMERIC`.
- Database transaction untuk posting pembayaran dan pengeluaran.
- Idempotency untuk mencegah transaksi ganda.
- Ledger immutable setelah posting.
- Koreksi menggunakan reversal.
- Approval untuk aksi sensitif sesuai kebijakan tenant.

## 3. Audit log

Minimal catat:
- login penting dan kegagalan login yang relevan;
- perubahan role/membership;
- perubahan data rumah tangga;
- pembuatan dan pembatalan invoice;
- pencatatan, verifikasi, penolakan, dan reversal pembayaran;
- pembuatan, approval, posting, dan reversal pengeluaran;
- perubahan konfigurasi kas dan iuran.

Jangan memasukkan password, token, OTP, atau data rahasia ke log.

## 4. Privasi warga

- Warga hanya dapat melihat data pribadinya dan tagihan rumah tangga yang terhubung.
- Petugas hanya melihat data yang diperlukan untuk pekerjaannya.
- Laporan publik berupa agregat, tanpa nomor telepon atau rincian identitas.
- Pengurus diberi penjelasan mengenai tanggung jawab menjaga data.
- Sediakan proses koreksi data dan penonaktifan akun.
- Tetapkan kebijakan retensi dan penghapusan data sesuai kebutuhan hukum dan operasional.

## 5. Backup dan pemulihan

- Backup database otomatis harian sebagai baseline.
- Backup terenkripsi dan disimpan terpisah dari server utama.
- Tetapkan target RPO/RTO sesuai kemampuan operasional.
- Uji restore berkala; backup yang belum pernah diuji belum dapat dianggap andal.
- Batasi akses backup hanya untuk operator yang berwenang.

## 6. Checklist sebelum produksi

- [ ] HTTPS aktif.
- [ ] Secret tidak masuk Git.
- [ ] CORS dibatasi.
- [ ] Rate limit auth aktif.
- [ ] Tenant isolation tests lulus.
- [ ] Permission tests lulus.
- [ ] Upload validation aktif.
- [ ] Database backup dan restore diuji.
- [ ] Audit log untuk aksi keuangan aktif.
- [ ] Error response tidak membocorkan stack trace.
- [ ] Dependency vulnerability scan dilakukan.
