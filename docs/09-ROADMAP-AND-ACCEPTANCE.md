# 09 — Roadmap and Acceptance Criteria

## 1. Peta Jalan Terpadu (Rukunin Core + Rukunin Siaga)

Pengembangan dilakukan bertahap agar Rukunin Core tetap stabil untuk operasional administrasi keuangan RT/RW sementara Rukunin Siaga dibangun dari fondasi paling andal menuju skenario radio offline yang kompleks.

### Jalur Rukunin Core (Baseline Web & API — Ringkasan)
- **Core Phase 0–3:** Validasi kebutuhan RT, Foundation FastAPI + PostgreSQL + Auth/Tenant Isolation, Operasional Rumah/Warga/Iuran, dan Keuangan MVP (Invoice -> Pembayaran -> Ledger -> Pengeluaran -> Laporan -> Audit Log).
- **Core Phase 4–6:** Stabilisasi PWA, SaaS Subscription/Admin, Integrasi Notifikasi & Multi-RT/RW.

---

### Jalur Rukunin Siaga (Phase 1 s.d. Phase 6)

#### Phase 1 — Foundation & Integrasi Akun
- **Tujuan:** Menghubungkan identitas Rukunin Core ke fondasi perangkat, grup, dan database Siaga dengan isolasi tenant ketat.
- **Deliverables:**
  - Migrasi Alembic untuk 18 tabel `siaga_*` + kebijakan PostgreSQL RLS.
  - Modul FastAPI `siaga_devices`, `siaga_groups`, `siaga_audit`.
  - Setup proyek Android Kotlin + Jetpack Compose + Room (SQLCipher) + Keystore device binding.
  - Halaman Web Admin & Android untuk pembuatan grup Siaga dan pengelolaan anggota.
- **Dependencies:** Autentikasi Rukunin Core, `tenants`, `memberships`, `users` stabil.
- **Prioritas:** `P0 (Must)`.
- **Risiko & Mitigasi:** *Ketidaksesuaian skema role Core vs Siaga* -> diselesaikan dengan `siaga_group_members` yang merujuk `memberships.id`.
- **Acceptance Criteria:**
  - Warga RT A dapat mendaftarkan HP Android dan bergabung ke grup RT A, serta ditolak (`403`) saat mencoba mengakses UUID grup RT B.
  - Pengurus dapat menambah/mengeluarkan anggota dan mencabut perangkat yang hilang.

#### Phase 2 — Online Communication (PTT SFU, Chat, SOS, Location, Status)
- **Tujuan:** Menyediakan pengalaman komunikasi Rukunin Siaga yang 100% andal di kondisi internet sebelum masuk ke kompleksitas radio P2P lokal.
- **Deliverables:**
  - WebSocket Gateway (`/api/v1/siaga/ws`) + Redis Pub/Sub + floor control lock PTT.
  - Integrasi SFU (LiveKit/mediasoup) + `coturn` (STUN/TURN) untuk PTT Audio Online.
  - Fitur Chat Grup/DM terenkripsi E2EE, SOS Darurat (+ FCM High Priority & Escalation Worker), Location Sharing dengan indikator kesegaran, dan Status Keselamatan Warga.
  - Dashboard Siaga Online di Next.js Web & Android UI lengkap.
- **Dependencies:** Phase 1 selesai, Redis & node SFU/TURN aktif.
- **Prioritas:** `P0 (Must)`.
- **Risiko & Mitigasi:** *Latensi/audio putus di jaringan NAT seluler ketat* -> sediakan TURN server (`coturn`) di region Asia Tenggara.
- **Acceptance Criteria:**
  - 10+ perangkat dapat melakukan PTT bergantian dengan floor control tunggal tanpa tabrakan audio.
  - Sinyal SOS tiba ke seluruh anggota grup via WS/FCM dalam `< 3 detik`, mendukung ACK, dan memicu eskalasi otomatis bila tidak di-ACK sesuai konfigurasi.
  - Lokasi selalu menampilkan label `realtime`, `last_known`, atau `expired` secara akurat.

#### Phase 3 — Offline Communication (Wi-Fi Direct + BLE Discovery)
- **Tujuan:** Memungkinkan komunikasi lokal tanpa internet antarperangkat Android dalam jangkauan langsung RT/Pos Ronda.
- **Deliverables:**
  - Android Foreground Service untuk manajemen radio (`WifiP2pManager` + BLE Scanner/Advertiser).
  - Mutual Auth Handshake berbasis Offline Membership Ticket + Noise/TLS lokal.
  - PTT Lokal berbasis Opus/UDP di atas cluster Wi-Fi Direct.
  - Chat Lokal & SOS Lokal via TCP terenkripsi di atas Wi-Fi Direct + BLE Micro-SOS Beacon fallback.
- **Dependencies:** Phase 1 & Phase 2 (model data, enkripsi, dan audio engine Opus sudah stabil).
- **Prioritas:** `P0 (Must)`.
- **Risiko & Mitigasi:** *Fragmentasi OEM Android (Xiaomi, Samsung, Oppo, Vivo) pada Wi-Fi Direct pairing & background throttling* -> sediakan prototype terfokus di Phase 3 awal pada minimal 3–4 merek HP fisik sebelum mengunci UI final.
- **Acceptance Criteria:**
  - Dua HP Android fisik tanpa kartu SIM/Wi-Fi router dapat saling menemukan, membentuk koneksi Wi-Fi Direct, melakukan PTT dua arah bergantian, mengirim chat teks, dan mengirim SOS lokal.

#### Phase 4 — Hybrid Synchronization & Store-and-Forward
- **Tujuan:** Menjembatani transisi mulus antara mode offline dan online tanpa kehilangan data atau duplikasi.
- **Deliverables:**
  - `Connection Arbiter` di Android untuk deteksi perpindahan jalur (`Online <-> Wi-Fi Direct <-> Offline`).
  - `local_outbox_queue` + `WorkManager` sync worker (`POST /sync/push`, `GET /sync/pull`).
  - Deduplikasi server berbasis `(tenant_id, sender_device_id, client_message_id)` dan `client_sos_id`.
  - Mekanisme resolusi konflik status keselamatan dan penutupan SOS offline-online.
- **Dependencies:** Phase 2 & Phase 3 selesai.
- **Prioritas:** `P0 (Must)`.
- **Risiko & Mitigasi:** *Race condition saat perangkat berganti dari Wi-Fi Direct ke 4G di tengah sesi PTT* -> hentikan sesi PTT aktif secara bersih (`termination_reason = 'disconnected'`) dan tampilkan tombol siap tekan ulang pada jalur baru.
- **Acceptance Criteria:**
  - Pesan chat & SOS yang dibuat saat perangkat offline tersimpan di SQLCipher, lalu otomatis masuk server dan diterima warga lain saat internet pulih tanpa entri ganda.

#### Phase 5 — Bridge / Relay (Evaluasi, Prototype & Uji Nyata)
- **Tujuan:** Memperluas jangkauan komunikasi warga secara realistis menggunakan perangkat perantara dengan kontrol baterai dan keamanan ketat.
- **Deliverables:**
  - **Mode A (Prioritas Tinggi):** *Online Gateway Bridge* — HP B menerima paket terenkripsi dari HP A via Wi-Fi Direct/BLE dan langsung mengunggahnya ke `POST /api/v1/siaga/relay/upload` lewat seluler.
  - **Mode B (Prototype Teruji):** *Offline Store-and-Forward Relay* — HP B menampung bundel di `local_relay_buffer` dengan `hop_count`, `max_hops <= 3`, `ttl_expires_at`, dan `local_seen_envelopes`, lalu meneruskan ke cluster C saat bertemu.
  - UI Pengaturan Bridge, aturan baterai, dan dashboard status bridge pengurus.
- **Dependencies:** Phase 3 & Phase 4 teruji stabil.
- **Prioritas:** `P1 (Should — Online Gateway dulu, kemudian DTN Multi-Hop)`.
- **Risiko & Mitigasi:** *Asumsi keliru bahwa Wi-Fi Direct bisa mesh real-time simultan* -> dibatasi tegas sebagai **Store-and-Forward DTN untuk SOS/Chat/Status**; PTT real-time multi-hop ditangguhkan sebagai Voice Note Relay bila belum terbukti stabil di perangkat nyata.
- **Acceptance Criteria:**
  - Skenario 3 perangkat fisik (HP A di luar jangkauan HP C/internet -> HP B di tengah -> HP C / server) berhasil meneruskan pesan/SOS tanpa loop, tanpa duplikasi, dan HP B tidak dapat membaca plaintext pesan jika berada di luar grup/DM.

#### Phase 6 — Production Readiness & Field Pilot
- **Tujuan:** Memastikan kesiapan keamanan, performa, ketahanan baterai, dan stabilitas operasional pilot RT nyata.
- **Deliverables:**
  - Audit keamanan & penetration test lintas-tenant/replay/relay.
  - Profiling baterai 8–12 jam pada beberapa tipe Android entry-level & mid-range.
  - Load testing WebSocket + Redis + SFU untuk simulasi jam sibuk/darurat RT/RW.
  - Runbook operasional, monitoring Prometheus/Grafana, dan pilot lapangan di lingkungan RT nyata.
- **Dependencies:** Phase 1–5 lulus uji fungsional.
- **Prioritas:** `P0 (Must sebelum rilis publik)`.
- **Acceptance Criteria:** Lulus 10 skenario uji nyata pada `15-TESTING-STRATEGY.md`, nol bug kritikal lintas-tenant, dan konsumsi baterai siaga sesuai batas target.

---

## 2. Definition of Done (Core & Siaga)

Sebuah fitur dinyatakan **DONE** hanya jika:
1. Spesifikasi bisnis, skema DB, dan kontrak API/WS telah mutakhir dan konsisten.
2. Validasi input, izin role/group, dan isolasi `tenant_id` ditegakkan di backend.
3. Penanganan loading, empty, error, offline-honest, dan success state tersedia di UI.
4. Automated unit & integration tests lulus.
5. **Khusus fitur hardware/offline Android (Wi-Fi Direct, BLE, Bridge, Hybrid Handoff):** **Wajib lulus pengujian pada minimal 2–3 perangkat Android fisik nyata** (bukan hanya emulator atau mock transport).
6. Audit log (`audit_logs` / `siaga_audit_logs`) tercatat untuk aksi sensitif.

---

## 3. Acceptance Criteria Ringkas Rukunin Core & Siaga

- **Core (Dipertahankan):** Tenant isolation ketat, tidak ada invoice periode ganda, pembayaran terverifikasi memperbarui invoice & ledger secara atomik, laporan cocok dengan ledger, tanpa data pribadi di laporan publik.
- **Siaga (Tambahan):**
  - PTT tidak pernah membiarkan dua pembicara aktif menguasai channel yang sama bersamaan (*floor lock* tunggal).
  - SOS tidak pernah menampilkan status `"Terkirim"` sebelum menerima konfirmasi peer/bridge atau server.
  - Perpindahan jaringan Offline <-> Online menyinkronkan antrean lokal tanpa duplikasi (`client_message_id` / `client_sos_id`).
  - Perangkat yang dicabut (`revoked`) tertolak di server secara instan dan di offline peer setelah sinkronisasi CRL/rotasi epoch kunci.
