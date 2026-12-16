# 01 — Product Requirements Document (PRD)

## 1. Ringkasan Produk

**Rukunin** (*"Lingkungan Tertata, Warga Sejahtera"*) adalah platform SaaS multi-tenant bagi pengurus dan warga RT/RW dengan dua pilar fungsi yang saling terintegrasi namun terpisah secara keamanan data:

1. **Rukunin Core (Administrasi & Keuangan RT/RW):** Pengelolaan rumah tangga, data warga, undangan akun, tagihan iuran berkala per rumah tangga, pencatatan serta verifikasi pembayaran, buku kas/ledger *immutable*, pengeluaran dengan persetujuan, laporan keuangan transparan, pengumuman, dan audit log.
2. **Rukunin Siaga (Komunikasi, Keamanan & Koordinasi Darurat Hybrid):** Modul komunikasi warga bergaya walkie-talkie (*Push-to-Talk*), sinyal darurat SOS, percakapan grup/antarwarga, berbagi lokasi selektif, pemantauan status keselamatan warga, dan perluasan jangkauan berbasis *Bridge/Relay* yang bekerja secara **Hybrid (Offline melalui Wi-Fi Direct/BLE + Online melalui Internet)**.

> **Revisi Penting dari Baseline Awal:** Pada fase awal, Rukunin tidak menyediakan aplikasi native terpisah karena fokus pada administrasi keuangan via Web/PWA. Dengan hadirnya modul **Rukunin Siaga** yang membutuhkan akses tingkat perangkat keras (*Wi-Fi Direct*, *BLE*, *Foreground Service*, dan *low-latency audio*), **aplikasi Android Native (Kotlin)** ditetapkan sebagai **klien utama Rukunin Siaga**, sementara **Web/PWA (Next.js)** tetap menjadi dashboard utama pengurus dan portal warga online.

---

## 2. Masalah yang Ingin Diselesaikan

### 2.1 Masalah Administrasi & Keuangan (Rukunin Core)
1. Pencatatan iuran tersebar di buku, spreadsheet, atau percakapan grup.
2. Pengurus kesulitan memantau status lunas/menunggak tiap rumah tangga.
3. Rekap kas bulanan dan bukti pengeluaran tidak terstruktur.
4. Warga sulit memperoleh laporan keuangan lingkungan yang dapat dipertanggungjawabkan.
5. Pergantian pengurus berisiko menghilangkan arsip administrasi.

### 2.2 Masalah Keamanan, Komunikasi & Darurat Lingkungan (Rukunin Siaga)
6. Saat terjadi situasi darurat (kebakaran, pencurian, medis, bencana) atau saat pemadaman listrik/gangguan sinyal seluler, warga dan petugas ronda kehilangan koordinasi cepat.
7. Grup chat populer (WhatsApp) tidak memiliki prioritas darurat, tidak memiliki tombol *Push-to-Talk* real-time dengan manajemen hak bicara, tidak berjalan tanpa internet, dan tidak terstruktur untuk pelacakan penanganan SOS (ACK & eskalasi).
8. Pengurus ronda membutuhkan komunikasi suara instan lintas blok tanpa bergantung penuh pada pulsa/kuota atau koneksi internet yang stabil.
9. Perbedaan jangkauan sinyal lokal membuat warga di ujung gang tidak selalu terhubung langsung ke pos ronda sehingga diperlukan mekanisme perantara (*Bridge/Relay*) yang realistis.

---

## 3. Tujuan Produk

- Memusatkan data warga, rumah tangga, iuran, kas, dan laporan RT/RW dalam satu platform multi-tenant yang terisolasi.
- Menyediakan komunikasi suara walkie-talkie (*Push-to-Talk*) yang andal dalam mode **offline (Wi-Fi Direct)**, **online (Internet/SFU)**, dan **hybrid**.
- Memastikan sinyal **SOS Darurat**, **Chat**, **Location Sharing**, dan **Status Keselamatan Warga** dapat berjalan dengan prinsip *store-and-forward* saat koneksi terputus serta tersinkronisasi otomatis saat koneksi kembali tersedia.
- Memperluas jangkauan komunikasi melalui mekanisme **Bridge/Relay** yang tervalidasi keamanannya tanpa mengorbankan privasi isi pesan.
- Memprioritaskan keandalan di kondisi darurat, efisiensi baterai pada perangkat warga, kemudahan penggunaan untuk semua rentang usia, serta keamanan data RT/RW.

---

## 4. Batasan & Bukan Tujuan Produk (Non-Goals)

- Menggantikan layanan kependudukan resmi pemerintah atau sistem 112/kepolisian/ambulans resmi negara.
- Menyimpan NIK atau dokumen sensitif kependudukan tanpa kebutuhan hukum dan operasional yang eksplisit.
- Mengklaim bahwa *Wi-Fi Direct* Android menyediakan jaringan *mesh* multi-hop otomatis berkecepatan tinggi untuk streaming suara real-time lintas banyak hop.
- Menjanjikan pengiriman SOS apabila perangkat sama sekali tidak memiliki jalur komunikasi apa pun (tidak ada internet, tidak ada peer Wi-Fi Direct/BLE dalam jangkauan, dan tidak ada perangkat bridge aktif); dalam kondisi tersebut sistem wajib memberi indikator jujur bahwa SOS masih tersimpan di antrean lokal.
- Mencampur data komunikasi privat Rukunin Siaga (pesan chat, audio, koordinat lokasi) ke dalam laporan atau tabel keuangan RT/RW.

---

## 5. Persona dan Peran (RBAC Terintegrasi)

### 5.1 Peran Platform & Tenant (Rukunin Core + Rukunin Siaga)

| Peran (`role`) | Tanggung Jawab di Rukunin Core | Hak & Batasan di Rukunin Siaga |
|---|---|---|
| `platform_super_admin` | Mengelola tenant, paket SaaS, status langganan, dukungan teknis. | **Dilarang** membaca isi chat privat, audio PTT, atau lokasi real-time warga tenant. Hanya melihat metrik kesehatan sistem teragregasi. |
| `rt_chair` (Ketua RT) | Mengatur profil RT, struktur pengurus, jenis iuran, approval pengeluaran, warga, dan laporan. | Otomatis memiliki izin penuh tata kelola Siaga di tenant-nya: membuat grup Siaga, menunjuk admin grup/koordinator, menyetujui perangkat bridge, melihat riwayat SOS & audit log Siaga. |
| `treasurer` (Bendahara) | Mengelola akun kas, iuran, invoice, verifikasi pembayaran, pemasukan/pengeluaran, laporan. | Anggota grup umum RT; tidak otomatis menjadi moderator keamanan kecuali diberi peran `group_admin`/`coordinator` di grup Siaga. |
| `staff` (Petugas / Seksi Keamanan / Koordinator Ronda) | Membantu pendataan rumah tangga dan penagihan sesuai izin. | Dapat ditunjuk sebagai `coordinator` atau `group_admin` pada grup ronda/keamanan untuk menerima eskalasi SOS, override PTT darurat, dan memantau bridge. |
| `resident` (Warga Terverifikasi) | Melihat tagihan rumah tangga, riwayat bayar, pengumuman, dan laporan publik. | Anggota grup lingkungan yang diizinkan: mengirim/menerima PTT, chat, SOS, update status keselamatan, berbagi lokasi opsional, serta ikut menjadi bridge bila disetujui. |

### 5.2 Peran Tingkat Grup Siaga (`siaga_group_members.group_role`)
- `group_admin`: Mengelola keanggotaan grup, pengaturan durasi/kebijakan PTT grup, mute anggota, melihat riwayat SOS grup, menyetujui bridge grup.
- `coordinator`: Koordinator lapangan/ronda; memiliki hak prioritas bicara/override PTT darurat serta menerima eskalasi SOS tingkat awal.
- `member`: Anggota grup standar; akses PTT, chat, SOS, update status, dan share lokasi sesuai kebijakan grup.
- `listener_only`: Hanya menerima siaran PTT/SOS/pengumuman grup (misalnya akun warga lanjut usia atau perangkat monitor pos).

---

## 6. Ruang Lingkup Produk

### 6.1 Rukunin Core (Modul A–H — Tetap Dipertahankan)
- **Modul A — Autentikasi & Onboarding:** Login akun Rukunin, pembuatan tenant oleh pengurus, undangan berbasis token/kode/QR, persetujuan permintaan bergabung warga (`join_requests`), reset password.
- **Modul B — Profil RT/RW:** Nama lingkungan, kode wilayah internal, mata uang IDR, zona waktu `Asia/Jakarta`, batas persetujuan pengeluaran.
- **Modul C — Rumah Tangga & Warga:** Data rumah (`households`), warga (`residents`), penanggung jawab tagihan, impor CSV tervalidasi.
- **Modul D — Jenis Iuran & Tagihan:** Akun kas terpisah, tarif iuran per periode, generator invoice tanpa duplikasi, status `unpaid`, `partially_paid`, `paid`, `overdue`, `cancelled`.
- **Modul E — Pembayaran:** Pembayaran manual (`cash`, `bank_transfer`, `qris_manual`, `other`), bukti, alokasi ke invoice, verifikasi/penolakan/reversal.
- **Modul F — Kas, Pemasukan & Pengeluaran:** Ledger *immutable*, perhitungan saldo berbasis ledger, approval pengeluaran.
- **Modul G — Laporan:** Rekap arus kas, tunggakan, ekspor PDF/CSV, laporan publik teragregasi tanpa data pribadi.
- **Modul H — Audit Log:** Jejak audit transaksi dan perubahan administrasi.

### 6.2 Rukunin Siaga (Modul S1–S7 — Tambahan Baru)
- **Modul S1 — Integrasi Akun, Perangkat & Grup Siaga:** Binding akun Rukunin ke perangkat Android (`siaga_devices`), pembuatan grup komunikasi (`neighborhood_rt`, `ronda_security`, `emergency_response`, `custom`), channel per grup, dan sinkronisasi hak akses.
- **Modul S2 — Push-to-Talk (PTT) Walkie-Talkie:** Tekan-dan-tahan untuk berbicara, lepaskan untuk selesai, indikator pengirim & level audio, *floor control* anti-tabrakan transmisi, prioritas darurat, pembatasan durasi transmisi, mute/volume, berjalan via **Wi-Fi Direct (Offline)**, **WebRTC SFU (Online)**, atau **Hybrid**.
- **Modul S3 — SOS Darurat:** Tombol SOS dengan pencegahan salah tekan (*hold-to-trigger* 2 detik / geser konfirmasi), 6 kategori darurat (`fire`, `accident`, `crime_security`, `medical`, `disaster`, `other`), lampiran koordinat + status kesegaran lokasi, pengiriman lokal tanpa internet maupun online, ACK responden, eskalasi bertahap jika tidak direspons, dan riwayat penanganan.
- **Modul S4 — Chat & Store-and-Forward:** Chat grup lingkungan dan DM antarwarga (bila diizinkan kebijakan RT), pesan teks & lampiran lokasi, timestamp, status pengiriman (`queued`, `sent`, `delivered`, `read`), penyimpanan lokal terenkripsi, deduplikasi berbasis `client_message_id`, dan sinkronisasi otomatis saat online.
- **Modul S5 — Location Sharing Selektif:** Berbagi lokasi sementara (`timed_live`, `patrol_shift`), lokasi otomatis saat SOS (`sos_only`), peta anggota grup di Android & dashboard pengurus, pembedaan tegas antara lokasi `realtime`, `last_known`, dan `expired`, serta tombol hentikan kapan saja.
- **Modul S6 — Bridge / Relay:** Mekanisme perluasan jangkauan komunikasi ketika perangkat A tidak menjangkau perangkat C atau server secara langsung, melalui perantara perangkat B yang diizinkan (*Online Gateway Bridge* & *Opportunistic Store-and-Forward Offline Relay*) dengan `hop_count`, `max_hops`, `ttl_expires_at`, `envelope_id` anti-loop, kontrol baterai, dan indikator status jujur.
- **Modul S7 — Status Keselamatan Warga:** Pembaruan status warga (`safe`, `need_help`, `injured`, `unknown`, `offline`) dengan timestamp dan masa berlaku (*staleness guard*) agar status lama tidak menyesatkan tim penyelamat.

---

## 7. Kebutuhan Fungsional

### 7.1 Kebutuhan Fungsional Rukunin Core (`FR-001` s.d. `FR-018`)

| ID | Kebutuhan | Prioritas |
|---|---|---|
| FR-001 | Pengguna dapat login dan logout dengan aman | Must |
| FR-002 | Pengurus dapat membuat dan mengatur profil tenant | Must |
| FR-003 | Pengurus dapat mengundang warga melalui tautan/kode/QR | Must |
| FR-004 | Pengurus dapat menyetujui/menolak permintaan akun warga | Must |
| FR-005 | Pengurus dapat mengelola rumah tangga dan warga | Must |
| FR-006 | Bendahara dapat mengatur jenis iuran dan akun kas | Must |
| FR-007 | Sistem dapat membuat tagihan per periode tanpa duplikasi | Must |
| FR-008 | Bendahara dapat mencatat pembayaran | Must |
| FR-009 | Sistem memperbarui status tagihan berdasarkan alokasi pembayaran | Must |
| FR-010 | Bendahara dapat mencatat pemasukan dan pengeluaran dengan approval | Must |
| FR-011 | Sistem menyediakan ringkasan saldo per akun kas berbasis ledger | Must |
| FR-012 | Pengurus dapat melihat dan mengekspor laporan PDF/CSV | Must |
| FR-013 | Sistem mencatat audit log untuk aksi sensitif | Must |
| FR-014 | Warga dapat melihat tagihan dan riwayat pembayarannya | Must |
| FR-015 | Warga dapat melihat pengumuman lingkungan | Should |
| FR-016 | Sistem menyediakan pengingat jatuh tempo/push notification | Could |
| FR-017 | Sistem terintegrasi payment gateway (pasca-stabilisasi rekonsiliasi) | Later |
| FR-018 | Pengurus dapat mengelola beberapa RT dalam satu RW | Later |

### 7.2 Kebutuhan Fungsional Rukunin Siaga (`FRS-001` s.d. `FRS-022`)

| ID | Modul | Kebutuhan | Prioritas | Status Rancangan |
|---|---|---|---|---|
| FRS-001 | Integrasi | Pengguna Rukunin dapat mendaftarkan dan mengikat (*bind*) perangkat Android ke keanggotaan RT aktif | Must | Designed |
| FRS-002 | Integrasi | Pengurus (`rt_chair` / admin berizin) dapat membuat grup Siaga, menambah anggota, dan mengatur peran grup | Must | Designed |
| FRS-003 | PTT | Anggota dapat melakukan Push-to-Talk (tekan-tahan bicara, lepas berhenti) secara online via SFU | Must | Designed |
| FRS-004 | PTT | Anggota dapat melakukan Push-to-Talk secara offline via Wi-Fi Direct dalam satu cluster lokal | Must | Needs Prototype |
| FRS-005 | PTT | Sistem menegakkan *floor control* (1 pembicara aktif per channel), batas durasi maksimum, dan *priority override* untuk SOS | Must | Designed |
| FRS-006 | PTT | UI menampilkan identitas pembicara aktif, status TX/RX, kualitas koneksi, kontrol mute, dan volume | Must | Designed |
| FRS-007 | SOS | Warga dapat mengirim SOS darurat dengan mekanisme anti-salah-tekan (*hold* 2 detik + pilih kategori darurat) | Must | Designed |
| FRS-008 | SOS | SOS dapat dikirim melalui internet dan/atau Wi-Fi Direct/BLE lokal, serta memicu notifikasi prioritas tinggi | Must | Needs Prototype |
| FRS-009 | SOS | Anggota/pengurus dapat mengirim konfirmasi terima (`ack`), status respons (`en_route`/`on_site`), dan menyelesaikan SOS | Must | Designed |
| FRS-010 | SOS | Sistem melakukan eskalasi otomatis ke koordinator/Ketua RT jika SOS belum mendapat ACK melewati ambang waktu | Should | Designed |
| FRS-011 | Chat | Anggota dapat mengirim pesan teks dan pin lokasi dalam grup Siaga maupun DM yang diizinkan | Must | Designed |
| FRS-012 | Chat | Pesan chat mendukung penyimpanan lokal terenkripsi (*store-and-forward*), status pesan, dan deduplikasi saat sinkronisasi | Must | Designed |
| FRS-013 | Lokasi | Warga dapat membagikan lokasi sementara (*timed live* / shift ronda) dan otomatis saat SOS, serta menghentikannya kapan saja | Must | Designed |
| FRS-014 | Lokasi | Peta anggota dan API wajib membedakan lokasi `realtime`, `last_known`, dan `expired` | Must | Designed |
| FRS-015 | Status | Warga dapat memperbarui status keselamatan (`safe`, `need_help`, `injured`, `unknown`) dengan timestamp dan masa berlaku | Must | Designed |
| FRS-016 | Status | Status darurat (`need_help` / `injured`) memicu notifikasi ke anggota grup dan pengurus terkait | Must | Designed |
| FRS-017 | Bridge | Perangkat Android diizinkan dapat bertindak sebagai *Online Gateway Bridge* (meneruskan bundel offline ke server via seluler) | Should | Needs Prototype |
| FRS-018 | Bridge | Perangkat Android diizinkan dapat melakukan *Offline Store-and-Forward Relay* antar-peer dengan `hop_count`, `max_hops`, `ttl`, dan deduplikasi `envelope_id` | Should | Needs Prototype |
| FRS-019 | Bridge | Warga dapat mengatur partisipasi bridge serta ambang baterai minimum agar baterai ponsel tidak terkuras | Should | Designed |
| FRS-020 | Hybrid | Aplikasi mendeteksi perpindahan jaringan (Offline <-> Online) dan beralih jalur otomatis tanpa kehilangan antrean pesan | Must | Needs Prototype |
| FRS-021 | Tata Kelola | Pengurus dapat melihat riwayat kejadian SOS, mengelola kebijakan Siaga, dan meninjau audit log Siaga di web & Android | Must | Designed |
| FRS-022 | Privasi | Komunikasi chat & payload relay terenkripsi sedemikian rupa sehingga perangkat relay/bridge tidak dapat membaca plaintext | Must | Designed |

---

## 8. Kebutuhan Nonfungsional

1. **Keamanan & Isolasi Tenant:** Seluruh endpoint, WebSocket channel, grup Siaga, device binding, dan relay envelope wajib memverifikasi `tenant_id` dari membership aktif. Kebocoran lintas tenant harus nol.
2. **Keandalan Mode Hybrid:** Kehilangan koneksi internet tidak boleh membuat aplikasi Android crash atau menghapus antrean pesan/SOS lokal; perubahan status ke mode offline harus eksplisit dan jujur.
3. **Latensi Komunikasi:**
   - PTT Online (SFU): target *mouth-to-ear* `< 350 ms` pada jaringan 4G/Wi-Fi stabil.
   - PTT Offline (Wi-Fi Direct): target *mouth-to-ear* `< 150 ms` setelah sesi Wi-Fi Direct terbentuk.
   - Pengiriman SOS Online: notifikasi tiba ke responden aktif `< 3 detik` via WebSocket + fallback FCM.
4. **Efisiensi Baterai:** Layanan background offline harus memakai *duty-cycled BLE scanning* dan kebijakan hemat daya terukur; tidak melakukan polling GPS frekuensi tinggi tanpa kebutuhan SOS/live-share aktif.
5. **Privasi Lokasi & Audio:**
   - Lokasi tidak dikirim terus-menerus di latar belakang kecuali fitur `timed_live`, `patrol_shift`, atau `SOS` aktif.
   - Audio PTT bersifat *ephemeral stream* secara default (tidak disimpan permanen di server maupun perangkat kecuali rekaman eksplisit diaktifkan oleh kebijakan tenant dengan persetujuan pengguna).
6. **Kinerja & Skalabilitas:** Pagination wajib untuk riwayat pesan, riwayat SOS, daftar warga, dan audit log; indeks database disesuaikan untuk query per `tenant_id` dan `created_at`.
7. **Aksesibilitas & Kegunaan Darurat:** Tombol PTT dan SOS memiliki target sentuh minimal `48x48 dp` (tombol utama PTT >= `120 dp`), kontras minimal WCAG AA, dan label teks jelas selain warna.

---

## 9. Aturan Bisnis Penting

### Aturan Rukunin Core (Dipertahankan)
1. Setiap rumah tangga berada pada satu tenant.
2. Tagihan iuran default dibuat per rumah tangga, bukan per anggota keluarga.
3. `tenant_id` ditentukan server dari undangan valid atau onboarding resmi, bukan input bebas client.
4. Nominal uang disimpan dalam tipe `NUMERIC(14,2)`, bukan floating point.
5. Transaksi keuangan terverifikasi bersifat *immutable*; koreksi dilakukan melalui reversal + audit log.

### Aturan Tambahan Rukunin Siaga
6. Hanya anggota dengan `memberships.status = 'active'` pada tenant dan tergabung dalam `siaga_group_members` dengan `status = 'active'` yang dapat bergabung ke channel PTT, chat grup, peta lokasi, atau menerima SOS grup tersebut.
7. Setiap perangkat offline yang ikut dalam pertukaran lokal wajib memiliki sertifikat/kunci identitas perangkat (`siaga_devices`) yang ditandatangani untuk grup/tenant tersebut dan masih berlaku (*revocation list* disinkronkan berkala).
8. Sinyal SOS **tidak pernah** boleh mengklaim status `"Terkirim ke Pengurus"` apabila perangkat belum berhasil meneruskannya ke setidaknya 1 peer/bridge atau server; status harus jujur: `"Tersimpan Lokal — Menunggu Koneksi / Peer Terdekat"`.
9. Perangkat *Bridge/Relay* dilarang mendekripsi isi pesan atau menyimpan plaintext isi percakapan dari pengirim lain.
10. Data komunikasi pribadi (isi pesan chat, koordinat lokasi warga, payload audio) tidak boleh dicampurkan ke modul keuangan/laporan publik RT/RW.
11. Status keselamatan warga (`safe`, `need_help`, `injured`, `unknown`) yang melewati batas kedaluwarsa (`expires_at`) harus ditandai sebagai kedaluwarsa/perlu verifikasi ulang di UI agar tidak dianggap kondisi terbaru.

---

## 10. Metrik Keberhasilan (Core + Siaga)

- **Core:** Persentase rumah tangga terdata, tingkat kelancaran penagihan iuran, waktu penyusunan laporan bulanan bendahara, dan **0 insiden kebocoran lintas tenant**.
- **Siaga (Teknis & Operasional):**
  - Tingkat keberhasilan pembentukan koneksi PTT offline (Wi-Fi Direct) antarperangkat uji Android (`>= 90%` pada jarak line-of-sight).
  - Tingkat keberhasilan sinkronisasi pesan *store-and-forward* saat koneksi pulih (`>= 99%` tanpa duplikasi).
  - Median waktu respons pertama (*ACK time*) terhadap simulasi SOS warga.
  - Konsumsi baterai layanan latar belakang Siaga pada mode siaga BLE (`<= 4–6% per 8 jam` sebagai target uji perangkat nyata).
