# 01 — Product Requirements Document (PRD)

## 1. Ringkasan produk

Rukunin adalah aplikasi SaaS untuk membantu pengurus RT/RW mengelola administrasi warga dan keuangan lingkungan secara digital. Fokus MVP adalah pendataan rumah tangga, tagihan iuran, pencatatan pembayaran, pengeluaran, dan laporan yang transparan.

Rukunin bukan aplikasi yang hanya mencatat uang sampah dan ronda. Struktur produk disiapkan agar dapat berkembang menjadi sistem administrasi lingkungan yang lebih luas.

## 2. Masalah yang ingin diselesaikan

1. Pencatatan iuran masih tersebar di buku, spreadsheet, atau percakapan.
2. Pengurus sulit mengetahui siapa yang sudah dan belum membayar.
3. Rekap kas bulanan memerlukan pekerjaan manual.
4. Bukti transaksi dan alasan pengeluaran tidak tersimpan secara terstruktur.
5. Warga sulit memperoleh informasi keuangan yang relevan dan dapat dipertanggungjawabkan.
6. Pergantian pengurus berisiko membuat riwayat administrasi hilang.

## 3. Tujuan produk

- Memusatkan data warga dan rumah tangga.
- Membuat tagihan iuran berkala dan mencatat pembayaran.
- Memisahkan saldo setiap jenis kas.
- Mencatat pemasukan dan pengeluaran dengan bukti.
- Menyediakan laporan yang mudah dipahami.
- Menjaga riwayat perubahan data dan transaksi.
- Memungkinkan satu platform melayani banyak RT/RW tanpa kebocoran data.

## 4. Bukan tujuan MVP

- Menggantikan seluruh sistem pemerintahan atau layanan kependudukan resmi.
- Menyimpan NIK atau dokumen sensitif tanpa kebutuhan dan dasar yang jelas.
- Menyediakan akuntansi perusahaan yang kompleks.
- Menjalankan payment gateway otomatis sebelum rekonsiliasi dan keamanan dasar siap.
- Menyediakan aplikasi native Android/iOS terpisah pada tahap pertama.

## 5. Persona dan peran

### 5.1 Super Admin Platform
Mengelola tenant, status langganan, paket, dukungan, dan konfigurasi platform. Tidak boleh membuka data pribadi tenant tanpa alasan operasional yang sah dan tercatat.

### 5.2 Ketua RT / Admin RT
Mengatur profil lingkungan, pengurus, jenis iuran, data rumah tangga, persetujuan tertentu, dan laporan.

### 5.3 Bendahara
Membuat tagihan, mencatat pembayaran, mengelola pemasukan/pengeluaran, dan menyiapkan laporan keuangan.

### 5.4 Petugas
Membantu pendataan dan penagihan sesuai izin yang diberikan. Tidak otomatis memiliki akses untuk mengubah konfigurasi atau menghapus data.

### 5.5 Warga
Melihat tagihan rumah tangganya, riwayat pembayaran, pengumuman, dan laporan publik yang dibagikan pengurus.

## 6. Ruang lingkup MVP

### Modul A — Autentikasi dan onboarding
- Login menggunakan nomor telepon dan kata sandi.
- Pembuatan tenant oleh pengurus.
- Undangan warga menggunakan tautan/kode/QR yang dibuat pengurus.
- Persetujuan permintaan akun oleh pengurus.
- Reset kata sandi dengan proses verifikasi yang aman.
- Tidak mewajibkan email pada MVP.

### Modul B — Profil RT/RW
- Nama lingkungan, alamat umum, kode wilayah internal, logo opsional.
- Pengaturan periode administrasi.
- Pengaturan mata uang Rupiah.
- Pengaturan zona waktu `Asia/Jakarta`.

### Modul C — Rumah tangga dan warga
- Data rumah: nomor rumah/blok, alamat ringkas, status hunian.
- Data warga: nama, nomor telepon opsional, status akun.
- Hubungan anggota keluarga dengan rumah tangga.
- Satu akun dapat ditetapkan sebagai penanggung jawab tagihan rumah.
- Impor data CSV sebagai fitur lanjutan MVP; validasi sebelum penyimpanan.

### Modul D — Jenis iuran dan tagihan
- Jenis iuran yang dapat dikonfigurasi, misalnya sampah, ronda, kebersihan, sosial.
- Setiap jenis iuran terhubung ke rekening kas yang sesuai.
- Nominal, frekuensi, tanggal jatuh tempo, dan aturan aktif/nonaktif.
- Pembuatan tagihan per periode.
- Status: `unpaid`, `partially_paid`, `paid`, `overdue`, `cancelled`.
- Dukungan pembayaran sebagian bila diaktifkan pengurus.
- Hindari membuat tagihan ganda untuk rumah dan periode yang sama.

### Modul E — Pembayaran
- Bendahara/petugas mencatat pembayaran manual.
- Kanal pembayaran: tunai, transfer, QRIS/manual reference, lainnya.
- Bukti pembayaran dapat dilampirkan.
- Pembayaran harus dialokasikan ke satu atau lebih tagihan secara eksplisit.
- Status verifikasi: `pending`, `verified`, `rejected`.
- Pembayaran yang ditolak harus menyimpan alasan.

### Modul F — Kas, pemasukan, dan pengeluaran
- Buku kas terpisah berdasarkan kategori/jenis kas.
- Pemasukan dapat berasal dari pembayaran iuran atau pemasukan lain.
- Pengeluaran menyimpan tanggal, nominal, kategori, deskripsi, bukti, pencatat.
- Pengeluaran tertentu dapat memerlukan persetujuan ketua.
- Saldo dihitung dari ledger transaksi yang sah, bukan angka saldo yang diedit bebas.

### Modul G — Laporan
- Rekap per bulan/periode.
- Total pemasukan, pengeluaran, dan saldo per akun kas.
- Daftar tagihan lunas, belum lunas, dan terlambat.
- Ekspor PDF/CSV.
- Laporan publik hanya menampilkan data agregat yang telah disetujui, bukan data pribadi warga.

### Modul H — Audit log
- Catat siapa melakukan perubahan, kapan, entitas yang diubah, dan alasan.
- Transaksi keuangan tidak boleh dihapus permanen.
- Koreksi menggunakan pembatalan/reversal dan transaksi pengganti.

## 7. Kebutuhan fungsional

| ID | Kebutuhan | Prioritas |
|---|---|---|
| FR-001 | Pengguna dapat login dan logout | Must |
| FR-002 | Pengurus dapat membuat dan mengatur profil tenant | Must |
| FR-003 | Pengurus dapat mengundang warga | Must |
| FR-004 | Pengurus dapat menyetujui/menolak permintaan akun warga | Must |
| FR-005 | Pengurus dapat mengelola rumah tangga dan warga | Must |
| FR-006 | Bendahara dapat mengatur jenis iuran dan kas | Must |
| FR-007 | Sistem dapat membuat tagihan per periode tanpa duplikasi | Must |
| FR-008 | Bendahara dapat mencatat pembayaran | Must |
| FR-009 | Sistem memperbarui status tagihan berdasarkan alokasi pembayaran | Must |
| FR-010 | Bendahara dapat mencatat pemasukan/pengeluaran | Must |
| FR-011 | Sistem menyediakan ringkasan saldo per akun kas | Must |
| FR-012 | Pengurus dapat melihat dan mengekspor laporan | Must |
| FR-013 | Sistem mencatat audit log untuk aksi sensitif | Must |
| FR-014 | Warga dapat melihat tagihan dan riwayat miliknya | Must |
| FR-015 | Warga dapat melihat pengumuman | Should |
| FR-016 | Sistem menyediakan pengingat WhatsApp/push | Could |
| FR-017 | Sistem terintegrasi payment gateway | Later |
| FR-018 | Pengurus dapat mengelola beberapa RT dalam satu RW | Later |

## 8. Kebutuhan nonfungsional

- Keamanan: seluruh endpoint tenant-scoped harus memverifikasi membership dan role.
- Isolasi data: data satu tenant tidak boleh dapat dibaca atau diubah tenant lain.
- Kinerja: halaman daftar umum memakai pagination; hindari memuat seluruh warga sekaligus.
- Ketersediaan: backup database otomatis dan prosedur pemulihan diuji.
- Aksesibilitas: kontras teks memadai, label form jelas, navigasi keyboard dasar.
- Responsif: nyaman digunakan pada ponsel Android dan desktop.
- Auditabilitas: perubahan keuangan dapat ditelusuri.
- Privasi: kumpulkan data minimum yang diperlukan.

## 9. Aturan bisnis penting

1. Setiap rumah tangga berada pada satu tenant.
2. Tagihan iuran default dibuat untuk rumah tangga, bukan setiap anggota keluarga.
3. Satu rumah tangga dapat memiliki satu penanggung jawab akun utama.
4. Pengguna tidak dapat memilih `tenant_id` sendiri saat mendaftar.
5. `tenant_id` ditentukan server dari undangan yang valid atau proses onboarding pengurus.
6. Pembayaran harus memiliki alokasi yang jelas.
7. Nominal uang disimpan menggunakan tipe decimal/numeric, bukan floating point.
8. Transaksi terverifikasi tidak dihapus permanen.
9. Koreksi transaksi harus menghasilkan audit trail.
10. Saldo kas merupakan hasil perhitungan ledger yang tervalidasi.

## 10. Metrik keberhasilan

- Persentase rumah tangga yang berhasil dimasukkan.
- Persentase tagihan yang tercatat dan dibayar melalui sistem.
- Waktu yang dibutuhkan bendahara untuk membuat laporan bulanan.
- Jumlah transaksi tanpa bukti atau kategori yang belum lengkap.
- Jumlah kesalahan isolasi tenant: target nol.
- Retensi pengurus aktif per bulan.

## 11. Asumsi yang harus divalidasi

- Apakah tagihan dihitung per rumah, per orang, atau kombinasi?
- Apakah setiap RT memiliki lebih dari satu kas?
- Apakah warga boleh membayar sebagian?
- Siapa yang berwenang menyetujui pengeluaran?
- Apakah laporan dapat dilihat semua warga atau hanya setelah dipublikasikan?
- Apakah pengurus bersedia membayar langganan dan berapa kisaran yang masuk akal?
