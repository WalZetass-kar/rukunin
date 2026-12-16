# 04 — API Specification

## 1. Konvensi Umum

- **Base path Rukunin Core:** `/api/v1`
- **Base path Rukunin Siaga:** `/api/v1/siaga`
- **WebSocket Siaga:** `WSS /api/v1/siaga/ws`
- **Format:** JSON (kecuali streaming audio PTT yang berjalan via WebRTC SFU SRTP/DTLS atau UDP lokal).
- **Transport:** HTTPS / WSS wajib di produksi.
- **Authentication:** `Authorization: Bearer <access_token>` (ditambah header `X-Device-UUID` dan `X-Device-Signature` pada endpoint sensitif Rukunin Siaga).
- **Pagination:** Query parameter `page` (default `1`) dan `page_size` (default `20`, max `100`) atau cursor-based (`cursor`, `limit`) untuk timeline pesan chat & sync.
- **Timestamp:** ISO 8601 UTC (`2026-12-11T10:15:00Z`).
- **Uang (Core):** String decimal (`"50000.00"`) agar bebas error pembulatan floating point.
- **Tenant Isolation:** `tenant_id` **tidak pernah** dipercaya dari request body; server menurunkannya dari membership aktif pada token tervalidasi.

### Format Error Standar

```json
{
  "error": {
    "code": "FORBIDDEN_GROUP_ACCESS",
    "message": "Anda tidak memiliki izin akses ke grup Siaga ini.",
    "request_id": "req_01JEVK9X8B2P7M",
    "details": null
  }
}
```

---

## 2. Endpoint Rukunin Core (Ringkasan Baseline — Dipertahankan)

| Domain | Method & Path | Keterangan |
|---|---|---|
| **Auth** | `POST /api/v1/auth/register-admin`, `POST /auth/login`, `POST /auth/refresh`, `POST /auth/logout`, `GET /auth/me`, `POST /auth/password/forgot`, `POST /auth/password/reset` | Autentikasi akun utama Rukunin |
| **Tenant & Membership** | `GET/PATCH /api/v1/tenant`, `GET /memberships`, `PATCH /memberships/{id}/role`, `POST /invitations`, `POST /invitations/validate`, `POST /join-requests`, `POST /join-requests/{id}/approve`, `POST /join-requests/{id}/reject` | Manajemen organisasi RT/RW dan undangan warga |
| **Households & Residents** | `GET/POST /api/v1/households`, `GET/PATCH /households/{id}`, `GET/POST /residents`, `PATCH /residents/{id}`, `POST /residents/import`, `GET /residents/me` | Pendataan rumah dan warga |
| **Fees & Invoices** | `GET/POST /api/v1/cash-accounts`, `GET/POST /fee-types`, `PATCH /fee-types/{id}`, `POST /invoices/generate`, `GET /invoices`, `GET /invoices/{id}`, `POST /invoices/{id}/cancel`, `GET /resident/invoices` | Akun kas, tarif, tagihan periodik |
| **Payments, Expenses & Ledger** | `POST/GET /api/v1/payments`, `GET /payments/{id}`, `POST /payments/{id}/verify|reject|reverse`, `GET /ledger/entries`, `GET /ledger/balances`, `POST /expenses`, `POST /expenses/{id}/submit|approve|reject|post` | Pencatatan & ledger immutable |
| **Reports & Announcements** | `GET /api/v1/reports/summary|cash-flow|arrears|export`, `GET/POST /announcements`, `PATCH /announcements/{id}` | Laporan dan pengumuman |

---

## 3. REST API Rukunin Siaga (`/api/v1/siaga`)

### 3.1 Device Registration & Device Authentication

| Method | Endpoint | Tujuan | Auth & Otorisasi | Rate Limit |
|---|---|---|---|---|
| `POST` | `/api/v1/siaga/devices/register` | Mendaftarkan perangkat & kunci publik X25519/Ed25519 | Bearer Token (`active` membership) | 10 req/menit/user |
| `POST` | `/api/v1/siaga/devices/challenge` | Meminta nonce acak untuk bukti kepemilikan kunci privat Keystore | Bearer Token + `device_uuid` | 20 req/menit/device |
| `POST` | `/api/v1/siaga/devices/verify` | Memverifikasi tanda tangan Ed25519 dan menerbitkan *Offline Membership Ticket* | Bearer Token | 20 req/menit/device |
| `GET` | `/api/v1/siaga/devices` | Daftar perangkat milik user (atau semua perangkat tenant untuk `rt_chair`) | `resident` (milik sendiri) / `rt_chair` (tenant) | 60 req/menit |
| `PATCH` | `/api/v1/siaga/devices/{id}` | Memperbarui `fcm_token`, kapabilitas radio, atau nama perangkat | Pemilik perangkat atau `rt_chair` | 30 req/menit |
| `POST` | `/api/v1/siaga/devices/{id}/revoke` | Mencabut kepercayaan perangkat yang hilang/dicuri | Pemilik perangkat atau `rt_chair` | 10 req/menit |

#### Contoh `POST /api/v1/siaga/devices/register`
**Request:**
```json
{
  "device_uuid": "9c3f8b2a-4d1e-4b78-9f12-71c89a3e5501",
  "device_name": "Samsung Galaxy A15 - Pak Andi",
  "platform": "android",
  "os_version": "Android 14",
  "app_version": "1.2.0",
  "public_identity_key": "base64:x25519_pub_k8f9a...",
  "public_signing_key": "base64:ed25519_pub_3c12b...",
  "fcm_token": "fcm_token_xyz...",
  "supports_wifi_direct": true,
  "supports_ble": true,
  "supports_wifi_aware": false,
  "battery_optimization_exempt": true
}
```
**Response (`201 Created`):**
```json
{
  "device": {
    "id": "5b1f0e3a-229c-4e82-9a10-1a2b3c4d5e6f",
    "tenant_id": "11111111-2222-3333-4444-555555555555",
    "user_id": "aaaa1111-bbbb-2222-cccc-333344445555",
    "device_uuid": "9c3f8b2a-4d1e-4b78-9f12-71c89a3e5501",
    "trust_status": "trusted",
    "offline_ticket": {
      "ticket_version": 1,
      "expires_at": "2026-12-18T10:00:00Z",
      "signature": "base64:server_ed25519_sig..."
    }
  }
}
```
**Error (`403 Forbidden` / `422 Unprocessable Entity`):**
```json
{
  "error": {
    "code": "INVALID_PUBLIC_KEY",
    "message": "Format public_signing_key tidak valid.",
    "request_id": "req_01JEVK..."
  }
}
```

---

### 3.2 Group & Member Management

| Method | Endpoint | Tujuan | Auth & Otorisasi | Rate Limit |
|---|---|---|---|---|
| `GET` | `/api/v1/siaga/groups` | Daftar grup Siaga yang diikuti pengguna (atau semua grup tenant untuk `rt_chair`) | Anggota aktif tenant | 60 req/menit |
| `POST` | `/api/v1/siaga/groups` | Membuat grup Siaga baru + channel default | `rt_chair` atau `staff` berizin | 15 req/menit |
| `GET` | `/api/v1/siaga/groups/{id}` | Detail grup, konfigurasi PTT/SOS, dan daftar channel | Anggota aktif grup / `rt_chair` | 60 req/menit |
| `PATCH` | `/api/v1/siaga/groups/{id}` | Mengubah kebijakan grup (`ptt_max_duration_sec`, `sos_escalation_sec`, `bridge_enabled`) | `rt_chair` atau `group_admin` | 20 req/menit |
| `GET` | `/api/v1/siaga/groups/{id}/members` | Daftar anggota grup beserta `group_role`, izin, & status keselamatan terbaru | Anggota aktif grup / `rt_chair` | 60 req/menit |
| `POST` | `/api/v1/siaga/groups/{id}/members` | Menambahkan warga tenant ke dalam grup | `rt_chair` atau `group_admin` | 30 req/menit |
| `PATCH` | `/api/v1/siaga/groups/{id}/members/{member_id}` | Mengubah `group_role`, `can_ptt`, `can_act_as_bridge`, atau mute | `rt_chair` atau `group_admin` | 30 req/menit |
| `DELETE` | `/api/v1/siaga/groups/{id}/members/{member_id}` | Mengeluarkan anggota dari grup (soft status `removed` + rotasi key epoch) | `rt_chair` atau `group_admin` | 20 req/menit |
| `GET` | `/api/v1/siaga/groups/{id}/channels` | Mengambil channel komunikasi grup | Anggota aktif grup | 60 req/menit |
| `POST` | `/api/v1/siaga/groups/{id}/channels` | Menambah channel khusus (mis. Pos 1, Pos 2) | `rt_chair` atau `group_admin` | 15 req/menit |

---

### 3.3 PTT Signaling & SFU Session

| Method | Endpoint | Tujuan | Auth & Otorisasi | Rate Limit |
|---|---|---|---|---|
| `POST` | `/api/v1/siaga/ptt/token` | Menerbitkan token room SFU LiveKit/mediasoup untuk grup/channel aktif | Anggota aktif grup dengan `can_ptt = true` atau listener aktif | 20 req/menit |
| `POST` | `/api/v1/siaga/ptt/floor/request` | Meminta hak bicara (*floor control* fallback HTTP bila WS delay) | Anggota aktif dengan `can_ptt = true` & tidak dimute | 30 req/menit |
| `POST` | `/api/v1/siaga/ptt/floor/release` | Melepas hak bicara dan mencatat durasi di `siaga_ptt_sessions` | Pembicara aktif / `group_admin` | 30 req/menit |
| `GET` | `/api/v1/siaga/ptt/sessions` | Riwayat metadata sesi PTT grup (tanpa rekaman audio) | Anggota aktif grup / `rt_chair` | 60 req/menit |

#### Contoh `POST /api/v1/siaga/ptt/token`
**Request:**
```json
{
  "group_id": "22222222-aaaa-4444-bbbb-666666666666",
  "channel_id": "33333333-cccc-4444-dddd-777777777777"
}
```
**Response (`200 OK`):**
```json
{
  "sfu_url": "wss://media.rukunin.id",
  "room_name": "tenant_1111_channel_3333",
  "participant_token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
  "can_publish": true,
  "max_duration_sec": 30,
  "expires_at": "2026-12-11T11:00:00Z"
}
```

---

### 3.4 Chat & Message Receipts

| Method | Endpoint | Tujuan | Auth & Otorisasi | Rate Limit |
|---|---|---|---|---|
| `GET` | `/api/v1/siaga/groups/{id}/messages` | Mengambil riwayat pesan terenkripsi (cursor pagination `before_ts`) | Anggota aktif grup | 60 req/menit |
| `POST` | `/api/v1/siaga/groups/{id}/messages` | Mengirim pesan chat/lokasi secara idempoten (`client_message_id`) | Anggota aktif grup | 60 req/menit |
| `POST` | `/api/v1/siaga/messages/receipts/batch` | Memperbarui status `delivered` atau `read` secara batch | Anggota penerima yang berhak | 60 req/menit |

#### Contoh `POST /api/v1/siaga/groups/{id}/messages`
**Request:**
```json
{
  "client_message_id": "f47ac10b-58cc-4372-a567-0e02b2c3d479",
  "channel_id": "33333333-cccc-4444-dddd-777777777777",
  "message_type": "text",
  "encryption_scheme": "e2ee_xchacha20",
  "ciphertext_payload": "base64:nonce24_ciphertext_tag...",
  "sender_signature": "base64:ed25519_sig...",
  "metadata_json": {
    "key_epoch": 3
  },
  "origin_mode": "online",
  "origin_created_at": "2026-12-11T10:15:12Z"
}
```
**Response (`201 Created` / `200 OK` jika duplikat idempoten):**
```json
{
  "message": {
    "id": "8a91c201-7f4e-4b21-90aa-4120c9910021",
    "client_message_id": "f47ac10b-58cc-4372-a567-0e02b2c3d479",
    "server_received_at": "2026-12-11T10:15:12.410Z",
    "deduplicated": false
  }
}
```

---

### 3.5 SOS Darurat & Acknowledgment

| Method | Endpoint | Tujuan | Auth & Otorisasi | Rate Limit |
|---|---|---|---|---|
| `POST` | `/api/v1/siaga/sos` | Memicu sinyal SOS baru secara idempoten (`client_sos_id`) | Anggota aktif grup dengan `can_send_sos = true` | 5 req/menit/user (anti-spam) |
| `GET` | `/api/v1/siaga/sos` | Daftar SOS aktif & riwayat insiden di tenant/grup | Anggota grup terkait / `rt_chair` / `staff` berizin | 60 req/menit |
| `GET` | `/api/v1/siaga/sos/{id}` | Detail lengkap insiden SOS + daftar respons (`siaga_sos_responses`) | Anggota grup terkait / `rt_chair` | 60 req/menit |
| `POST` | `/api/v1/siaga/sos/{id}/ack` | Mengonfirmasi penerimaan sinyal SOS | Anggota grup / koordinator / `rt_chair` | 30 req/menit |
| `POST` | `/api/v1/siaga/sos/{id}/respond` | Melaporkan aksi (`en_route`, `on_site`, `note`) + ETA | Anggota grup / koordinator / `rt_chair` | 30 req/menit |
| `POST` | `/api/v1/siaga/sos/{id}/resolve` | Menutup SOS (`resolved`, `false_alarm`, `cancelled`) | Pelapor (hanya `cancelled`) atau `coordinator`/`group_admin`/`rt_chair` | 15 req/menit |
| `POST` | `/api/v1/siaga/sos/{id}/escalate` | Eskalasi manual ke level pengurus lebih tinggi | `coordinator`, `group_admin`, `rt_chair` | 10 req/menit |

#### Contoh `POST /api/v1/siaga/sos`
**Request:**
```json
{
  "group_id": "22222222-aaaa-4444-bbbb-666666666666",
  "client_sos_id": "c7b8d910-12ab-4cd5-89ef-001122334455",
  "emergency_type": "fire",
  "severity": "critical",
  "title": "Kebakaran dapur rumah Blok C-12",
  "description": "Api muncul dari tabung gas, butuh bantuan warga segera.",
  "latitude": -6.241586,
  "longitude": 106.842119,
  "accuracy_meters": 12,
  "location_freshness": "realtime",
  "origin_mode": "online",
  "triggered_at": "2026-12-11T10:18:00Z"
}
```
**Response (`201 Created`):**
```json
{
  "sos_alert": {
    "id": "d1122334-5566-4778-99aa-bbccddeeff00",
    "status": "triggered",
    "escalation_level": 0,
    "next_escalation_at": "2026-12-11T10:20:00Z",
    "notified_member_count": 42,
    "server_received_at": "2026-12-11T10:18:00.320Z"
  }
}
```

---

### 3.6 Location Sharing & Member Safety Status

| Method | Endpoint | Tujuan | Auth & Otorisasi | Rate Limit |
|---|---|---|---|---|
| `POST` | `/api/v1/siaga/location/share` | Memulai sesi berbagi lokasi (`timed_live` / `patrol_shift`) dengan durasi terbatas | Anggota grup dengan `can_share_location = true` | 20 req/menit |
| `DELETE` | `/api/v1/siaga/location/share/{id}` | Menghentikan sesi berbagi lokasi segera | Pemilik sesi atau `rt_chair` | 20 req/menit |
| `POST` | `/api/v1/siaga/location/updates` | Mengirim koordinat terbaru terkait sesi aktif | Pemilik sesi aktif | 12 req/menit (min interval 5 detik) |
| `GET` | `/api/v1/siaga/groups/{id}/locations` | Mengambil lokasi aktif anggota grup beserta label `realtime`/`last_known`/`expired` | Anggota aktif grup | 30 req/menit |
| `PUT` | `/api/v1/siaga/status/me` | Memperbarui status keselamatan warga (`safe`, `need_help`, `injured`, `unknown`) | Pengguna aktif | 20 req/menit |
| `GET` | `/api/v1/siaga/groups/{id}/statuses` | Daftar status keselamatan anggota grup beserta `is_stale` | Anggota aktif grup | 60 req/menit |

---

### 3.7 Bridge, Synchronization & Audit Logs

| Method | Endpoint | Tujuan | Auth & Otorisasi | Rate Limit |
|---|---|---|---|---|
| `POST` | `/api/v1/siaga/bridges/register` | Mendaftarkan perangkat sebagai node Bridge sesuai kebijakan baterai | Anggota dengan `can_act_as_bridge = true` / `rt_chair` | 10 req/menit |
| `GET` | `/api/v1/siaga/bridges` | Melihat daftar node Bridge aktif & kesehatannya | Anggota grup / `rt_chair` | 60 req/menit |
| `PATCH` | `/api/v1/siaga/bridges/{id}` | Mengubah mode bridge, batas baterai, atau jeda node | Pemilik node atau `rt_chair` | 20 req/menit |
| `POST` | `/api/v1/siaga/relay/upload` | Mengunggah bundel amplop terenkripsi yang diteruskan oleh Bridge (`Online Gateway`) | Node Bridge aktif tervalidasi | 30 req/menit |
| `POST` | `/api/v1/siaga/sync/push` | Mengirim batch pesan/SOS/status dari `local_outbox_queue` saat baru online | Perangkat terdaftar & trusted | 30 req/menit |
| `GET` | `/api/v1/siaga/sync/pull?since=<ISO8601>` | Menarik delta pesan, SOS, respons, status, dan CRL revocation sejak cursor terakhir | Perangkat terdaftar & trusted | 60 req/menit |
| `GET` | `/api/v1/siaga/audit-logs` | Mengambil audit log operasional Siaga | `rt_chair` atau `group_admin` (terbatas grupnya) | 30 req/menit |

#### Contoh `POST /api/v1/siaga/relay/upload`
**Request:**
```json
{
  "bridge_node_id": "7777aaaa-1111-4444-8888-9999bbbbcccc",
  "envelopes": [
    {
      "envelope_id": "e9012345-abcd-4123-90ef-111122223333",
      "origin_device_id": "4444dddd-2222-4555-8666-7777eeee8888",
      "group_id": "22222222-aaaa-4444-bbbb-666666666666",
      "payload_type": "sos",
      "hop_count": 1,
      "max_hops": 2,
      "ttl_expires_at": "2026-12-11T12:00:00Z",
      "encrypted_payload": "base64:xchacha20_relay_ciphertext...",
      "origin_signature": "base64:ed25519_origin_sig..."
    }
  ]
}
```
**Response (`200 OK`):**
```json
{
  "processed": [
    {
      "envelope_id": "e9012345-abcd-4123-90ef-111122223333",
      "status": "accepted_and_dispatched",
      "duplicate": false
    }
  ],
  "rejected": []
}
```

---

## 4. Spesifikasi WebSocket (`WSS /api/v1/siaga/ws`)

Setiap pesan WebSocket menggunakan amplop JSON standar:
```json
{
  "event": "chat.message",
  "event_id": "uuid",
  "tenant_id": "uuid",
  "sent_at": "2026-12-11T10:15:12Z",
  "data": {}
}
```

### 4.1 Daftar Event Resmi

| Event Name | Arah | Deskripsi & Payload Inti (`data`) |
|---|---|---|
| `ptt.request` | Client -> Server | Meminta hak bicara PTT: `group_id`, `channel_id`, `priority` (`normal`/`urgent`/`emergency`), `client_session_id` |
| `ptt.granted` | Server -> Client | Hak bicara diberikan: `ptt_session_id`, `channel_id`, `speaker_user_id`, `max_duration_sec`, `expires_at` |
| `ptt.denied` | Server -> Client | Hak bicara ditolak (channel sibuk/dimute): `channel_id`, `reason`, `current_speaker_user_id` |
| `ptt.started` | Server -> Broadcast Grup | Informasi ke anggota bahwa pembicara mulai TX: `ptt_session_id`, `channel_id`, `speaker_user_id`, `speaker_name`, `priority` |
| `ptt.stopped` | Bidirectional | Transmisi berakhir (dilepas/timeout/preempted): `ptt_session_id`, `channel_id`, `duration_ms`, `termination_reason` |
| `chat.message` | Bidirectional | Pengiriman/broadcast pesan chat terenkripsi (`id`, `client_message_id`, `group_id`, `sender_user_id`, `message_type`, `ciphertext_payload`, `origin_created_at`) |
| `chat.received` | Bidirectional | Konfirmasi penerimaan/pembacaan: `message_id`, `recipient_user_id`, `status` (`delivered`/`read`), `timestamp` |
| `sos.created` | Bidirectional | Sinyal SOS baru dibuat atau di-broadcast ke grup: `sos_alert_id`, `group_id`, `sender_user_id`, `emergency_type`, `latitude`, `longitude`, `location_freshness`, `triggered_at` |
| `sos.acknowledged` | Bidirectional | Anggota/pengurus menerima & merespons SOS: `sos_alert_id`, `responder_user_id`, `response_type`, `eta_minutes`, `responded_at` |
| `sos.escalated` | Server -> Broadcast Pengurus | Eskalasi otomatis bila belum di-ACK: `sos_alert_id`, `escalation_level`, `reason` |
| `sos.resolved` | Server -> Broadcast Grup | Penutupan insiden SOS: `sos_alert_id`, `status`, `resolved_by_user_id`, `resolution_note` |
| `location.updated` | Bidirectional | Pembaruan koordinat sementara: `group_id`, `user_id`, `latitude`, `longitude`, `accuracy_meters`, `freshness_state`, `expires_at` |
| `member.status_changed` | Bidirectional | Perubahan status keselamatan warga: `user_id`, `safety_status`, `status_note`, `client_updated_at`, `expires_at` |
| `device.connected` | Server -> Broadcast/Admin | Perangkat masuk sesi online: `device_id`, `user_id`, `connection_mode` |
| `device.disconnected` | Server -> Broadcast/Admin | Perangkat putus dari WebSocket: `device_id`, `user_id`, `last_seen_at` |
| `bridge.message_forwarded` | Bidirectional | Telemetri non-rahasia bahwa amplop diteruskan oleh bridge: `envelope_id`, `bridge_node_id`, `hop_count`, `target_scope`, `forwarded_at` |
