# 05 — User Flows

## 1. Onboarding RT

```mermaid
flowchart TD
    A[Pengurus membuka Rukunin] --> B[Daftar akun pengurus]
    B --> C[Isi profil RT]
    C --> D[Verifikasi kontak]
    D --> E[Tenant dibuat dengan status pending]
    E --> F[Atur jenis kas dan iuran]
    F --> G[Tambah data rumah dan warga]
    G --> H[Undang bendahara/petugas]
    H --> I[Mulai operasional]
```

Catatan: proses aktivasi tenant dapat dibuat otomatis atau memerlukan pemeriksaan platform, sesuai kebijakan bisnis.

## 2. Pendaftaran warga melalui undangan

1. Pengurus memilih rumah tangga atau membuat undangan umum.
2. Sistem membuat token acak yang kuat.
3. Database menyimpan hash token, bukan token asli.
4. Pengurus membagikan tautan atau QR.
5. Warga membuka tautan, memasukkan nama, nomor telepon, dan password.
6. Server memvalidasi token, masa berlaku, tujuan, dan batas penggunaan.
7. Warga mengirim permintaan bergabung.
8. Pengurus memeriksa kecocokan dengan data rumah tangga.
9. Setelah disetujui, membership dibuat dan akun dihubungkan dengan rumah tangga.
10. Warga dapat melihat tagihan rumah tangganya.

Jangan meminta warga mengetik atau memilih `tenant_id` secara manual.

## 3. Pembuatan tagihan

1. Bendahara membuka menu Iuran.
2. Memilih jenis iuran dan periode.
3. Sistem mengambil rumah tangga aktif yang memenuhi aturan.
4. Sistem memeriksa unique key untuk mencegah tagihan ganda.
5. Invoice dibuat dengan nominal dan tanggal jatuh tempo yang tersimpan sebagai snapshot.
6. Warga dapat melihat tagihan pada akun masing-masing.

Perubahan nominal jenis iuran tidak boleh mengubah invoice lama secara otomatis.

## 4. Pembayaran manual

1. Warga menyerahkan pembayaran kepada petugas atau melakukan transfer.
2. Petugas/bendahara mencatat pembayaran dan bukti bila ada.
3. Jika perlu verifikasi, pembayaran berstatus `pending`.
4. Bendahara memeriksa nominal, referensi, dan bukti.
5. Setelah diverifikasi, backend membuat alokasi pembayaran.
6. Backend memperbarui status invoice dan membuat ledger entry dalam satu database transaction.
7. Audit log menyimpan pelaku dan waktu verifikasi.
8. Warga dapat melihat status pembayaran.

## 5. Pengeluaran

1. Bendahara membuat draft pengeluaran.
2. Mengisi akun kas, kategori, deskripsi, nominal, tanggal, dan bukti.
3. Jika melewati aturan approval, status menjadi `pending_approval`.
4. Ketua RT menyetujui atau menolak.
5. Pengeluaran yang disetujui diposting ke ledger.
6. Saldo akun kas berubah berdasarkan ledger.
7. Warga melihatnya jika laporan telah dipublikasikan.

## 6. Warga tanpa smartphone

Pengurus tetap dapat mencatat warga dan pembayaran secara manual. Akun digital bukan syarat agar rumah tangga masuk ke sistem administrasi RT.

## 7. Rumah tangga dengan beberapa anggota

- Tagihan default ditujukan ke rumah tangga.
- Satu anggota dapat menjadi penanggung jawab pembayaran.
- Anggota keluarga lain tidak otomatis mendapat tagihan terpisah.
- Pengurus dapat mengubah penanggung jawab dengan audit log.
