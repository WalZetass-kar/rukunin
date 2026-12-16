# 06 — Application Screen Specification

Dokumen ini merinci seluruh layar pada **Rukunin Android Native** beserta hak akses, komponen data, state lifecycle (`Loading`, `Content`, `Empty`, `Error`, `Offline`), serta alur navigasi.

---

## 1. Struktur Navigasi Utama (Role-Based)

Setelah login berhasil, `SessionRouter` di `:app` memeriksa `memberships` aktif dari `GET /api/v1/auth/me`:

| Kondisi Pengguna | Rute Awal | Struktur Bottom Navigation (Max 5 Tab) |
|---|---|---|
| Belum punya membership aktif | `OnboardingGraph` | Tanpa bottom bar (`Gabung Kode Undangan`, `Buat Demo RT`, `Menunggu Persetujuan`) |
| `resident` | `ResidentGraph` | 1. **Beranda** · 2. **Tagihan** · 3. **Siaga** · 4. **Info** · 5. **Profil** |
| `rt_chair`, `treasurer`, `staff` | `StaffGraph` | 1. **Dashboard** · 2. **Warga** · 3. **Keuangan** · 4. **Siaga** · 5. **Lainnya** |

> Tab **Siaga** membuka ringkasan status Siaga + pintasan instan ke 4 sub-layar utama (`Walkie-Talkie PTT`, `SOS & Riwayat`, `Chat & Peta`, `Status & Bridge`) tanpa menumpuk terlalu banyak tab di level root.

---

## 2. Modul A — Authentication & Onboarding (`:feature:authentication`, `:feature:onboarding`)

| Layar | Fitur & Komponen | Aksi Backend / Lokal |
|---|---|---|
| **SplashScreen** | Memverifikasi token tersimpan di EncryptedDataStore + Android Keystore; jika valid lanjut ke Home (atau tampilkan mode offline jika jaringan mati tapi sesi & cache masih aktif). | Lokal Vault + `GET /auth/me` saat online |
| **OnboardingScreen** | 3 slide ringkas pengenalan administrasi RT transparan & Rukunin Siaga (hanya saat pertama install). | Lokal `DataStore` flag |
| **LoginScreen** | Form Email & Kata Sandi, tombol Login Google/Firebase (opsional bila aktif di environment), tombol **Masuk Demo (Ketua RT / Warga)** khusus flavor `dev`/`staging` (`BuildConfig.ALLOW_DEMO_LOGIN`), link ke Register & Lupa Sandi `[PROPOSED]`. | `POST /auth/login`, `POST /auth/demo-login` |
| **RegisterScreen** | Nama lengkap, email, nomor HP opsional, kata sandi (min 6 karakter). | `POST /auth/register` |
| **OtpVerificationScreen** `[PROPOSED]` | Input OTP 6 digit bila backend mengaktifkan verifikasi OTP di masa depan. | `PROPOSED /auth/otp/verify` |
| **ForgotPasswordScreen** `[PROPOSED]` | Input email pemulihan kata sandi; sebelum endpoint tersedia menampilkan arahan hubungi pengurus/admin. | `PROPOSED /auth/password/forgot` |
| **TenantJoinOnboardingScreen** | Input Kode Undangan (`POST /invitations/validate`), isi nomor rumah/catatan, kirim `POST /join-requests`, atau buat RT baru (`POST /tenants`). | `POST /invitations/validate`, `POST /join-requests`, `POST /tenants` |
| **DeviceRegistrationSheet** | Dipicu kontekstual saat pengguna membuka tab **Rukunin Siaga** pertama kali: membangkitkan pasangan kunci Ed25519/X25519 di Keystore & mendaftarkan kapabilitas radio (`supportsWifiDirect`, `supportsBle`). | `POST /siaga/devices/register` |

---

## 3. Modul B — Dashboard (`:feature:dashboard`)

### 3.1 Dashboard Warga (`role == resident`)
- **Ringkasan Rumah Tangga:** Nomor rumah (`Blok B-02`), nama warga tertaut.
- **Kartu Tagihan Aktif:** Total tagihan belum lunas (`outstanding`), daftar item iuran jatuh tempo, tombol CTA langsung **Bayar Sekarang**.
- **Status Pembayaran Terakhir:** Menampilkan status `pending` / `verified` / `rejected` (+ alasan penolakan bila ada).
- **Kartu Cepat Rukunin Siaga:** Status konektivitas saat ini (`Online` / `Lokal` / `Offline`), status keselamatan saya, tombol cepat **Buka Walkie-Talkie**, dan **SOS Darurat**.
- **Transparansi Kas RT & Pengumuman:** Total saldo kas agregat lingkungan, saldo per jenis kas, dan 3 pengumuman terbaru.

### 3.2 Dashboard Pengurus (`role == rt_chair | staff`)
- **KPI Grid:** Jumlah warga & rumah tangga, Total Pemasukan, Total Pengeluaran, Saldo Kas Total, Tagihan Tertunggak.
- **Aksi Prioritas:** Badge jumlah **Pembayaran Menunggu Verifikasi** (`pending`), **Join Request Menunggu Persetujuan** (`rt_chair`), dan **Pengeluaran Menunggu Approval**.
- **Kartu Rukunin Siaga Khusus di Dashboard:** Menampilkan jumlah anggota online, jumlah SOS aktif (banner merah bila > 0), status node Bridge, serta tombol bulat cepat ke PTT & SOS.
- **Aktivitas & Transaksi Terbaru:** 5 mutasi buku kas terkini + ringkasan laporan bulan berjalan.

### 3.3 Dashboard Bendahara (`role == treasurer`)
- Fokus vertikal pada **Saldo per Jenis Kas** (`Kebersihan`, `Keamanan`, `Kas Umum`, `Sosial`), antrean **Verifikasi Pembayaran** (dengan preview bukti foto QRIS/transfer), pemasukan vs pengeluaran bulan ini, serta tombol cepat **Catat Pengeluaran / Pemasukan**.

---

## 4. Modul C — Resident & Household Management (`:feature:residents`, `:feature:household`)

| Layar | Hak Akses | Spesifikasi Fungsional |
|---|---|---|
| **HouseholdListScreen** | `rt_chair`, `treasurer`, `staff` | Daftar rumah terurut `houseCode`, pencarian real-time (kode rumah / nama warga), filter status hunian (`occupied`, `vacant`, `inactive`) & status tunggakan, menampilkan nominal tunggakan per rumah. |
| **HouseholdDetailScreen** | `rt_chair`, `treasurer`, `staff` | Info alamat rumah, daftar warga anggota keluarga (`residents`), status pembayar utama (`isPrimaryPayer`), tambah warga ke rumah (`POST /residents`), edit rumah. |
| **AddEditResidentSheet** | `rt_chair`, `treasurer`, `staff` | Form nama lengkap, telepon, hubungan keluarga (`Kepala Keluarga`, `Istri`, `Anak`, dll), status (`active`/`moved`/`inactive`), serta tautan opsional ke akun user. |
| **MyHouseholdScreen** | `resident` | Read-only daftar anggota keluarga di rumah sendiri dari `/resident/portal` (privasi ketat: warga tidak dapat melihat data warga rumah lain). |

---

## 5. Modul D — Billing & Payment (`:feature:billing`, `:feature:payment`)

| Layar | Hak Akses | Spesifikasi Fungsional |
|---|---|---|
| **InvoiceListScreen** | Pengurus: semua rumah · Warga: rumah sendiri | Tab status (`Semua`, `Belum Lunas`, `Terlambat`, `Lunas`, `Dibatalkan`), pencarian rumah/jenis iuran, banner peringatan jatuh tempo. |
| **GenerateInvoiceSheet** | `rt_chair`, `treasurer` | Memilih jenis iuran (`feeTypes`), label periode (`Desember 2026`), tanggal mulai, akhir, jatuh tempo -> `POST /invoices/generate`. |
| **InvoiceDetailScreen** | Pengurus & Warga pemilik rumah | Rincian nominal, `paidAmount`, sisa tagihan, histori alokasi pembayaran; pengurus dapat membatalkan tagihan dengan alasan wajib (`POST /invoices/:id/cancel`). |
| **PayInvoiceScreen (Warga)** | `resident` | Memilih satu/banyak tagihan (mendukung pembayaran parsial jika `allowPartialPayments = true`), memilih metode: **QRIS RT** (menampilkan gambar `qrisImageUrl`, label merchant `qrisLabel`, tombol simpan/salin referensi), **Transfer Bank** (`bankAccountInfo`), atau **Tunai**. |
| **ProofUploaderComponent** | `resident`, Pengurus | Mengambil foto dari kamera/galeri, melakukan resize & kompresi JPEG otomatis di bawah batas backend **750 KB** menjadi `proofDataUrl`, preview sebelum kirim, plus `Idempotency-Key` UUID per submit. *Tidak pernah menganggap tagihan langsung lunas setelah menekan Kirim!* |
| **PaymentVerificationScreen** | `rt_chair`, `treasurer` | Antrean pembayaran `pending` dengan thumbnail/zoom foto bukti (`proofDataUrl`), tombol **Verifikasi** (`POST /payments/:id/verify`), **Tolak** dengan alasan (`POST /payments/:id/reject`), serta aksi **Reversal** (`POST /payments/:id/reverse`) untuk pembayaran yang sudah terverifikasi bila terjadi kesalahan input. |

---

## 6. Modul E — Financial Management & Reports (`:feature:finance`, `:feature:reports`)

| Layar | Hak Akses | Spesifikasi Fungsional |
|---|---|---|
| **FinanceOverviewScreen** | `rt_chair`, `treasurer`, `staff` | Daftar `cashAccounts` dan saldo saat ini (`GET /ledger/balances`), akses cepat Catat Pemasukan Manual, Catat Pengeluaran, Buku Kas, Laporan. |
| **CashLedgerScreen** | `rt_chair`, `treasurer`, `staff` | Buku kas immutable (`GET /ledger/entries`), filter per jenis kas & tipe (`income`, `expense`, `reversal`, `opening_balance`), indikator arah `+ / -` dan pembuat entri. |
| **ExpenseFormAndApprovalScreen** | Buat: `rt_chair`, `treasurer`, `staff` · Approve/Void: `rt_chair`, `treasurer` | Input kas sumber, kategori, deskripsi, nominal, tanggal, label bukti; menampilkan peringatan bila nominal >= `expenseApprovalThreshold` sehingga memerlukan persetujuan Ketua RT / Bendahara sebelum memotong saldo buku kas. |
| **FinancialReportScreen** | `rt_chair`, `treasurer`, `staff` (+ ringkasan agregat untuk `resident`) | Ringkasan bulanan pemasukan, pengeluaran, tunggakan, grafik batang/garis sederhana bebas clutter, tombol **Unduh CSV** (`GET /reports/export`), dan tombol **Ekspor PDF** (render dokumen cetak bersih hitam-putih presisi via Android `PdfDocument` API lokal dari data terverifikasi atau endpoint `PROPOSED /reports/export?format=pdf`). |

---

## 7. Modul F — Announcements, Profile & Settings (`:feature:announcements`, `:feature:profile`, `:feature:settings`)

- **AnnouncementListScreen & CreateAnnouncementSheet:** Daftar pengumuman dengan kategori & tanggal publikasi; Ketua RT / Bendahara dapat menerbitkan pengumuman baru (`POST /announcements`).
- **ProfileScreen:** Ubah nama & nomor telepon (`PATCH /resident/profile` / user profile), daftar RT tempat pengguna terdaftar beserta perpindahan RT aktif (`X-Tenant-Id`), dan Logout / Hapus Sesi Perangkat.
- **SettingsScreen (`rt_chair` / `treasurer`):**
  - Pengaturan Profil RT & kebijakan cicilan/batas persetujuan (`PATCH /tenant`).
  - **Pengaturan QRIS & Rekening Bank** (`PATCH /tenant/payment-settings`): unggah gambar QRIS DANA/QRIS Bisnis (kompresi aman <= 750 KB), label QRIS, dan teks rekening bank.
  - **Kelola Jenis Iuran** (`feeTypes`), **Undangan Warga** (max 100 penggunaan per kode, `POST /invitations`), **Persetujuan Permintaan Bergabung** (`join-requests`), **Manajemen Role Pengurus** (`PATCH /memberships/:id/role`), dan **Audit Log** (`GET /audit-logs`).
- **Perangkat & Keamanan Saya:** Daftar `siagaDevices`, status kepercayaan, opsi cabut perangkat hilang (`POST /siaga/devices/:id/revoke`), pengaturan notifikasi, dan manajemen izin sistem secara kontekstual.

---

## 8. Modul G — Rukunin Siaga (`:feature-siaga:*`)

| Layar | Spesifikasi Antarmuka & Kontrol |
|---|---|
| **SiagaDashboardScreen** | Header status konektivitas (`Online`, `Wi-Fi Direct`, `Bridge`, `Offline`), Kartu Status Keselamatan Saya (3 tombol cepat: `Aman`, `Butuh Bantuan`, `Terluka`), Banner Merah SOS Aktif (jika ada insiden terbuka), grid ringkas status warga, akses tombol bulat besar ke **Walkie-Talkie** dan **SOS**. |
| **PttWalkieTalkieScreen** | Pemilih Grup & Kanal PTT (`CH-UTAMA`, `CH-RONDA`, `CH-SOS`), indikator status jaringan & kualitas koneksi, panel status pembicara aktif (*idle* / *RX oleh siapa* / *TX sisa detik*), **tombol PTT bulat besar tekan-tahan** (`136.dp+`), tombol **Lock/Mute Speaker**, **Toggle Prioritas Darurat** (bila `canOverridePtt`), dan banner peringatan apabila `isMutedByAdmin = true` atau grup `listener_only`. |
| **SosTriggerAndIncidentScreen** | Pilihan kategori (`Kebakaran`, `Kecelakaan`, `Keamanan/Kriminal`, `Medis`, `Bencana`, `Lainnya`), preview lokasi GPS saat ini + badge `Real-time / Terakhir Diketahui / Lokasi Tidak Tersedia`, kontrol **Tahan 1,5 Detik untuk Kirim SOS**, daftar riwayat SOS lengkap dengan tombol **ACK**, **Saya Menuju Lokasi (`en_route`)**, **Sudah di Lokasi (`on_site`)**, **Eskalasi**, dan **Selesaikan / Batalkan**. |
| **SiagaChatScreen** | Percakapan grup (dan privat jika diizinkan), bubble dengan label pengirim & timestamp presisi, status pesan (`Antrean Lokal`, `Terkirim`, `Diterima`, `Dibaca`), indikator asal (`Online` / `Wi-Fi Direct` / `Bridge Relay`), serta aksi lampirkan lokasi atau rujukan SOS. |
| **SiagaLocationScreen** | Peta/daftar lokasi anggota aktif beserta badge akurasi (`±12m`) & kesegaran (`realtime`, `last_known`, `expired`), pemilih durasi berbagi (`15 menit`, `1 jam`, `Shift Ronda 4 jam`), serta tombol **Hentikan Berbagi Lokasi** berwarna mencolok yang selalu terlihat saat sesi aktif. |
| **MemberSafetyStatusScreen** | Daftar status seluruh anggota grup (`Aman`, `Butuh Bantuan`, `Terluka`, `Belum Melapor`, `Basi/Stale`) dengan filter cepat `Butuh Perhatian`. |
| **SiagaBridgeAndPeersScreen** | Switch aktifkan Node Bridge (untuk anggota berizin `canActAsBridge`), pengaturan kebijakan baterai (`Hanya saat mengisi daya`, `>30%`, `>50%`, `Manual`), daftar peer BLE/Wi-Fi Direct terdekat, status grup GO/Client, jumlah amplop antrean store-and-forward (`forwardedCount`), dan diagnosa 1-hop/relay. |
| **SiagaGroupManagementScreen** | Daftar grup, anggota & role (`group_admin`, `coordinator`, `member`, `listener_only`), saklar izin per anggota (`canPtt`, `canSendSos`, `canShareLocation`, `canActAsBridge`, `isMutedByAdmin`), serta daftar perangkat terpercaya. |
