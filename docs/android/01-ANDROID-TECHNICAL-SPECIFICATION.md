# 01 — Android Technical Specification

## 1. Ikhtisar Produk

**Rukunin Android Native** adalah klien mobile resmi berbahasa **Kotlin + Jetpack Compose** untuk platform SaaS administrasi, keuangan RT/RW, portal warga, serta modul komunikasi dan koordinasi keamanan **Rukunin Siaga** (online dan offline).

Aplikasi ini **bukan produk terpisah**, melainkan berbagi sumber kebenaran tunggal dengan aplikasi web Rukunin:
- Akun pengguna (`users`), organisasi RT/RW (`tenants`), keanggotaan & hak akses (`memberships`), data warga (`households`, `residents`), tagihan (`invoices`), pembayaran (`payments`), buku kas (`cash_accounts`, `ledger_entries`, `expenses`), dan pengumuman (`announcements`) yang sama.
- Modul **Rukunin Siaga** terhubung langsung ke 18 tabel `siaga_*` dan gateway `WSS /api/v1/siaga/ws`.

---

## 2. Target Platform, SDK, & Perangkat

| Parameter | Spesifikasi | Rasional Teknis |
|---|---|---|
| **Bahasa Utama** | Kotlin `2.0.21` | Dukungan resmi K2 compiler, Coroutines, Compose Multi-plugin, type safety |
| **UI Framework** | Jetpack Compose (Material 3, BOM `2024.12.01`) | UI deklaratif, state-driven, mendukung tampilan adaptif berbagai ukuran layar |
| **Arsitektur** | MVVM + Clean Architecture + UDF | Memisahkan UI, domain bisnis murni, dan lapisan data online/offline |
| **minSdk** | **26** (Android 8.0 Oreo) | Mendukung API modern `NotificationChannel`, `JobScheduler`/`WorkManager`, `WifiP2pManager`, serta mencakup >96% perangkat aktif warga di Indonesia |
| **targetSdk** | **35** (Android 15) | Memenuhi syarat rilis Google Play 2025/2026 serta mewajibkan deklarasi tipe Foreground Service dan runtime permission Wi-Fi/BLE modern |
| **compileSdk** | **35** (Android 15) | Mengakses API `NEARBY_WIFI_DEVICES`, `POST_NOTIFICATIONS`, dan edge-to-edge secara penuh |
| **JVM Target** | Java `17` | Standar AGP `8.7.x` dan Android Studio Ladybug+ |
| **Target Hardware Minimum** | RAM >= 2 GB, Storage bebas >= 150 MB, Wi-Fi + BLE | Realistis untuk ponsel warga kelas entry-level (`Rp 1–2 jutaan`) |

---

## 3. Matriks Pengguna & Hak Akses (RBAC)

Berdasarkan audit [src/middleware/auth.ts](../../src/middleware/auth.ts) dan [src/db/schema.ts](../../src/db/schema.ts), backend saat ini menerapkan **4 Tenant Role** dan **4 Siaga Group Role**. Peran *Super Admin* pada kebutuhan produk ditandai sebagai `PROPOSED` hingga backend menambahkan level platform-operator.

### 3.1 Tenant Role (Rukunin Core + Akses Global Tenant)

| Role (`memberships.role`) | Pemetaan Istilah Produk | Hak Akses Utama di Android |
|---|---|---|
| `rt_chair` | **Ketua RT** | Akses penuh manajemen RT: pengaturan RT, QRIS, undangan, approve join request, kelola role pengurus, warga/rumah, tagihan, verifikasi/reversal bayar, approve/void pengeluaran, buku kas, laporan, pengumuman, admin semua grup Siaga. |
| `treasurer` | **Bendahara** | Pengelolaan keuangan penuh: warga/rumah, akun kas, tarif iuran, generate/cancel tagihan, catat/verifikasi/reject/reverse pembayaran, catat/approve/reject/void pengeluaran, pemasukan manual, buku kas, laporan keuangan. |
| `staff` | **Pengurus / Petugas Ronda** | Operasional warga, catat bayar/pengeluaran draft, pengumuman; tidak bisa ubah pengaturan RT/QRIS/kelola role; di Siaga otomatis berperan `coordinator` dengan hak `canActAsBridge` & `canOverridePtt` pada grup default. |
| `resident` | **Warga** | Portal warga terisolasi: lihat profil & anggota rumah tangga sendiri, tagihan rumah sendiri, kirim bukti pembayaran transfer/QRIS (`pending` menunggu verifikasi bendahara), lihat pengumuman & ringkasan agregat kas RT transparan, akses fitur Siaga (PTT, SOS, Chat, Lokasi, Status) sesuai izin grup. |
| `super_admin` *(PROPOSED)* | **Super Admin** | Belum ada di `src/middleware/auth.ts`. Jika diaktifkan kelak: monitoring lintas-tenant, audit platform, provisioning RT baru. **Tidak boleh di-hardcode sebagai bypass lokal di APK.** |

### 3.2 Group Role (Rukunin Siaga — `siaga_group_members`)

| Role (`groupRole`) | `canPtt` | `canSendSos` | `canShareLocation` | `canActAsBridge` | `canOverridePtt` |
|---|---|---|---|---|---|
| `group_admin` | Ya | Ya | Ya | Opsional (Konfigurabel) | Ya |
| `coordinator` | Ya | Ya | Ya | Default `true` (`rt_chair`/`staff`) | Default `true` (`rt_chair`/`staff`) |
| `member` | Ya* | Ya* | Ya* | Opsional | `false` |
| `listener_only` | **`false`** | Ya* | Ya* | `false` | `false` |

*\*Selama tidak dibatasi oleh `isMutedByAdmin = true` dan flag per-anggota.*

---

## 4. Lingkup Fitur Aplikasi Android Native

### 4.1 Kelompok A — Administrasi & Keuangan RT/RW (Core)
1. **Autentikasi & Multi-Tenant:** Login email/sandi lokal (`POST /auth/login`), registrasi (`POST /auth/register`), validasi kode undangan & kirim permintaan bergabung (`POST /invitations/validate`, `POST /join-requests`), pemilihan lingkungan aktif (`X-Tenant-Id`), serta Firebase ID Token jika pengguna masuk via Google/Firebase web account. *(Forgot password, OTP, dan refresh token dicatat sebagai `PROPOSED API`)*.
2. **Dashboard adaptif role:**
   - **Warga:** Tagihan aktif rumah tangga, status verifikasi pembayaran terakhir, pengumuman RT terbaru, ringkasan kas transparan, dan kartu cepat **Rukunin Siaga** (status koneksi, status keselamatan, tombol SOS & PTT).
   - **Pengurus & Bendahara:** KPI saldo kas, pemasukan, pengeluaran, tunggakan, pembayaran menunggu verifikasi (`pending`), transaksi terbaru, serta akses cepat Rukunin Siaga.
3. **Warga & Rumah Tangga:** Daftar rumah (`households`), detail anggota (`residents`), tambah/edit data, pencarian & filter lokal, status hunian.
4. **Tagihan & Pembayaran:** Daftar tagihan per periode, detail tagihan, pembayaran tunai/transfer/QRIS, melihat gambar QRIS RT (`qrisImageUrl`), unggah foto bukti pembayaran (dikompresi aman <= 750 KB JSON `proofDataUrl` untuk backend saat ini; dukungan `multipart` siap saat `PROPOSED API` tersedia), serta verifikasi/tolak/reversal oleh bendahara/ketua RT.
5. **Buku Kas & Laporan Keuangan:** Saldo per jenis kas (`cashAccounts`), buku kas immutable (`ledgerEntries`), catat pemasukan lain & pengeluaran beserta alur persetujuan (`expenseApprovalThreshold`), ringkasan laporan bulanan, dan ekspor laporan (CSV langsung dari backend saat ini, PDF generator lokal / endpoint `PROPOSED API`).
6. **Pengumuman, Profil & Pengaturan:** Daftar dan pembuatan pengumuman, profil pengguna/warga, pengaturan notifikasi, daftar perangkat terdaftar (`siagaDevices`), dan logout aman.

### 4.2 Kelompok B — Rukunin Siaga (Hybrid Online & Offline)
1. **Push-to-Talk (PTT):** Tombol tekan-tahan ergonomis, indikator pembicara aktif & timer durasi maksimal, floor control anti-tabrakan, preemption darurat (`priority = emergency`), kontrol mute/volume, dukungan audio fokus & headset.
2. **SOS Darurat:** Pemicuan kategori (`fire`, `accident`, `crime_security`, `medical`, `disaster`, `other`), pengambilan GPS (`FusedLocationProviderClient`) dengan label akurasi & kesegaran (`realtime` / `last_known` / `unavailable`), ACK + pelaporan respons + eskalasi otomatis + penyelesaian (`resolved` / `false_alarm` / `cancelled`).
3. **Chat Grup & Privat:** Pesan teks real-time + penyisipan referensi SOS/lokasi, status pengiriman (`queued`, `sent`, `delivered`, `read`), offline outbox + deduplikasi `clientMessageId`.
4. **Berbagi Lokasi (`Location Sharing`):** Mode `timed_live` / `patrol_shift` dengan kedaluwarsa otomatis dan tombol **Hentikan Berbagi Lokasi** yang selalu mudah dijangkau.
5. **Status Keselamatan Anggota:** Pilihan status eksplisit (`safe`, `need_help`, `injured`, `unknown`) dengan catatan singkat dan penanda basi (`isStale` melewati `expiresAt`).
6. **Mode Offline & Bridge / Relay:** Discovery peer lokal via BLE + sesi Wi-Fi Direct single-hop untuk audio/chat/SOS lokal, serta modul **Bridge/Relay** berbasis *Store-and-Forward DTN* (TTL, max hop, deduplikasi `envelopeId`, tanda tangan keanggotaan offline) — **tidak mengklaim Wi-Fi Direct sebagai mesh audio multi-hop otomatis**.

---

## 5. Batasan Sistem & Prinsip Kejujuran Teknis

1. **Integritas Keuangan Server-First:** Transaksi pembayaran, perubahan status tagihan, dan posting pengeluaran **tidak pernah** disahkan secara offline di perangkat. Saat offline, perangkat hanya boleh menyimpan draf antrean pengajuan pembayaran (khusus alur yang eksplisit ditandai *menunggu unggahan*) dan baru berstatus `pending` setelah diterima backend.
2. **Tidak Ada Pengiriman SOS Ajaib Tanpa Jalur Radio:** Bila perangkat benar-benar kehilangan akses seluler/Wi-Fi internet **dan** tidak ada peer Wi-Fi Direct/BLE di sekitar, SOS disimpan ke antrean lokal (`PendingSyncOperation`) disertai indikator jujur kepada pengguna *"Menunggu Jaringan / Peer Terdekat — Belum Terkirim"*.
3. **Satu Sumber Backend & Database:** Aplikasi Android memakai endpoint Express `/api/v1/*` dan PostgreSQL eksisting; fitur yang belum ada di backend didokumentasikan secara eksplisit dengan status **`PROPOSED API`**.
