# 17 — Implementation Backlog (Rukunin Siaga)

Backlog ini memecah pengembangan Rukunin Siaga menjadi task teknis terukur per Phase. Status kematangan setiap item ditandai secara jujur:
- `[PROVEN BASELINE]` — Memakai pola yang sudah tervalidasi di arsitektur Rukunin Core/standar.
- `[DESIGNED]` — Spesifikasi siap diimplementasikan.
- `[NEEDS PROTOTYPE]` — Wajib didahului spike/prototype di perangkat Android fisik nyata sebelum produksi.

---

## Phase 1 — Foundation & Integrasi Akun (P0 — Must)

| Task ID | Epic | Deskripsi Teknis | Dependensi | Status | Acceptance Gate |
|---|---|---|---|---|---|
| **SGA-101** | Database | Buat migrasi Alembic untuk 18 tabel `siaga_*`, composite index `tenant_id`, dan kebijakan PostgreSQL RLS | Core DB stabil | `[DESIGNED]` | Migration `upgrade/downgrade` bersih; query lintas tenant diblokir oleh RLS. |
| **SGA-102** | Backend | Implementasi modul `siaga_devices`: register, challenge nonce, Ed25519 verify, penerbitan *Offline Membership Ticket* & revoke + CRL | SGA-101 | `[DESIGNED]` | Test API register, verify, revoke, dan penolakan signature palsu lulus. |
| **SGA-103** | Backend | Implementasi modul `siaga_groups`: CRUD grup, channel default, manajemen `siaga_group_members`, izin granular, & `siaga_audit_logs` | SGA-101 | `[DESIGNED]` | `rt_chair` dapat mengelola grup; warga non-anggota ditolak `403`. |
| **SGA-104** | Android | Setup project Kotlin + Jetpack Compose + Hilt + Room + SQLCipher + Android Keystore wrapper + tema Rukunin (`#173C35`, `#2E765D`, `#DC2626`) | — | `[PROVEN BASELINE]` | DB SQLCipher gagal dibuka tanpa Keystore; UI baseline jalan di Android 10–15. |
| **SGA-105** | Android & Web | Alur aktivasi perangkat Siaga dari akun Rukunin yang login + UI pengelolaan grup & anggota untuk pengurus | SGA-102, SGA-103, SGA-104 | `[DESIGNED]` | Perangkat terdaftar muncul di web admin pengurus dan dapat dicabut. |

---

## Phase 2 — Online Communication (P0 — Must)

| Task ID | Epic | Deskripsi Teknis | Dependensi | Status | Acceptance Gate |
|---|---|---|---|---|---|
| **SGA-201** | Realtime | Bangun FastAPI WebSocket Gateway (`/api/v1/siaga/ws`) dengan Redis Pub/Sub per `(tenant_id, group_id)` & heartbeat presence (`siaga_sessions`) | SGA-101, Redis | `[DESIGNED]` | Multi-worker WS menyiarkan event secara real-time tanpa kebocoran antar-tenant. |
| **SGA-202** | PTT Online | Implementasi floor control lock Redis (`ptt.request`, `ptt.granted`, `ptt.denied`, `ptt.started`, `ptt.stopped`), preemption darurat, & `siaga_ptt_sessions` | SGA-201 | `[DESIGNED]` | Simulasi 5 request PTT bersamaan hanya meloloskan 1 pembicara; timeout melepas lock. |
| **SGA-203** | PTT Media | Deploy LiveKit SFU + `coturn` STUN/TURN & integrasi endpoint `POST /ptt/token` + Android LiveKit Audio Track + layar Walkie-Talkie Compose | SGA-202 | `[PROVEN BASELINE]` | PTT online antar 2+ HP pada jaringan 4G berbeda operator terdengar jernih (`< 350 ms`). |
| **SGA-204** | Chat E2EE | Implementasi modul `siaga_chat` (`POST/GET messages`, batch `receipts`), Sender Key / X25519 E2EE di Android, & UI Chat | SGA-201, SGA-104 | `[DESIGNED]` | Server PostgreSQL hanya menyimpan `ciphertext_payload`; deduplikasi `client_message_id` bekerja. |
| **SGA-205** | SOS Online | Implementasi modul `siaga_sos` (`/sos`, `/ack`, `/respond`, `/resolve`, `/escalate`), `sos_escalation_worker`, FCM High-Priority, & UI SOS Hold 2 detik | SGA-201 | `[DESIGNED]` | SOS tiba via WS/FCM `< 3 dtk`; eskalasi otomatis berjalan setelah `sos_escalation_sec`. |
| **SGA-206** | Location & Status | Implementasi `siaga_location` (`share`, `updates`, `freshness_state`, purge job 24 jam) & `siaga_member_status` + Peta Anggota & Dashboard Web Siaga | SGA-201 | `[DESIGNED]` | Peta membedakan `realtime`, `last_known`, `expired`; tombol stop share langsung menghentikan update. |

---

## Phase 3 — Offline Communication (Wi-Fi Direct + BLE) (P0 — Must)

| Task ID | Epic | Deskripsi Teknis | Dependensi | Status | Acceptance Gate |
|---|---|---|---|---|---|
| **SGA-301** | Spike / R&D | Uji coba lapangan komparatif (`OTD-01`): `WifiP2pManager + BLE` vs `Nearby Connections API` pada 3+ merek HP Android fisik | SGA-104 | `[NEEDS PROTOTYPE]` | Laporan benchmark latensi pairing, koeksistensi 4G, dan stabilitas OEM terdokumentasi. |
| **SGA-302** | Offline Discovery | Implementasi `BleDiscoveryManager` (rotating `tenant_hint_hash`, `ephemeral_device_hash`, `sos_active` flag) & permission UX Android 12–15 | SGA-301 | `[NEEDS PROTOTYPE]` | Dua HP fisik saling mendeteksi via BLE dengan konsumsi baterai minimal. |
| **SGA-303** | Offline Link & Auth | Implementasi `SiagaForegroundService` + Wi-Fi Direct Group + Mutual Auth lokal (Noise/TLS + verifikasi Offline Membership Ticket & CRL) | SGA-302, SGA-102 | `[NEEDS PROTOTYPE]` | Koneksi lokal menolak tiket RT berbeda atau perangkat `revoked`. |
| **SGA-304** | Offline PTT | Implementasi `AudioRecord -> Opus 20ms -> ChaCha20-Poly1305 -> UDP Lokal -> JitterBuffer -> AudioTrack` + local TCP floor control | SGA-303 | `[NEEDS PROTOTYPE]` | Lulus skenario **TC-01** dan **TC-02** pada perangkat fisik tanpa internet. |
| **SGA-305** | Offline Chat & SOS | Pengiriman Chat & SOS lokal melalui TCP CBOR/Protobuf + BLE Micro-SOS Beacon fallback + indikator UI offline jujur | SGA-303 | `[NEEDS PROTOTYPE]` | Lulus skenario **TC-03** (termasuk status jujur *"Tersimpan Lokal"* saat 0 peer). |

---

## Phase 4 — Hybrid Synchronization & Store-and-Forward (P0 — Must)

| Task ID | Epic | Deskripsi Teknis | Dependensi | Status | Acceptance Gate |
|---|---|---|---|---|---|
| **SGA-401** | Android Core | Bangun `ConnectionArbiter` untuk deteksi otomatis & transisi mulus `Online <-> Wi-Fi Direct <-> Offline Total` | SGA-201, SGA-303 | `[NEEDS PROTOTYPE]` | Lulus skenario **TC-08** dan **TC-09** tanpa crash atau kehilangan sesi UI. |
| **SGA-402** | Sync Engine | Implementasi `local_outbox_queue`, `WorkManager` `SiagaSyncWorker`, dan endpoint `POST /sync/push` + `GET /sync/pull` | SGA-204, SGA-205, SGA-401 | `[DESIGNED]` | Lulus skenario **TC-04** dan **TC-05** dengan deduplikasi 100%. |
| **SGA-403** | Conflict Handling | Implementasi state machine rekonsiliasi SOS (`triggered < ack < resolved`) & timestamp status keselamatan warga saat reconnect | SGA-402 | `[DESIGNED]` | Unit & integration tests skenario konflik offline/online lulus semua. |

---

## Phase 5 — Bridge / Relay (P1 — Should)

| Task ID | Epic | Deskripsi Teknis | Dependensi | Status | Acceptance Gate |
|---|---|---|---|---|---|
| **SGA-501** | Bridge Gateway | Implementasi **Online Gateway Bridge**: HP B meneruskan paket E2EE dari HP A (offline) ke `POST /api/v1/siaga/relay/upload` lewat seluler B | SGA-305, SGA-402 | `[NEEDS PROTOTYPE]` | SOS dari HP blank-spot berhasil masuk ke dashboard RT melalui HP tetangga dengan verifikasi `origin_signature`. |
| **SGA-502** | DTN Multi-Hop | Implementasi `local_relay_buffer`, `local_seen_envelopes`, aturan `hop_count <= max_hops (3)`, `ttl_expires_at`, dan `RELAY_HANDOFF_ACK` | SGA-501 | `[NEEDS PROTOTYPE]` | Lulus skenario **TC-06** dan **TC-07** pada 3 perangkat Android fisik nyata. |
| **SGA-503** | Bridge UX & Safety | UI Pengaturan Bridge (ambang baterai 30%/50%, kuota buffer 10 MB, mode jeda) + panel monitoring `siaga_bridge_nodes` di Web Admin | SGA-502 | `[DESIGNED]` | Bridge otomatis berhenti menerima relay baru saat baterai turun melewati ambang. |

---

## Phase 6 — Production Readiness & Field Pilot (P0 — Must sebelum rilis)

| Task ID | Epic | Deskripsi Teknis | Dependensi | Status | Acceptance Gate |
|---|---|---|---|---|---|
| **SGA-601** | Security Audit | Audit penetrasi lintas-tenant (`TC-10`), replay attack test, audit enkripsi lokal SQLCipher & capture traffic Wi-Fi Direct | Phase 1–5 | `[DESIGNED]` | Nol temuan High/Critical pada isolasi tenant, E2EE relay, dan replay defense. |
| **SGA-602** | Performance & Battery | Uji beban 100+ user/tenant di WS + SFU serta uji baterai lapangan 8 jam pada minimal 3 perangkat warga | Phase 1–5 | `[NEEDS PROTOTYPE]` | Konsumsi baterai standby BLE `<= 6% / 8 jam`; latensi SOS `< 3 dtk` di beban puncak. |
| **SGA-603** | Pilot RT | Uji coba lapangan 14 hari pada 1 RT mitra (simulasi ronda malam & latihan tanggap darurat) + penyempurnaan UX | SGA-601, SGA-602 | `[NEEDS PROTOTYPE]` | Seluruh 10 skenario (`TC-01` s.d. `TC-10`) terverifikasi di lingkungan RT nyata. |
