# 07 — Backend API Integration Contract

Dokumen ini mendefinisikan kontrak integrasi **Rukunin Android Native** dengan backend Express + Drizzle ORM + PostgreSQL + `ws` yang berjalan saat ini ([server.ts](../../server.ts), [src/server/routes.ts](../../src/server/routes.ts), [src/server/siagaRoutes.ts](../../src/server/siagaRoutes.ts), [src/server/siagaWs.ts](../../src/server/siagaWs.ts), [src/middleware/auth.ts](../../src/middleware/auth.ts)).

> **Aturan Kejujuran Kontrak:**
> 1. Seluruh endpoint berstatus **`[LIVE]`** sudah tersedia dan terverifikasi di kode backend saat ini.
> 2. Endpoint atau kapabilitas yang dibutuhkan Android Native namun **belum tersedia** di kode Express saat ini ditandai secara eksplisit sebagai **`[PROPOSED API]`** beserta alasan dan desain payload yang diusulkan.
> 3. **Konvensi Casing Wajib:**
>    - **REST API (`/api/v1/*` dan `/api/v1/siaga/*`):** memakai **`camelCase`** mengikuti keluaran Drizzle ORM.
>    - **WebSocket (`WSS /api/v1/siaga/ws`):** memakai **`snake_case`** pada envelope dan field `data`.

---

## 1. Konvensi Global & Header Autentikasi

- **Base URL REST:**
  - Dev Emulator: `http://10.0.2.2:3000/api/v1/`
  - Production: `https://api.rukunin.id/api/v1/`
- **URL WebSocket Siaga:** `wss://<host>/api/v1/siaga/ws`
- **Header Wajib (Authenticated Endpoints):**
  - `Authorization: Bearer <token>` — Token HMAC-SHA256 `local.<payload>.<sig>` (masa berlaku 7 hari dari `/auth/login` atau `/auth/register`) **atau** Firebase ID Token.
  - `X-Tenant-Id: <uuid>` *(Opsional)* — Memilih lingkungan RT aktif bila pengguna memiliki > 1 membership `active` (`src/middleware/auth.ts:137`). Jika tidak dikirim, server memilih membership aktif terbaru.
  - `Idempotency-Key: <uuid>` *(Disarankan untuk `POST /payments` dan `POST /resident/payments`)* — Mencegah duplikasi pembayaran saat retry jaringan.
- **Format Uang:** String desimal presisi `"50000.00"` (server memakai aritmetika integer `sen` di `src/server/finance.ts`).
- **Format Error Standar Server:**
  ```json
  {
    "error": {
      "code": "INVALID_CREDENTIALS",
      "message": "Email atau kata sandi salah."
    }
  }
  ```

---

## 2. Kontrak Endpoint Rukunin Core (`/api/v1`)

### 2.1 Authentication & Device Session

| Status | Method & Path | Auth / Permission | Deskripsi |
|---|---|---|---|
| **`[LIVE]`** | `GET /api/v1/health` | Public | Cek kesehatan layanan `{ status, service, timestamp }`. |
| **`[LIVE]`** | `POST /api/v1/auth/register` | Public | Daftar akun lokal PostgreSQL -> return `201 { token, user }`. |
| **`[LIVE]`** | `POST /api/v1/auth/login` | Public | Login email/password lokal -> return `200 { token, user }`. |
| **`[LIVE]`** | `POST /api/v1/auth/demo-login` | Dev / Non-Prod (`ALLOW_LOCAL_DEMO_AUTH`) | Login cepat akun demo `{ role: "rt_chair" | "resident" }` -> `{ token, user }`. |
| **`[LIVE]`** | `GET /api/v1/auth/me` | Bearer Token | Profil user + daftar `memberships` aktif beserta info tenant. |
| **`[PROPOSED API]`** | `POST /api/v1/auth/refresh` | Refresh Token | Token lokal saat ini berlaku 7 hari tanpa rotasi refresh token; diperlukan agar sesi Android aman jangka panjang tanpa menyimpan password di perangkat. |
| **`[PROPOSED API]`** | `POST /api/v1/auth/logout` | Bearer Token | Mencabut sesi/token lokal di server (`revocation list`) + menonaktifkan `fcmTokenEncrypted` perangkat terkait. |
| **`[PROPOSED API]`** | `POST /api/v1/auth/password/forgot` | Public | Mengirim tautan/kode reset sandi via email/WA gateway. |
| **`[PROPOSED API]`** | `POST /api/v1/auth/otp/request` & `/verify` | Public / Bearer | Verifikasi OTP nomor telepon warga bila RT mengaktifkan onboarding berbasis HP. |

#### Contoh `POST /api/v1/auth/login` (`[LIVE]`)
**Request:**
```json
{
  "email": "warga-demo@rukunin.local",
  "password": "rukunin-demo-123"
}
```
**Response (`200 OK`):**
```json
{
  "token": "local.eyJ1aWQiOiJsb2NhbDpkZW1vLXJlc2lkZW50IiwiZW1haWwiOiJ3YXJnYS1kZW1vQHJ1a3VuaW4ubG9jYWwiLCJleHAiOjE3NjYxOTIwMDB9.hmac_sha256_sig",
  "user": {
    "id": "a1b2c3d4-0000-4000-8000-000000000001",
    "uid": "local:demo-resident",
    "email": "warga-demo@rukunin.local",
    "fullName": "Agus Setiawan (Warga Demo)",
    "phone": "081288100202"
  }
}
```
- **Error Handling:** `400 MISSING_CREDENTIALS`, `401 INVALID_CREDENTIALS`, `403 ACCOUNT_DISABLED`.
- **Retry Policy:** **Tidak boleh di-auto-retry** pada 400/401/403; maksimal 1 retry untuk timeout jaringan sebelum user diminta ulangi.

---

### 2.2 Tenant, Membership, Invitations & Join Requests

| Status | Method & Path | Permission (`memberships.role`) | Deskripsi |
|---|---|---|---|
| **`[LIVE]`** | `POST /api/v1/tenants` | Authenticated user | Membuat organisasi RT baru (pembuat menjadi `rt_chair`). |
| **`[LIVE]`** | `PATCH /api/v1/tenant` | `rt_chair` | Ubah profil RT, `allowPartialPayments`, `expenseApprovalThreshold`. |
| **`[LIVE]`** | `GET /api/v1/tenant/payment-settings` | Semua tenant role | Mengambil `qrisImageUrl`, `qrisLabel`, `bankAccountInfo`. |
| **`[LIVE]`** | `PATCH /api/v1/tenant/payment-settings` | `rt_chair`, `treasurer` | Menyimpan QRIS Base64 Data URL (`<= 750 KB`), label QRIS, dan rekening bank. |
| **`[LIVE]`** | `POST /api/v1/invitations/validate` | Authenticated user | Validasi kode undangan sebelum kirim permintaan gabung. |
| **`[LIVE]`** | `POST /api/v1/join-requests` | Authenticated user | Mengirim permintaan bergabung warga ke RT berdasar undangan. |
| **`[LIVE]`** | `GET /api/v1/memberships` | `rt_chair`, `treasurer`, `staff` | Daftar anggota & role di RT aktif. |
| **`[LIVE]`** | `PATCH /api/v1/memberships/:id/role` | `rt_chair` | Mengubah role anggota (`rt_chair`, `treasurer`, `staff`, `resident`). |
| **`[LIVE]`** | `GET /api/v1/invitations`, `POST /api/v1/invitations`, `POST /api/v1/invitations/:id/revoke` | `rt_chair` | Daftar, buat undangan baru (default max 100), dan cabut undangan. |
| **`[LIVE]`** | `GET /api/v1/join-requests`, `POST /api/v1/join-requests/:id/approve`, `POST /api/v1/join-requests/:id/reject` | `rt_chair` | Tinjau dan putuskan permintaan warga baru. |

---

### 2.3 Residents & Households

| Status | Method & Path | Permission | Catatan Kontrak & Pagination |
|---|---|---|---|
| **`[LIVE]`** | `GET /api/v1/households` | `rt_chair`, `treasurer`, `staff` | Mengembalikan `{ households: [...] }` lengkap dengan array `residents` bersarang dan `outstandingAmount` per rumah. *Saat ini mengembalikan seluruh daftar tenant tanpa query pagination; klien memakai pencarian/filter lokal Room.* |
| **`[LIVE]`** | `POST /api/v1/households`, `PATCH /api/v1/households/:id` | `rt_chair`, `treasurer`, `staff` | Tambah/ubah data rumah tangga (`houseCode`, `addressDetail`, `occupancyStatus`, `primaryResidentName`, `primaryResidentPhone`). |
| **`[LIVE]`** | `POST /api/v1/residents`, `PATCH /api/v1/residents/:id` | `rt_chair`, `treasurer`, `staff` | Tambah/ubah data warga terikat ke `householdId`. |
| **`[LIVE]`** | `GET /api/v1/resident/portal` | `resident` (+ pengurus untuk preview) | **Portal terisolasi privasi:** hanya mengembalikan `resident`, `householdMembers`, `invoices` rumah sendiri, `payments` rumah sendiri, `announcements` (limit 20), `paymentSettings`, dan `aggregateFinance` (tanpa bocor PII tetangga). |
| **`[LIVE]`** | `PATCH /api/v1/resident/profile` | Semua tenant role | Memperbarui `fullName` dan `phone` pengguna serta sinkron ke baris `residents` terkait. |
| **`[PROPOSED API]`** | `GET /api/v1/households?page=1&pageSize=30&q=...` | `rt_chair`, `treasurer`, `staff` | Pagination server-side & pencarian ketika ukuran RT > 300 KK. |

---

### 2.4 Billing, Payments & Cash Finance

| Status | Method & Path | Permission | Deskripsi |
|---|---|---|---|
| **`[LIVE]`** | `GET/POST /api/v1/cash-accounts` | Read: `rt_chair`, `treasurer`, `staff` · Write: `rt_chair`, `treasurer` | Mengelola buku kas terpisah (`waste`, `security`, `general`, `social`). |
| **`[LIVE]`** | `GET/POST /api/v1/fee-types`, `PATCH /api/v1/fee-types/:id` | Read: `rt_chair`, `treasurer`, `staff` · Write: `rt_chair`, `treasurer` | Tarif iuran periodik tertaut ke `cashAccountId`. |
| **`[LIVE]`** | `GET /api/v1/invoices` | `rt_chair`, `treasurer`, `staff` | Seluruh tagihan tenant (terurut terbaru). |
| **`[LIVE]`** | `POST /api/v1/invoices/generate` | `rt_chair`, `treasurer` | Menerbitkan tagihan massal untuk 1 periode pada rumah `occupied`. |
| **`[LIVE]`** | `POST /api/v1/invoices/:id/cancel` | `rt_chair`, `treasurer` | Membatalkan tagihan dengan `reason` wajib. |
| **`[LIVE]`** | `GET /api/v1/payments` | `rt_chair`, `treasurer`, `staff` | Daftar pembayaran + `allocations` + `proofDataUrl`. |
| **`[LIVE]`** | `POST /api/v1/payments` | `rt_chair`, `treasurer`, `staff` | Mencatat pembayaran oleh pengurus (auto-verified bila oleh bendahara/ketua RT dan tunai sesuai aturan `finance.ts`). |
| **`[LIVE]`** | `POST /api/v1/resident/payments` | `resident` (+ role lain) | Pengajuan pembayaran oleh warga (selalu `status = "pending"` & `autoVerify = false`). Wajib `proofDataUrl` / `proofLabel` / `referenceNumber` untuk `qris_manual` & `bank_transfer`. |
| **`[LIVE]`** | `POST /api/v1/payments/:id/verify|reject|reverse` | `rt_chair`, `treasurer` | Verifikasi masuk buku kas, penolakan (dengan `reason`), atau reversal saldo immutable. |
| **`[LIVE]`** | `GET/POST /api/v1/expenses`, `POST /api/v1/expenses/:id/approve|reject|void` | Buat: `rt_chair`, `treasurer`, `staff` · Approve/Void: `rt_chair`, `treasurer` | Pencatatan pengeluaran & persetujuan di atas `expenseApprovalThreshold`. |
| **`[LIVE]`** | `GET /api/v1/ledger/entries`, `GET /api/v1/ledger/balances`, `POST /api/v1/ledger/manual-income` | Read: `rt_chair`, `treasurer`, `staff` · Write: `rt_chair`, `treasurer` | Buku kas immutable & saldo riil per akun kas. |
| **`[PROPOSED API]`** | `POST /api/v1/uploads/multipart` | Authenticated user | Upload biner JPEG/PDF untuk bukti bayar & struk pengeluaran ke object storage sebagai pengganti Base64 JSON (`<= 750 KB`) di `payments.proofDataUrl`. |
| **`[PROPOSED API]`** | `POST /api/v1/payments/qris/dynamic` | `resident` | Pembayaran QRIS dinamis ber-callback payment gateway otomatis (saat ini QRIS bersifat statis upload pengurus + verifikasi manual). |

#### Contoh `POST /api/v1/resident/payments` (`[LIVE]`)
**Headers:** `Authorization: Bearer <token>`, `X-Tenant-Id: <uuid>`, `Idempotency-Key: 9b2c1a40-1234-4abc-9def-001122334455`
**Request:**
```json
{
  "amount": "150000.00",
  "channel": "qris_manual",
  "referenceNumber": "QRIS-DANA-88412",
  "proofLabel": "Struk DANA Des 2026",
  "proofDataUrl": "data:image/jpeg;base64,/9j/4AAQSkZJRgABAQ...",
  "note": "Bayar iuran kebersihan dan keamanan Desember",
  "allocations": [
    { "invoiceId": "44441111-2222-3333-4444-555566667777", "amount": "50000.00" },
    { "invoiceId": "44441111-2222-3333-4444-888899990000", "amount": "100000.00" }
  ]
}
```
**Response (`201 Created` / `200 OK` bila `deduplicated: true`):**
```json
{
  "deduplicated": false,
  "payment": {
    "id": "77778888-1111-4222-8333-444455556666",
    "tenantId": "11111111-2222-3333-4444-555555555555",
    "householdId": "22222222-3333-4444-5555-666677778888",
    "amount": "150000.00",
    "channel": "qris_manual",
    "status": "pending",
    "paidAt": "2026-12-12T10:15:00.000Z"
  }
}
```
- **Error Handling:** `400 RESIDENCE_NOT_LINKED`, `400 PROOF_REQUIRED`, `400 INVALID_AMOUNT`, `409 ALLOCATION_MISMATCH`.
- **Retry Policy:** Aman di-retry otomatis **hanya** bila `Idempotency-Key` sama persis disertakan di header.

---

### 2.5 Reports, Announcements & Audit

| Status | Method & Path | Permission | Deskripsi |
|---|---|---|---|
| **`[LIVE]`** | `GET /api/v1/reports/summary` | `rt_chair`, `treasurer`, `staff` | Ringkasan saldo kas, total pemasukan, pengeluaran, tunggakan, data grafik per akun/periode. |
| **`[LIVE]`** | `GET /api/v1/reports/export` | `rt_chair`, `treasurer`, `staff` | Ekspor buku kas **format CSV UTF-8 BOM** (`Content-Type: text/csv`). |
| **`[PROPOSED API]`** | `GET /api/v1/reports/export?format=pdf` | `rt_chair`, `treasurer`, `staff` | Unduh PDF laporan keuangan langsung dari server (selama belum ada di Express, Android menghasilkan PDF cetak bersih lokal menggunakan `android.graphics.pdf.PdfDocument` dari data `/reports/summary` + `/ledger/entries`). |
| **`[LIVE]`** | `GET /api/v1/announcements` | Semua tenant role | Daftar pengumuman lingkungan RT aktif. |
| **`[LIVE]`** | `POST /api/v1/announcements` | `rt_chair`, `treasurer` | Menerbitkan pengumuman baru (`title`, `body`, `category`, `visibility`). |
| **`[LIVE]`** | `GET /api/v1/audit-logs` | `rt_chair`, `treasurer` | 100 entri audit log transaksi/administrasi terbaru. |

---

## 3. Kontrak REST Rukunin Siaga (`/api/v1/siaga`)

### 3.1 Bootstrap, Devices & Groups

| Status | Method & Path | Rate Limit Nyata Backend | Catatan Request & Response |
|---|---|---|---|
| **`[LIVE]`** | `GET /api/v1/siaga/bootstrap` | Default | Auto-provision grup & kanal default RT jika belum ada; return `{ me, groups, channels, activeSos, myStatus, statuses, devices, bridgeNodes }`. |
| **`[LIVE]`** | `POST /api/v1/siaga/devices/register` | Default | Body **camelCase**: `deviceUuid`, `deviceName`, `platform` (`"android"`), `osVersion`, `appVersion`, `publicIdentityKey`, `publicSigningKey`, `supportsWifiDirect`, `supportsBle`, `supportsWifiAware`, `batteryOptimizationExempt`. Return `201 { device }`. |
| **`[LIVE]`** | `GET /api/v1/siaga/devices` | Default | Milik user sendiri, atau semua perangkat tenant untuk `rt_chair`/`staff`. |
| **`[LIVE]`** | `POST /api/v1/siaga/devices/:id/revoke` | Pemilik / `rt_chair` | Mencabut kepercayaan perangkat (`trustStatus = "revoked"`). |
| **`[LIVE]`** | `POST /api/v1/siaga/groups`, `GET/POST/PATCH /groups/:id/members` | Pengurus / `group_admin` | Membuat grup dan mengatur permission (`canPtt`, `canSendSos`, `canShareLocation`, `canActAsBridge`, `isMutedByAdmin`). |
| **`[PROPOSED API]`** | `POST /api/v1/siaga/devices/challenge` & `/verify` | 20 req/menit | Tantangan tanda tangan Ed25519 Keystore + penerbitan *Offline Membership Ticket* bertanda tangan server (`offlineTicket`). Belum ada di `siagaRoutes.ts`. |
| **`[PROPOSED API]`** | `PATCH /api/v1/siaga/devices/:id/fcm` | Pemilik perangkat | Registrasi/pembaruan `fcmTokenEncrypted` agar server dapat mengirim FCM high-priority wake-up untuk SOS. *(Kolom `fcmTokenEncrypted` sudah ada di tabel `siaga_devices`, endpoint update-nya belum ditambahkan).* |

### 3.2 PTT Signaling, Chat, SOS, Location, Status, Bridge & Sync

| Status | Method & Path | Rate Limit Nyata | Catatan Penting Android |
|---|---|---|---|
| **`[LIVE]`** | `GET /api/v1/siaga/ptt/sessions` | Default | Riwayat sesi PTT terakhir grup. |
| **`[LIVE]`** | `POST /api/v1/siaga/ptt/floor/request` & `/release` | Default | Fallback REST floor control selain WebSocket. |
| **`[PROPOSED API]`** | `POST /api/v1/siaga/ptt/sfu-token` | 20 req/menit | Meminta JWT LiveKit SFU + daftar ICE/TURN server untuk audio PTT WebRTC skala produksi. |
| **`[LIVE]`** | `GET /api/v1/siaga/groups/:id/messages` | Default | Mengambil riwayat pesan grup (`messages`). |
| **`[LIVE]`** | `POST /api/v1/siaga/groups/:id/messages` | **40 req / 60 dtk** per user | Body: `{ clientMessageId, messageType, content, metadataJson, originMode, originCreatedAt }`. *Catatan: Server menyimpan `content` ke `ciphertextPayload` dengan `encryptionScheme: "tls_server"`.* Idempoten per `(tenantId, senderUserId, clientMessageId)`. |
| **`[LIVE]`** | `POST /api/v1/siaga/messages/receipts/batch` | Default | Memperbarui receipt `delivered` / `read`. |
| **`[LIVE]`** | `GET /api/v1/siaga/sos` | Default | Daftar SOS aktif & riwayat insiden di grup yang diikuti. |
| **`[LIVE]`** | `POST /api/v1/siaga/sos` | Rate limit aktif | Body **camelCase**: `groupId`, `clientSosId`, `emergencyType`, `severity`, `title`, `description`, `latitude`, `longitude`, `accuracyMeters`, `locationFreshness`, `originMode`, `triggeredAt`. Idempoten per `(tenantId, senderUserId, clientSosId)`. |
| **`[LIVE]`** | `POST /api/v1/siaga/sos/:id/ack`, `/escalate`, `/resolve` | Default | Konfirmasi penerimaan, eskalasi manual, atau penutupan (`resolved` / `false_alarm` / `cancelled`). |
| **`[LIVE]`** | `POST /api/v1/siaga/location/share`, `DELETE /location/share/:id`, `POST /location/updates`, `GET /groups/:id/locations` | Default | Sesi berbagi lokasi berbatas waktu, stop segera (`DELETE`), push koordinat, ambil snapshot lokasi grup. |
| **`[LIVE]`** | `PUT /api/v1/siaga/status/me` | Default | Perbarui `{ safetyStatus, statusNote, clientUpdatedAt, ttlHours }`. |
| **`[LIVE]`** | `GET /api/v1/siaga/bridges`, `POST /api/v1/siaga/bridges/register` | Default | Lihat dan daftarkan node Bridge (`bridgeMode`, `batterySaverPolicy`, `maxHopLimit`, `maxQueueMb`). |
| **`[LIVE]`** | `POST /api/v1/siaga/sync/push` | Default | Mengirim maks. `50` item array `items` bertipe `chat` atau `sos` -> return `{ results: [{ clientId, status, entityId }] }`. |
| **`[LIVE]`** | `GET /api/v1/siaga/sync/pull?since=<ISO8601>` | Default | Saat ini mengembalikan `{ serverTime, recentSos }` (maks 30 SOS terbaru sejak `since`). |
| **`[PROPOSED API]`** | `POST /api/v1/siaga/relay/upload` | Bridge node aktif | Unggah batch amplop DTN (`siaga_relay_envelopes`) bertanda tangan device asal yang diteruskan oleh perangkat Bridge. *(Tabel DB `siaga_relay_envelopes` sudah ada, endpoint upload belum dibuat di `siagaRoutes.ts`).* |
| **`[PROPOSED API]`** | `GET /api/v1/siaga/sync/pull` (Extended Delta) | Device trusted | Menambahkan delta `messages`, `sosResponses`, `memberStatuses`, dan `revokedDeviceIds` (CRL) selain `recentSos`. |

---

## 4. Kontrak WebSocket (`WSS /api/v1/siaga/ws`) (`[LIVE]`)

Implementasi nyata ada di [src/server/siagaWs.ts](../../src/server/siagaWs.ts) dengan `maxPayload = 512 KB`.

### 4.1 Handshake Autentikasi Setelah Koneksi Terbuka
Klien wajib mengirim frame `auth` maksimal dalam beberapa detik setelah `onOpen` (timeout server berlaku):
```json
{
  "event": "auth",
  "data": {
    "token": "<Bearer JWT / local.* token>",
    "tenant_id": "11111111-2222-3333-4444-555555555555",
    "device_uuid": "9c3f8b2a-4d1e-4b78-9f12-71c89a3e5501"
  }
}
```
Server membalas event `auth.ok`:
```json
{
  "event": "auth.ok",
  "event_id": "uuid",
  "tenant_id": "11111111-2222-3333-4444-555555555555",
  "sent_at": "2026-12-12T10:15:00.000Z",
  "data": {
    "connection_id": "uuid",
    "user_id": "uuid",
    "online_users": [],
    "active_floors": []
  }
}
```

### 4.2 Daftar Event WebSocket Nyata (`src/server/siagaWs.ts`)

| Event (`snake_case`) | Arah | Payload `data` Penting |
|---|---|---|
| `ping` / `pong` | Bidirectional | Heartbeat & update `lastHeartbeatAt` pada `siaga_sessions`. |
| `ptt.request` | Client -> Server | `group_id`, `channel_id`, `priority` (`normal`/`urgent`/`emergency`), `client_session_id`. |
| `ptt.granted` | Server -> Pemohon | `ptt_session_id`, `channel_id`, `group_id`, `speaker_user_id`, `max_duration_sec`, `expires_at`. |
| `ptt.denied` | Server -> Pemohon | `channel_id`, `reason` (`CHANNEL_BUSY` / `PTT_MUTED_OR_FORBIDDEN`), `current_speaker_name`, `current_speaker_user_id`. |
| `ptt.started` | Server -> Group | `ptt_session_id`, `channel_id`, `group_id`, `speaker_user_id`, `speaker_name`, `priority`, `max_duration_sec`, `expires_at`. |
| `ptt.audio_chunk` | Bidirectional (via Server) | `channel_id`, `mime_type`, `chunk` (Base64 <= 350.000 char), `seq`. *(MVP Audio Relay sebelum LiveKit SFU).* |
| `ptt.stopped` | Bidirectional | `channel_id`, `ptt_session_id`, `termination_reason` (`released`/`max_duration`/`preempted_sos`/`disconnected`). |
| `device.connected` / `device.disconnected` | Server -> Tenant | `user_id`, `full_name`, `device_id`, `connection_mode` / `last_seen_at`. |
| `chat.message`, `sos.created`, `sos.acknowledged`, `sos.escalated`, `sos.resolved`, `location.updated`, `member.status_changed` | Server -> Group / Tenant | Di-broadcast oleh handler REST `siagaRoutes.ts` & `siagaEscalation.ts` melalui `broadcastToSiagaGroup` / `broadcastToSiagaTenant`. |

### 4.3 Strategi Retry & Rate-Limit Client (OkHttp Interceptor)
1. **HTTP 429 (`RATE_LIMITED`):** Hormati cooldown minimal `5–15 detik` sebelum mengizinkan retry manual/worker.
2. **HTTP 5xx / Network Timeout:** Gunakan *exponential backoff* (`2s -> 4s -> 8s -> 16s -> max 60s` + jitter) hanya untuk request `GET` idempoten atau `POST` yang membawa `Idempotency-Key` / `clientMessageId` / `clientSosId`.
3. **WebSocket Reconnect:** Backoff bertahap (`1s, 2s, 5s, 10s, 30s`) setiap kali `ConnectivityManager` mendeteksi perubahan jaringan aktif.
