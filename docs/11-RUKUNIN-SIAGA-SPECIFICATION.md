# 11 — Rukunin Siaga Specification

## 1. Tujuan & Posisi Modul dalam Ekosistem Rukunin

**Rukunin Siaga** adalah modul komunikasi suara bergaya walkie-talkie (*Push-to-Talk*), sistem sinyal darurat SOS, percakapan warga, berbagi lokasi selektif, status keselamatan anggota, dan jembatan perluasan jangkauan (*Bridge/Relay*) berbasis **Hybrid Connectivity (Offline Wi-Fi Direct/BLE + Online Internet)**.

Modul ini dirancang khusus untuk kebutuhan RT/RW Indonesia:
- Berfungsi pada kondisi normal (ronda malam, koordinasi kerja bakti, pengawasan keamanan lingkungan) melalui internet maupun jaringan lokal tanpa kuota/sinyal seluler.
- Berfungsi pada kondisi darurat (kebakaran, tindak kriminal, darurat medis, banjir/gempa) saat jaringan seluler terputus sebagian atau mengalami kongesti.
- Terikat secara penuh dengan akun warga, rumah tangga, struktur pengurus, dan isolasi tenant Rukunin Core.

---

## 2. Integrasi Ketat dengan Rukunin Core

| Titik Integrasi | Sumber Kebenaran (Core) | Perilaku di Rukunin Siaga |
|---|---|---|
| **Identitas Pengguna** | `users` & `residents` | Tidak ada registrasi akun terpisah; warga masuk menggunakan akun Rukunin yang sama. |
| **Keanggotaan & Isolasi RT** | `tenants` & `memberships` (`status = 'active'`) | Hanya anggota RT aktif yang dapat mendaftarkan perangkat ke `siaga_devices` untuk tenant tersebut. Jika `memberships.status` diubah menjadi `revoked`, seluruh akses Siaga & perangkat ikut dicabut. |
| **Struktur Rumah Tangga** | `households` | Alamat rumah & blok pada profil `households` dapat membantu responden SOS (mis. "Blok C-12") bila disetujui kebijakan privasi RT, tanpa membuka tagihan/iuran di modul Siaga. |
| **Peran Pengurus** | `memberships.role` (`rt_chair`, `treasurer`, `staff`, `resident`) | `rt_chair` otomatis menjadi pengelola tertinggi kebijakan Siaga tenant; `staff` (Seksi Keamanan/Koordinator) dapat diberi peran `group_admin` atau `coordinator` di `siaga_group_members`. |
| **Pengumuman & Riwayat** | `announcements` & `audit_logs` | Kejadian darurat berskala lingkungan dapat diterbitkan menjadi pengumuman warga oleh pengurus; aksi tata kelola Siaga tercatat di `siaga_audit_logs` dan aksi perubahan peran/pencabutan perangkat di-mirror ke `audit_logs`. |
| **Pemisahan Keuangan** | `cash_accounts`, `invoices`, `payments`, `ledger_entries` | **Terisolasi ketat.** Modul Siaga tidak mengakses tabel keuangan dan tidak mencampur chat/lokasi ke laporan keuangan RT/RW. |

---

## 3. Spesifikasi Fungsional Mendalam (6 Fitur Wajib)

### 3.1 Push-to-Talk (PTT) Walkie-Talkie
- **Mekanisme Interaksi:** Tekan dan tahan tombol PTT (`ACTION_DOWN`) -> minta hak bicara (*floor control*) -> suara dikirim real-time -> lepas tombol (`ACTION_UP`) untuk mengakhiri transmisi.
- **Floor Control (Anti-Tabrakan):**
  - Hanya **1 pembicara aktif** per `channel_id` pada satu waktu.
  - **Mode Online:** Lock atomik di Redis (`SET ptt:floor:{channel_id} {device_id} NX PX 30000`).
  - **Mode Offline (Wi-Fi Direct):** *Group Owner (GO)* atau node terpilih bertindak sebagai *Local Floor Arbiter* melalui socket kontrol TCP.
  - **Prioritas Darurat (Preemption):** Pengguna dengan `can_override_ptt = true` (Koordinator/Ketua RT) atau sesi dengan `priority = 'emergency'` (dipicu bersamaan dengan SOS aktif) dapat memutus pembicara berprioritas `normal` (`termination_reason = 'preempted_sos'`).
- **Pembatasan Durasi & Anti-Penyalahgunaan:**
  - Durasi maksimum satu kali tekan dikonfigurasi per grup (`ptt_max_duration_sec`, default `30 detik`, batas `10–60 detik`).
  - Server/Arbiter memutus transmisi otomatis jika melebihi batas dan memaksa jeda *cooldown* singkat (`1 detik`) agar tidak memonopoli saluran.
- **Indikator UI & Kontrol Audio:**
  - Menampilkan nama pengirim & perannya yang sedang berbicara.
  - Indikator TX (mengirim), RX (menerima), kualitas sinyal (`Online SFU`, `Wi-Fi Direct Lokal`, `Koneksi Lemah`), kontrol Mute Speaker, pengatur volume, dan hitung mundur sisa durasi bicara.
- **Pemilihan Media Transport Audio:**
  - **Offline:** **Opus codec (20 ms frame) di atas UDP Lokal** (unicast ke peer atau broadcast/multicast subnet Wi-Fi Direct bila andal, fallback ke unicast loop dari GO ke semua client aktif).
  - **Online:** **WebRTC SFU (LiveKit / mediasoup)** menggunakan **UDP/DTLS-SRTP + Opus**.
  - **Alasan Menolak WebSocket sebagai Media Audio Utama:** WebSocket berjalan di atas TCP sehingga rentan terhadap *Head-of-Line Blocking* (satu paket audio hilang menunda seluruh frame berikutnya sehingga suara tersendat panjang dan memicu penumpukan buffer/latensi), tidak memiliki *congestion control* adaptif media real-time seperti WebRTC/RTP, serta menambah overhead framing/JSON bila tidak memakai jalur media terpisah. WebSocket hanya digunakan untuk **signaling floor control, chat, presence, dan event SOS**.

### 3.2 SOS Darurat
- **Pencegahan Salah Tekan:** Membutuhkan tahan tombol SOS selama `2.0 detik` (dengan getaran/progres visual) + pemilihan kategori darurat (atau tombol "Kirim Cepat" setelah 2 detik yang default ke `other` jika warga dalam kondisi terdesak tidak sempat mengetik).
- **6 Kategori Darurat Wajib:**
  1. `fire` (Kebakaran)
  2. `accident` (Kecelakaan)
  3. `crime_security` (Kejahatan / Ancaman Keamanan)
  4. `medical` (Kondisi Medis)
  5. `disaster` (Bencana Alam / Banjir / Gempa)
  6. `other` (Keadaan Darurat Lainnya)
- **Payload SOS:** `client_sos_id`, identitas pengirim, `triggered_at`, koordinat GPS (`latitude`, `longitude`, `accuracy_meters`, `location_freshness`), kategori, dan catatan singkat.
- **Alur Pengiriman & Kejujuran Status:**
  - **Online:** Dikirim via REST `POST /api/v1/siaga/sos` + WS `sos.created`, memicu **FCM High-Priority** ke semua anggota grup yang aktif. Status di pengirim: `Terkirim ke Server & Grup`.
  - **Offline (Ada Peer/Bridge):** Dikirim via Wi-Fi Direct TCP dan/atau BLE Micro-SOS Advertisement. Status di pengirim: `Diteruskan ke Peer/Bridge Lokal (Menunggu Sinkronisasi Cloud)`.
  - **Offline Total (Tanpa Internet & Tanpa Peer/Bridge):** Disimpan aman di `local_outbox_queue`, mencoba scan BLE/Wi-Fi Direct berkala, dan menampilkan peringatan tegas: **`BELUM TERKIRIM — Tidak ada internet atau perangkat warga di sekitar. Aplikasi terus mencari jalur terdekat.`** Sistem **dilarang** menjanjikan SOS telah diterima warga jika belum ada kontak ke server atau minimal 1 peer.
- **ACK, Penanganan & Eskalasi:**
  - Penerima menekan tombol `Terima / ACK` (`POST /api/v1/siaga/sos/{id}/ack`) dan dapat mengirim status `Menuju Lokasi (ETA X mnt)` atau `Di Lokasi` (`POST /api/v1/siaga/sos/{id}/respond`).
  - Jika dalam `sos_escalation_sec` (default 120 detik) belum ada satu pun `ack`, worker backend menaikkan `escalation_level` dan mengirim notifikasi ulang prioritas tinggi ke seluruh koordinator, Ketua RT, dan grup darurat cadangan.
  - Riwayat lengkap tercatat di `siaga_sos_alerts` & `siaga_sos_responses`.

### 3.3 Chat Grup & Antaranggota
- **Cakupan:** Chat grup Siaga (`neighborhood_rt`, `ronda_security`, dll.) dan chat langsung 1:1 antaranggota bila diaktifkan oleh kebijakan RT (`tenant.allow_direct_siaga_chat`, default: diaktifkan antar anggota grup yang sama).
- **Tipe Konten:** Teks UTF-8 dan pin lokasi terstruktur (`location`).
- **Status Pesan:** `queued` (antre lokal), `sent` (diterima server/peer), `delivered` (diterima perangkat penerima), `read` (dibaca).
- **Store-and-Forward & Deduplikasi:** Setiap pesan membawa `client_message_id` (UUID v4) yang menjadi kunci deduplikasi di `local_messages_cache` Android maupun unique index `(tenant_id, sender_device_id, client_message_id)` di PostgreSQL.

### 3.4 Location Sharing
- **Mode Berbagi:**
  - `off`: Tidak membagikan lokasi.
  - `sos_only`: Hanya melampirkan koordinat saat pengguna menekan SOS.
  - `timed_live`: Berbagi lokasi sementara (`15 menit`, `1 jam`, `2 jam`) yang otomatis berhenti pada `expires_at`.
  - `patrol_shift`: Berbagi lokasi selama jadwal ronda (`4–8 jam`).
- **Klasifikasi Kesegaran Lokasi (`freshness_state`):**
  - `realtime`: Umur koordinat `<= 120 detik`.
  - `last_known`: Umur koordinat `> 120 detik` s.d. `<= 30 menit` (ditampilkan dengan label eksplisit `"Terakhir diketahui X menit lalu"`).
  - `expired`: Umur koordinat `> 30 menit` atau sesi sudah dihentikan (tidak boleh ditampilkan sebagai lokasi terkini; disamarkan atau disembunyikan dari peta aktif).
- **Efisiensi Baterai:** Tidak menggunakan `PRIORITY_HIGH_ACCURACY` GPS polling terus-menerus kecuali saat `SOS` aktif atau `timed_live` aktif di layar peta.

### 3.5 Bridge / Relay (Evaluasi Jujur & Realistis)
- **Batasan Fundamental:** Wi-Fi Direct Android standar bekerja sebagai *Single-Group Star Topology* (1 Group Owner + N Client) dan **tidak** mendukung *automatic multi-hop mesh routing*. Detail teknis dan batasan OEM diuraikan lengkap pada `13-OFFLINE-NETWORK-AND-BRIDGE.md`.
- **Implementasi Realistis Dua Jalur:**
  1. **Online Gateway Bridge (`[DESIGNED - PRIORITAS UTAMA]`):** HP B memiliki koneksi Wi-Fi Direct/BLE lokal ke HP A (yang kehilangan sinyal seluler) sekaligus memiliki internet seluler 4G/5G di HP B. HP B langsung bertindak sebagai gateway terenkripsi untuk meneruskan SOS/chat/status HP A ke API Cloud melalui `POST /api/v1/siaga/relay/upload`.
  2. **Opportunistic Store-and-Forward Relay (`[NEEDS PROTOTYPE]`):** HP B yang diizinkan sebagai bridge menampung amplop pesan terenkripsi dari HP A di `local_relay_buffer` dengan `hop_count = 1`, `max_hops <= 3`, `ttl_expires_at`, dan daftar `envelope_id` anti-loop, lalu meneruskannya ke HP C saat HP B masuk ke cluster Wi-Fi Direct HP C atau saat HP B menemukan sinyal seluler.
- **Aturan Ketat Bridge:**
  - Pengurus menentukan siapa yang boleh mengaktifkan bridge (`siaga_group_members.can_act_as_bridge`), dan pengguna wajib menyetujui di menu *Pengaturan Bridge*.
  - Otomatis berhenti menerima relay baru bila baterai di bawah ambang pengguna (`30%` atau `50%`) atau kapasitas `local_relay_buffer` penuh (`max_queue_mb`).

### 3.6 Status Keselamatan Warga
- **Nilai Status (`safety_status`):** `safe` (Aman), `need_help` (Butuh Bantuan), `injured` (Terluka), `unknown` (Tidak Diketahui), `offline` (Perangkat tidak aktif / melewati heartbeat).
- **Aturan Ketahanan Informasi:**
  - Setiap perubahan status membawa `client_updated_at` dan `expires_at` (default 12 jam untuk status darurat atau dapat dikonfigurasi saat status bencana RT).
  - Status darurat (`need_help`, `injured`) memicu notifikasi push/event `member.status_changed` ke anggota grup dan pengurus.
  - Status yang sudah melewati `expires_at` ditandai `is_stale = true` di UI agar tidak disalahartikan sebagai kondisi terkini saat insiden baru terjadi.
  - Pengguna dapat mengubah statusnya kembali ke `safe` kapan saja.

---

## 4. Open Technical Decisions (Keputusan Terbuka untuk Divalidasi pada Prototype)

| ID | Topik Keputusan | Opsi Tersedia | Kelebihan & Kekurangan | Rekomendasi Awal |
|---|---|---|---|---|
| **OTD-01** | Stack Transport Offline Utama Android | **A:** Pure `WifiP2pManager` + BLE GATT/Adv<br>**B:** Google Nearby Connections API (`P2P_CLUSTER`) | **Opsi A:** Tanpa ketergantungan Google Play Services, kontrol penuh atas socket UDP/TCP, handshake & port.<br>**Kontra A:** Perlu kode manual menangani dialog izin/pairing & fragmentasi chipset.<br>**Opsi B:** Abstraksi mudah menggabungkan BLE+Wi-Fi Direct+Hotspot.<br>**Kontra B:** *Black-box*, bergantung GMS, sulit mengontrol transport UDP mentah untuk PTT real-time. | **Opsi A** (*WifiP2pManager* + *BLE*) untuk kontrol penuh PTT UDP & keamanan E2EE, dengan evaluasi komparatif Opsi B selama 1 minggu spike di Phase 3. |
| **OTD-02** | Pilihan Server SFU WebRTC | **A:** LiveKit Server (Go)<br>**B:** mediasoup (Node/C++) | **Opsi A:** SDK Kotlin & Next.js siap pakai, dukungan JWT room token rapi, operasional lebih sederhana.<br>**Kontra A:** Arsitektur cluster terpisah.<br>**Opsi B:** Kontrol sangat granular.<br>**Kontra B:** Boilerplate signaling & SDK mobile lebih banyak dibangun sendiri. | **Opsi A (LiveKit Server)** karena mempercepat Phase 2 dengan reliabilitas tinggi & SDK Kotlin/TS matang. |
| **OTD-03** | Tingkat Enkripsi Payload SOS | **A:** E2EE Penuh pada semua field SOS (server blind)<br>**B:** Hybrid: Metadata darurat (`emergency_type`, `severity`, `lat/lng`) terbaca server terotorisasi, deskripsi detail E2EE | **Opsi A:** Privasi maksimal, tetapi server tidak bisa mengirim isi jenis darurat di push lock screen, tidak bisa memfilter peta Web Dashboard tanpa kunci klien, dan sulit melakukan eskalasi otomatis cerdas.<br>**Opsi B:** Memungkinkan Web Dashboard pengurus, FCM high-priority alert, dan worker eskalasi beroperasi penuh. | **Opsi B (Hybrid Authenticated Routing)** dengan retensi terikat tenant & audit ketat; deskripsi teks bebas tetap terenkripsi bila diinginkan. |
| **OTD-04** | PTT Multi-Hop pada Bridge Offline | **A:** Tidak mendukung live voice multi-hop; gunakan **Voice Note Relay** (`<= 15 dtk`) saat melintasi >1 hop<br>**B:** Mencoba *live relay* audio berantai | **Opsi A:** Realistis terhadap jeda switching Wi-Fi Direct Android (2–8 detik) & menjamin paket utuh via store-and-forward.<br>**Opsi B:** Risiko tinggi putus total & latensi berdetik-detik di perangkat nyata. | **Opsi A** — live PTT hanya untuk single-hop cluster Wi-Fi Direct atau Online SFU; multi-hop memakai pesan teks/SOS/Voice Note Relay. |
