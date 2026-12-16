# 03 — Database Design

## 1. Prinsip Desain Database

1. **PostgreSQL** sebagai database relasional utama.
2. Primary key bertipe `UUID`.
3. Seluruh timestamp menggunakan `TIMESTAMPTZ` dalam UTC; aplikasi menampilkan waktu sesuai `tenants.timezone` (default `Asia/Jakarta`).
4. Nominal uang tetap memakai `NUMERIC(14,2)` — **bukan** `FLOAT`.
5. Seluruh tabel domain tenant wajib memiliki kolom `tenant_id UUID NOT NULL` dan dilindungi **PostgreSQL Row-Level Security (RLS)** selain filter wajib di repository FastAPI.
6. **Pemisahan Ketat Core vs Siaga:** 18 tabel inti Rukunin dipertahankan penuh tanpa perubahan yang merusak kompatibilitas keuangan. Seluruh data komunikasi & darurat disimpan di 18 tabel baru berawalan `siaga_*`.
7. **Pemisahan Antrean Server vs Antrean Lokal Perangkat:** Antrean sinkronisasi sisi server (`siaga_sync_queue`) untuk push ke perangkat yang sempat offline dipisahkan secara tegas dari database lokal Android (**Room + SQLCipher**) seperti `local_outbox_queue` dan `local_relay_buffer`.
8. **Ledger Immutable & Retensi Privasi:** Ledger keuangan tidak pernah dihapus permanen; sebaliknya, data sensitif sementara di Siaga (koordinat `siaga_location_updates` kedaluwarsa, token sesi lama) memiliki kebijakan TTL dan purge terjadwal.

---

## 2. Diagram Entity-Relationship (ERD)

### 2.1 ERD Inti Rukunin Core (Dipertahankan)

```mermaid
erDiagram
    USERS ||--o{ MEMBERSHIPS : has
    TENANTS ||--o{ MEMBERSHIPS : contains
    TENANTS ||--o{ HOUSEHOLDS : owns
    HOUSEHOLDS ||--o{ RESIDENTS : contains
    USERS ||--o{ RESIDENTS : linked_to
    TENANTS ||--o{ INVITATIONS : creates
    INVITATIONS ||--o{ JOIN_REQUESTS : receives
    TENANTS ||--o{ CASH_ACCOUNTS : owns
    TENANTS ||--o{ FEE_TYPES : configures
    CASH_ACCOUNTS ||--o{ FEE_TYPES : funds
    FEE_TYPES ||--o{ INVOICES : generates
    HOUSEHOLDS ||--o{ INVOICES : receives
    INVOICES ||--o{ PAYMENT_ALLOCATIONS : settled_by
    PAYMENTS ||--o{ PAYMENT_ALLOCATIONS : allocates
    CASH_ACCOUNTS ||--o{ LEDGER_ENTRIES : records
    PAYMENTS ||--o{ LEDGER_ENTRIES : posts
    EXPENSES ||--o{ LEDGER_ENTRIES : posts
    TENANTS ||--o{ ANNOUNCEMENTS : publishes
    TENANTS ||--o{ AUDIT_LOGS : tracks
```

### 2.2 ERD Modul Rukunin Siaga (`siaga_*` Terintegrasi ke `TENANTS` & `USERS`)

```mermaid
erDiagram
    TENANTS ||--o{ SIAGA_GROUPS : isolates
    TENANTS ||--o{ SIAGA_DEVICES : registers
    USERS ||--o{ SIAGA_DEVICES : owns
    SIAGA_DEVICES ||--o{ SIAGA_SESSIONS : opens
    SIAGA_GROUPS ||--o{ SIAGA_GROUP_MEMBERS : includes
    MEMBERSHIPS ||--o{ SIAGA_GROUP_MEMBERS : authorizes
    SIAGA_GROUPS ||--o{ SIAGA_CHANNELS : contains
    SIAGA_CHANNELS ||--o{ SIAGA_PTT_SESSIONS : hosts
    SIAGA_GROUPS ||--o{ SIAGA_MESSAGES : receives
    SIAGA_MESSAGES ||--o{ SIAGA_MESSAGE_RECEIPTS : tracks
    SIAGA_GROUPS ||--o{ SIAGA_SOS_ALERTS : broadcasts
    SIAGA_SOS_ALERTS ||--o{ SIAGA_SOS_RESPONSES : handled_by
    SIAGA_GROUPS ||--o{ SIAGA_LOCATION_SHARES : scopes
    SIAGA_LOCATION_SHARES ||--o{ SIAGA_LOCATION_UPDATES : logs
    USERS ||--o{ SIAGA_MEMBER_STATUS : reports
    SIAGA_DEVICES ||--o| SIAGA_BRIDGE_NODES : acts_as
    SIAGA_BRIDGE_NODES ||--o{ SIAGA_RELAY_ROUTES : maintains
    SIAGA_BRIDGE_NODES ||--o{ SIAGA_RELAY_ENVELOPES : forwards
    SIAGA_DEVICES ||--o{ SIAGA_SYNC_QUEUE : syncs_to
    TENANTS ||--o{ SIAGA_AUDIT_LOGS : audits
```

---

## 3. Tabel Inti Rukunin (Dipertahankan)

Tabel berikut merupakan fondasi Rukunin Core yang tidak diubah kontrak finansialnya:
- Global: `users`, `plans`
- Tenant-scoped: `tenants`, `memberships`, `households`, `residents`, `invitations`, `join_requests`, `cash_accounts`, `fee_types`, `invoices`, `payments`, `payment_allocations`, `expenses`, `ledger_entries`, `audit_logs`, `announcements`, `tenant_subscriptions`

> Catatan sinkronisasi dengan skema aktual:
> - `users`: mendukung `phone` (wajib pada alur OTP/telepon), `email`, `uid` (opsional jika menggunakan IdP eksternal seperti Firebase Auth pada prototype web), `password_hash`, `full_name`, `is_platform_admin`, `is_active`, `created_at`.
> - `join_requests`: menyimpan permintaan bergabung warga dari `invitations` sebelum disetujui Ketua RT menjadi `memberships`.
> - `tenants`: dilengkapi `allow_partial_payments BOOLEAN DEFAULT TRUE` dan `expense_approval_threshold NUMERIC(14,2) DEFAULT 500000.00`.

---

## 4. Tabel Khusus Rukunin Siaga (Server-Side PostgreSQL)

### 4.1 `siaga_groups`
**Tujuan:** Menyimpan grup komunikasi/keamanan warga dalam satu RT/RW.

| Kolom | Tipe Data | Constraint / Default | Keterangan |
|---|---|---|---|
| `id` | `UUID` | PK | ID grup Siaga |
| `tenant_id` | `UUID` | FK `tenants.id` ON DELETE CASCADE, NOT NULL | Isolasi tenant |
| `name` | `VARCHAR(120)` | NOT NULL | Contoh: "Siaga RT 04", "Tim Ronda Malam" |
| `slug` | `VARCHAR(80)` | NOT NULL | Identifier URL/kode grup |
| `group_type` | `VARCHAR(30)` | NOT NULL | `neighborhood_rt`, `ronda_security`, `emergency_response`, `custom` |
| `description` | `TEXT` | NULL | Deskripsi singkat fungsi grup |
| `is_default` | `BOOLEAN` | DEFAULT FALSE, NOT NULL | Grup default untuk warga baru RT |
| `is_active` | `BOOLEAN` | DEFAULT TRUE, NOT NULL | Status aktif grup |
| `ptt_max_duration_sec` | `SMALLINT` | DEFAULT 30, NOT NULL | Batas durasi 1 transmisi PTT (10–60 detik) |
| `sos_escalation_sec` | `SMALLINT` | DEFAULT 120, NOT NULL | Batas waktu sebelum eskalasi SOS otomatis |
| `bridge_enabled` | `BOOLEAN` | DEFAULT TRUE, NOT NULL | Mengizinkan relay/bridge dalam grup |
| `e2ee_mode` | `VARCHAR(30)` | DEFAULT `'group_sender_key'`, NOT NULL | `group_sender_key`, `transport_only` |
| `created_by` | `UUID` | FK `users.id`, NOT NULL | Pengurus pembuat grup |
| `created_at` | `TIMESTAMPTZ` | DEFAULT NOW(), NOT NULL | Waktu dibuat |
| `updated_at` | `TIMESTAMPTZ` | DEFAULT NOW(), NOT NULL | Waktu diperbarui |

- **Unique:** `(tenant_id, slug)`
- **Index:** `(tenant_id, is_active)`, `(tenant_id, group_type)`
- **Aturan Hapus:** Soft deactivate (`is_active = FALSE`) jika sudah memiliki riwayat SOS; cascade hanya bila tenant dihapus.

---

### 4.2 `siaga_group_members`
**Tujuan:** Otorisasi keanggotaan grup Siaga beserta izin granular per anggota.

| Kolom | Tipe Data | Constraint / Default | Keterangan |
|---|---|---|---|
| `id` | `UUID` | PK | ID keanggotaan grup |
| `tenant_id` | `UUID` | FK `tenants.id` ON DELETE CASCADE, NOT NULL | Isolasi tenant |
| `group_id` | `UUID` | FK `siaga_groups.id` ON DELETE CASCADE, NOT NULL | Grup terkait |
| `user_id` | `UUID` | FK `users.id` ON DELETE CASCADE, NOT NULL | Akun warga/pengurus |
| `membership_id` | `UUID` | FK `memberships.id` ON DELETE CASCADE, NOT NULL | Bukti membership aktif di tenant |
| `group_role` | `VARCHAR(30)` | DEFAULT `'member'`, NOT NULL | `group_admin`, `coordinator`, `member`, `listener_only` |
| `can_ptt` | `BOOLEAN` | DEFAULT TRUE, NOT NULL | Izin berbicara PTT |
| `can_send_sos` | `BOOLEAN` | DEFAULT TRUE, NOT NULL | Izin memicu SOS |
| `can_share_location` | `BOOLEAN` | DEFAULT TRUE, NOT NULL | Izin berbagi lokasi |
| `can_act_as_bridge` | `BOOLEAN` | DEFAULT FALSE, NOT NULL | Izin mengaktifkan node bridge |
| `can_override_ptt` | `BOOLEAN` | DEFAULT FALSE, NOT NULL | Izin interupsi PTT saat darurat |
| `is_muted_by_admin` | `BOOLEAN` | DEFAULT FALSE, NOT NULL | Pembatasan PTT oleh admin grup |
| `status` | `VARCHAR(20)` | DEFAULT `'active'`, NOT NULL | `active`, `muted`, `removed` |
| `joined_at` | `TIMESTAMPTZ` | DEFAULT NOW(), NOT NULL | Waktu bergabung |
| `updated_at` | `TIMESTAMPTZ` | DEFAULT NOW(), NOT NULL | Waktu perubahan izin |

- **Unique:** `(tenant_id, group_id, user_id)`
- **Index:** `(tenant_id, user_id, status)`, `(group_id, status)`
- **Aturan Hapus:** Perubahan status menjadi `removed` (soft revoke) agar audit riwayat pesan/SOS tetap memiliki referensi aktor, dan otomatis membatalkan akses offline melalui pembaruan CRL/epoch kunci grup.

---

### 4.3 `siaga_channels`
**Tujuan:** Saluran komunikasi spesifik di dalam grup (misalnya saluran bicara utama vs saluran darurat).

| Kolom | Tipe Data | Constraint / Default | Keterangan |
|---|---|---|---|
| `id` | `UUID` | PK | ID channel |
| `tenant_id` | `UUID` | FK `tenants.id` ON DELETE CASCADE, NOT NULL | Isolasi tenant |
| `group_id` | `UUID` | FK `siaga_groups.id` ON DELETE CASCADE, NOT NULL | Grup induk |
| `name` | `VARCHAR(100)` | NOT NULL | Nama channel (mis. "Kanal Utama", "Darurat Prioritas") |
| `channel_code` | `VARCHAR(50)` | NOT NULL | Kode channel internal |
| `channel_type` | `VARCHAR(30)` | DEFAULT `'ptt_voice'`, NOT NULL | `ptt_voice`, `emergency_override`, `text_only` |
| `priority_level` | `SMALLINT` | DEFAULT 1, NOT NULL | 1 = Normal, 2 = Patroli, 3 = Darurat |
| `is_active` | `BOOLEAN` | DEFAULT TRUE, NOT NULL | Status aktif |
| `created_at` | `TIMESTAMPTZ` | DEFAULT NOW(), NOT NULL | Waktu dibuat |

- **Unique:** `(tenant_id, group_id, channel_code)`
- **Index:** `(tenant_id, group_id, is_active)`

---

### 4.4 `siaga_devices`
**Tujuan:** Device binding, pencatatan kapabilitas radio Android, dan penyimpanan kunci publik perangkat untuk autentikasi lokal/E2EE.

| Kolom | Tipe Data | Constraint / Default | Keterangan |
|---|---|---|---|
| `id` | `UUID` | PK | ID perangkat terdaftar |
| `tenant_id` | `UUID` | FK `tenants.id` ON DELETE CASCADE, NOT NULL | Isolasi tenant (1 registrasi perangkat per tenant context) |
| `user_id` | `UUID` | FK `users.id` ON DELETE CASCADE, NOT NULL | Pemilik perangkat |
| `device_uuid` | `VARCHAR(128)` | NOT NULL | UUID instalasi aplikasi yang diikat ke Keystore |
| `device_name` | `VARCHAR(120)` | NOT NULL | Contoh: "Samsung A15 - Pak Budi" |
| `platform` | `VARCHAR(20)` | NOT NULL | `android`, `web_pwa` |
| `os_version` | `VARCHAR(40)` | NULL | Versi Android / browser |
| `app_version` | `VARCHAR(30)` | NULL | Versi aplikasi Rukunin |
| `public_identity_key` | `TEXT` | NOT NULL | X25519 public key (enkripsi E2EE) |
| `public_signing_key` | `TEXT` | NOT NULL | Ed25519 public key (verifikasi challenge & offline ticket) |
| `fcm_token_encrypted` | `TEXT` | NULL | Token FCM terenkripsi server |
| `supports_wifi_direct` | `BOOLEAN` | DEFAULT FALSE, NOT NULL | Kapabilitas `WifiP2pManager` |
| `supports_ble` | `BOOLEAN` | DEFAULT FALSE, NOT NULL | Kapabilitas BLE Advertiser/Scanner |
| `supports_wifi_aware` | `BOOLEAN` | DEFAULT FALSE, NOT NULL | Kapabilitas Wi-Fi Aware (NAN) |
| `battery_optimization_exempt` | `BOOLEAN` | DEFAULT FALSE, NOT NULL | Status izin background Android |
| `trust_status` | `VARCHAR(20)` | DEFAULT `'trusted'`, NOT NULL | `pending`, `trusted`, `revoked` |
| `last_seen_at` | `TIMESTAMPTZ` | NULL | Terakhir online |
| `created_at` | `TIMESTAMPTZ` | DEFAULT NOW(), NOT NULL | Waktu registrasi |
| `updated_at` | `TIMESTAMPTZ` | DEFAULT NOW(), NOT NULL | Waktu update |

- **Unique:** `(tenant_id, user_id, device_uuid)`
- **Index:** `(tenant_id, trust_status)`, `(user_id, trust_status)`
- **Aturan Hapus:** Jangan hapus paksa jika pernah mengirim SOS/audit; cabut kepercayaan via `trust_status = 'revoked'`.

---

### 4.5 `siaga_sessions`
**Tujuan:** Melacak sesi konektivitas aktif perangkat (`online_ws`, `offline_wifi_direct`, `hybrid`) untuk presence akurat.

| Kolom | Tipe Data | Constraint / Default | Keterangan |
|---|---|---|---|
| `id` | `UUID` | PK | ID sesi |
| `tenant_id` | `UUID` | FK `tenants.id` ON DELETE CASCADE, NOT NULL | Isolasi tenant |
| `user_id` | `UUID` | FK `users.id` ON DELETE CASCADE, NOT NULL | Pengguna |
| `device_id` | `UUID` | FK `siaga_devices.id` ON DELETE CASCADE, NOT NULL | Perangkat |
| `connection_mode` | `VARCHAR(30)` | NOT NULL | `online_ws`, `offline_wifi_direct`, `hybrid` |
| `ws_connection_id` | `VARCHAR(120)` | NULL | ID koneksi WebSocket/worker saat ini |
| `ip_hash` | `TEXT` | NULL | Hash IP untuk keamanan |
| `started_at` | `TIMESTAMPTZ` | DEFAULT NOW(), NOT NULL | Mulai sesi |
| `last_heartbeat_at` | `TIMESTAMPTZ` | DEFAULT NOW(), NOT NULL | Heartbeat terakhir |
| `ended_at` | `TIMESTAMPTZ` | NULL | Selesai sesi |
| `is_active` | `BOOLEAN` | DEFAULT TRUE, NOT NULL | Aktif saat ini |

- **Index:** `(tenant_id, is_active, user_id)`, `(device_id, is_active)`

---

### 4.6 `siaga_ptt_sessions`
**Tujuan:** Mencatat metadata setiap sesi transmisi walkie-talkie (*floor control log*, durasi, pengirim, dan moda transport) tanpa menyimpan audio secara default.

| Kolom | Tipe Data | Constraint / Default | Keterangan |
|---|---|---|---|
| `id` | `UUID` | PK | ID sesi PTT |
| `tenant_id` | `UUID` | FK `tenants.id` ON DELETE CASCADE, NOT NULL | Isolasi tenant |
| `group_id` | `UUID` | FK `siaga_groups.id` ON DELETE CASCADE, NOT NULL | Grup |
| `channel_id` | `UUID` | FK `siaga_channels.id` ON DELETE CASCADE, NOT NULL | Channel |
| `speaker_user_id` | `UUID` | FK `users.id`, NOT NULL | Pembicara |
| `speaker_device_id` | `UUID` | FK `siaga_devices.id`, NOT NULL | Perangkat pembicara |
| `client_session_id` | `UUID` | NOT NULL | Idempotency key sesi dari perangkat |
| `transport_mode` | `VARCHAR(30)` | NOT NULL | `sfu_online`, `wifi_direct_local`, `hybrid_bridge` |
| `priority` | `VARCHAR(20)` | DEFAULT `'normal'`, NOT NULL | `normal`, `urgent`, `emergency` |
| `started_at` | `TIMESTAMPTZ` | NOT NULL | Waktu mulai transmisi |
| `ended_at` | `TIMESTAMPTZ` | NULL | Waktu selesai |
| `duration_ms` | `INTEGER` | NULL CHECK (`duration_ms >= 0`) | Durasi transmisi dalam ms |
| `termination_reason` | `VARCHAR(30)` | NULL | `released`, `max_duration`, `preempted_sos`, `timeout`, `disconnected` |
| `recording_object_key` | `TEXT` | NULL | **NULL by default**; hanya terisi jika tenant mengaktifkan kebijakan rekaman eksplisit |
| `created_at` | `TIMESTAMPTZ` | DEFAULT NOW(), NOT NULL | Waktu pencatatan di server |

- **Unique:** `(tenant_id, speaker_device_id, client_session_id)`
- **Index:** `(tenant_id, group_id, started_at DESC)`

---

### 4.7 `siaga_messages`
**Tujuan:** Menyimpan pesan chat grup, pesan antarwarga berizin, metadata lokasi dalam chat, atau pesan yang disinkronkan dari mode offline/bridge.

| Kolom | Tipe Data | Constraint / Default | Keterangan |
|---|---|---|---|
| `id` | `UUID` | PK | ID pesan server |
| `tenant_id` | `UUID` | FK `tenants.id` ON DELETE CASCADE, NOT NULL | Isolasi tenant |
| `group_id` | `UUID` | FK `siaga_groups.id` ON DELETE CASCADE, NULL | Diisi untuk pesan grup (NULL bila DM 1:1) |
| `channel_id` | `UUID` | FK `siaga_channels.id` ON DELETE SET NULL, NULL | Opsional channel referensi |
| `sender_user_id` | `UUID` | FK `users.id`, NOT NULL | Pengirim |
| `sender_device_id` | `UUID` | FK `siaga_devices.id`, NOT NULL | Perangkat pengirim |
| `recipient_user_id` | `UUID` | FK `users.id`, NULL | Diisi hanya jika DM 1:1 antaranggota berizin |
| `client_message_id` | `UUID` | NOT NULL | ID unik global buatan client untuk deduplikasi |
| `message_type` | `VARCHAR(30)` | NOT NULL | `text`, `location`, `sos_ref`, `ptt_voice_note_meta`, `system` |
| `encryption_scheme` | `VARCHAR(30)` | DEFAULT `'e2ee_xchacha20'`, NOT NULL | `e2ee_xchacha20`, `tls_server` |
| `ciphertext_payload` | `TEXT` | NOT NULL | Isi pesan terenkripsi (base64 AEAD ciphertext + nonce) |
| `sender_signature` | `TEXT` | NOT NULL | Tanda tangan Ed25519 perangkat pengirim |
| `metadata_json` | `JSONB` | NULL | Metadata non-sensitif (mis. referensi `sos_alert_id`, `key_epoch`) |
| `origin_mode` | `VARCHAR(30)` | NOT NULL | `online`, `wifi_direct`, `bridge_relay` |
| `hop_count` | `SMALLINT` | DEFAULT 0, NOT NULL | Jumlah hop yang dilalui (0 = langsung) |
| `ttl_expires_at` | `TIMESTAMPTZ` | NULL | Batas masa berlaku relay |
| `origin_created_at` | `TIMESTAMPTZ` | NOT NULL | Timestamp pembuatan pesan di perangkat pengirim |
| `server_received_at` | `TIMESTAMPTZ` | DEFAULT NOW(), NOT NULL | Timestamp masuk server |
| `created_at` | `TIMESTAMPTZ` | DEFAULT NOW(), NOT NULL | Timestamp audit |

- **Unique:** `(tenant_id, sender_device_id, client_message_id)`
- **Constraint:** `(group_id IS NOT NULL AND recipient_user_id IS NULL) OR (group_id IS NULL AND recipient_user_id IS NOT NULL)`
- **Index:** `(tenant_id, group_id, origin_created_at DESC)`, `(tenant_id, sender_user_id, recipient_user_id, origin_created_at DESC)`

---

### 4.8 `siaga_message_receipts`
**Tujuan:** Melacak status pengiriman, penerimaan, dan pembacaan pesan per penerima/perangkat.

| Kolom | Tipe Data | Constraint / Default | Keterangan |
|---|---|---|---|
| `id` | `UUID` | PK | ID receipt |
| `tenant_id` | `UUID` | FK `tenants.id` ON DELETE CASCADE, NOT NULL | Isolasi tenant |
| `message_id` | `UUID` | FK `siaga_messages.id` ON DELETE CASCADE, NOT NULL | Pesan terkait |
| `recipient_user_id` | `UUID` | FK `users.id` ON DELETE CASCADE, NOT NULL | Penerima |
| `recipient_device_id` | `UUID` | FK `siaga_devices.id` ON DELETE SET NULL, NULL | Perangkat penerima |
| `status` | `VARCHAR(20)` | NOT NULL | `queued`, `sent`, `delivered`, `read` |
| `delivered_at` | `TIMESTAMPTZ` | NULL | Waktu diterima perangkat |
| `read_at` | `TIMESTAMPTZ` | NULL | Waktu dibaca pengguna |
| `updated_at` | `TIMESTAMPTZ` | DEFAULT NOW(), NOT NULL | Pembaruan terakhir |

- **Unique:** `(tenant_id, message_id, recipient_user_id)`
- **Index:** `(tenant_id, message_id, status)`

---

### 4.9 `siaga_sos_alerts`
**Tujuan:** Mencatat setiap sinyal darurat SOS, lokasi kejadian, jenis insiden, status eskalasi, dan penyelesaian.

| Kolom | Tipe Data | Constraint / Default | Keterangan |
|---|---|---|---|
| `id` | `UUID` | PK | ID insiden SOS |
| `tenant_id` | `UUID` | FK `tenants.id` ON DELETE CASCADE, NOT NULL | Isolasi tenant |
| `group_id` | `UUID` | FK `siaga_groups.id` ON DELETE CASCADE, NOT NULL | Grup penerima SOS |
| `sender_user_id` | `UUID` | FK `users.id`, NOT NULL | Pelapor SOS |
| `sender_device_id` | `UUID` | FK `siaga_devices.id`, NOT NULL | Perangkat pelapor |
| `client_sos_id` | `UUID` | NOT NULL | Idempotency key dari perangkat |
| `emergency_type` | `VARCHAR(30)` | NOT NULL | `fire`, `accident`, `crime_security`, `medical`, `disaster`, `other` |
| `severity` | `VARCHAR(20)` | DEFAULT `'critical'`, NOT NULL | `high`, `critical` |
| `title` | `VARCHAR(160)` | NOT NULL | Ringkasan kejadian |
| `description` | `TEXT` | NULL | Catatan tambahan pelapor |
| `latitude` | `NUMERIC(9,6)` | NULL | Koordinat lintang (opsional jika GPS tersedia) |
| `longitude` | `NUMERIC(9,6)` | NULL | Koordinat bujur |
| `accuracy_meters` | `INTEGER` | NULL | Akurasi GPS (meter) |
| `location_freshness` | `VARCHAR(20)` | DEFAULT `'unavailable'`, NOT NULL | `realtime`, `last_known`, `unavailable` |
| `status` | `VARCHAR(20)` | DEFAULT `'triggered'`, NOT NULL | `triggered`, `acknowledged`, `responding`, `resolved`, `false_alarm`, `cancelled` |
| `escalation_level` | `SMALLINT` | DEFAULT 0, NOT NULL | 0 = grup awal, 1 = koordinator, 2 = seluruh pengurus/Ketua RT |
| `next_escalation_at` | `TIMESTAMPTZ` | NULL | Jadwal eskalasi otomatis berikutnya |
| `origin_mode` | `VARCHAR(30)` | NOT NULL | `online`, `wifi_direct`, `ble_beacon`, `bridge_relay` |
| `hop_count` | `SMALLINT` | DEFAULT 0, NOT NULL | Jumlah hop relay |
| `triggered_at` | `TIMESTAMPTZ` | NOT NULL | Waktu kejadian di perangkat |
| `acknowledged_at` | `TIMESTAMPTZ` | NULL | Waktu ACK pertama |
| `resolved_at` | `TIMESTAMPTZ` | NULL | Waktu penanganan selesai |
| `resolved_by_user_id` | `UUID` | FK `users.id`, NULL | Pengurus/responden penutup kasus |
| `resolution_note` | `TEXT` | NULL | Catatan penyelesaian |
| `created_at` | `TIMESTAMPTZ` | DEFAULT NOW(), NOT NULL | Waktu masuk database |
| `updated_at` | `TIMESTAMPTZ` | DEFAULT NOW(), NOT NULL | Waktu update terakhir |

- **Unique:** `(tenant_id, sender_device_id, client_sos_id)`
- **Index:** `(tenant_id, status, triggered_at DESC)`, `(tenant_id, next_escalation_at)` WHERE `status = 'triggered'`
- **Aturan Hapus:** Tidak dihapus permanen; riwayat SOS dipertahankan untuk akuntabilitas keamanan RT.

---

### 4.10 `siaga_sos_responses`
**Tujuan:** Menyimpan jejak respons dan konfirmasi penerimaan (ACK) dari pengurus dan warga terhadap satu insiden SOS.

| Kolom | Tipe Data | Constraint / Default | Keterangan |
|---|---|---|---|
| `id` | `UUID` | PK | ID respons |
| `tenant_id` | `UUID` | FK `tenants.id` ON DELETE CASCADE, NOT NULL | Isolasi tenant |
| `sos_alert_id` | `UUID` | FK `siaga_sos_alerts.id` ON DELETE CASCADE, NOT NULL | SOS terkait |
| `responder_user_id` | `UUID` | FK `users.id`, NOT NULL | Warga/pengurus responden |
| `responder_device_id` | `UUID` | FK `siaga_devices.id`, NULL | Perangkat responden |
| `response_type` | `VARCHAR(30)` | NOT NULL | `ack`, `en_route`, `on_site`, `escalated`, `resolved`, `note` |
| `eta_minutes` | `SMALLINT` | NULL | Estimasi waktu tiba (opsional) |
| `note` | `TEXT` | NULL | Keterangan tindakan |
| `responded_at` | `TIMESTAMPTZ` | NOT NULL | Waktu respons |
| `created_at` | `TIMESTAMPTZ` | DEFAULT NOW(), NOT NULL | Audit server |

- **Index:** `(tenant_id, sos_alert_id, responded_at ASC)`

---

### 4.11 `siaga_location_shares`
**Tujuan:** Mengelola sesi berbagi lokasi secara eksplisit dengan izin dan waktu kedaluwarsa yang jelas.

| Kolom | Tipe Data | Constraint / Default | Keterangan |
|---|---|---|---|
| `id` | `UUID` | PK | ID sesi share lokasi |
| `tenant_id` | `UUID` | FK `tenants.id` ON DELETE CASCADE, NOT NULL | Isolasi tenant |
| `group_id` | `UUID` | FK `siaga_groups.id` ON DELETE CASCADE, NOT NULL | Grup yang diizinkan melihat |
| `user_id` | `UUID` | FK `users.id` ON DELETE CASCADE, NOT NULL | Pengguna yang berbagi lokasi |
| `device_id` | `UUID` | FK `siaga_devices.id` ON DELETE CASCADE, NOT NULL | Perangkat pengirim |
| `share_mode` | `VARCHAR(30)` | NOT NULL | `off`, `sos_only`, `timed_live`, `patrol_shift` |
| `precision_level` | `VARCHAR(30)` | DEFAULT `'exact'`, NOT NULL | `exact`, `approximate_100m` |
| `is_active` | `BOOLEAN` | DEFAULT TRUE, NOT NULL | Aktif atau sudah dihentikan |
| `started_at` | `TIMESTAMPTZ` | DEFAULT NOW(), NOT NULL | Mulai berbagi |
| `expires_at` | `TIMESTAMPTZ` | NOT NULL | Batas waktu berhenti otomatis |
| `stopped_at` | `TIMESTAMPTZ` | NULL | Waktu dihentikan manual oleh pengguna |
| `updated_at` | `TIMESTAMPTZ` | DEFAULT NOW(), NOT NULL | Update terakhir |

- **Index:** `(tenant_id, group_id, is_active)`, `(user_id, is_active, expires_at)`

---

### 4.12 `siaga_location_updates`
**Tujuan:** Menyimpan koordinat lokasi terbaru yang terikat pada sesi `siaga_location_shares` beserta indikator kesegaran lokasi.

| Kolom | Tipe Data | Constraint / Default | Keterangan |
|---|---|---|---|
| `id` | `UUID` | PK | ID pembaruan koordinat |
| `tenant_id` | `UUID` | FK `tenants.id` ON DELETE CASCADE, NOT NULL | Isolasi tenant |
| `location_share_id` | `UUID` | FK `siaga_location_shares.id` ON DELETE CASCADE, NOT NULL | Sesi berbagi lokasi induk |
| `user_id` | `UUID` | FK `users.id` ON DELETE CASCADE, NOT NULL | Pengguna |
| `device_id` | `UUID` | FK `siaga_devices.id` ON DELETE CASCADE, NOT NULL | Perangkat |
| `latitude` | `NUMERIC(9,6)` | NOT NULL | Lintang |
| `longitude` | `NUMERIC(9,6)` | NOT NULL | Bujur |
| `accuracy_meters` | `INTEGER` | NULL | Akurasi meter |
| `freshness_state` | `VARCHAR(20)` | DEFAULT `'realtime'`, NOT NULL | `realtime` (<= 2 menit), `last_known` (2–30 menit), `expired` (> 30 menit) |
| `recorded_at` | `TIMESTAMPTZ` | NOT NULL | Waktu pengukuran GPS di perangkat |
| `expires_at` | `TIMESTAMPTZ` | NOT NULL | Batas validitas koordinat |
| `received_at` | `TIMESTAMPTZ` | DEFAULT NOW(), NOT NULL | Waktu masuk server |

- **Index:** `(tenant_id, user_id, recorded_at DESC)`, `(expires_at)` untuk job purge retensi (default retensi riwayat non-SOS max 24 jam).

---

### 4.13 `siaga_member_status`
**Tujuan:** Menyimpan status keselamatan terkini warga dengan timestamp dan masa berlaku (*staleness prevention*).

| Kolom | Tipe Data | Constraint / Default | Keterangan |
|---|---|---|---|
| `id` | `UUID` | PK | ID status |
| `tenant_id` | `UUID` | FK `tenants.id` ON DELETE CASCADE, NOT NULL | Isolasi tenant |
| `user_id` | `UUID` | FK `users.id` ON DELETE CASCADE, NOT NULL | Warga |
| `last_device_id` | `UUID` | FK `siaga_devices.id` ON DELETE SET NULL, NULL | Perangkat pembaru |
| `safety_status` | `VARCHAR(20)` | DEFAULT `'unknown'`, NOT NULL | `safe`, `need_help`, `injured`, `unknown`, `offline` |
| `status_note` | `VARCHAR(255)` | NULL | Catatan singkat kondisi |
| `related_sos_id` | `UUID` | FK `siaga_sos_alerts.id` ON DELETE SET NULL, NULL | Tautan jika status muncul dari SOS |
| `client_updated_at` | `TIMESTAMPTZ` | NOT NULL | Waktu pembaruan dari perangkat |
| `expires_at` | `TIMESTAMPTZ` | NOT NULL | Setelah lewat batas ini, UI/API menandai stale (`unknown`/butuh update) |
| `server_updated_at` | `TIMESTAMPTZ` | DEFAULT NOW(), NOT NULL | Waktu masuk server |
| `created_at` | `TIMESTAMPTZ` | DEFAULT NOW(), NOT NULL | Dibuat |

- **Unique:** `(tenant_id, user_id)` untuk baris status aktif terkini (riwayat perubahan status dicatat di `siaga_audit_logs`).
- **Index:** `(tenant_id, safety_status, expires_at)`

---

### 4.14 `siaga_bridge_nodes`
**Tujuan:** Pendaftaran, kebijakan baterai, dan pemantauan kesehatan perangkat perantara (*Bridge/Relay*).

| Kolom | Tipe Data | Constraint / Default | Keterangan |
|---|---|---|---|
| `id` | `UUID` | PK | ID node bridge |
| `tenant_id` | `UUID` | FK `tenants.id` ON DELETE CASCADE, NOT NULL | Isolasi tenant |
| `device_id` | `UUID` | FK `siaga_devices.id` ON DELETE CASCADE, NOT NULL | Perangkat |
| `user_id` | `UUID` | FK `users.id` ON DELETE CASCADE, NOT NULL | Pemilik perangkat |
| `is_bridge_enabled` | `BOOLEAN` | DEFAULT FALSE, NOT NULL | Persetujuan pengguna & pengurus aktif |
| `bridge_mode` | `VARCHAR(30)` | DEFAULT `'online_gateway'`, NOT NULL | `online_gateway`, `offline_store_forward`, `dual` |
| `battery_saver_policy` | `VARCHAR(30)` | DEFAULT `'above_30_pct'`, NOT NULL | `always_on_charging`, `above_30_pct`, `above_50_pct`, `manual_only` |
| `max_hop_limit` | `SMALLINT` | DEFAULT 2, NOT NULL CHECK (`max_hop_limit BETWEEN 1 AND 3`) | Batas maksimum hop |
| `max_queue_mb` | `SMALLINT` | DEFAULT 10, NOT NULL | Batas ukuran antrean relay lokal |
| `current_health_status` | `VARCHAR(20)` | DEFAULT `'offline'`, NOT NULL | `active`, `standby`, `low_battery`, `paused`, `offline` |
| `forwarded_count` | `INTEGER` | DEFAULT 0, NOT NULL | Statistik paket yang diteruskan |
| `last_heartbeat_at` | `TIMESTAMPTZ` | NULL | Heartbeat terakhir |
| `approved_by` | `UUID` | FK `users.id`, NULL | Pengurus yang menyetujui node ini |
| `created_at` | `TIMESTAMPTZ` | DEFAULT NOW(), NOT NULL | Dibuat |
| `updated_at` | `TIMESTAMPTZ` | DEFAULT NOW(), NOT NULL | Diperbarui |

- **Unique:** `(tenant_id, device_id)`
- **Index:** `(tenant_id, is_bridge_enabled, current_health_status)`

---

### 4.15 `siaga_relay_routes`
**Tujuan:** Menyimpan topologi/rute relay yang terakhir dilaporkan node bridge untuk observabilitas & diagnostik jangkauan lingkungan.

| Kolom | Tipe Data | Constraint / Default | Keterangan |
|---|---|---|---|
| `id` | `UUID` | PK | ID entri rute |
| `tenant_id` | `UUID` | FK `tenants.id` ON DELETE CASCADE, NOT NULL | Isolasi tenant |
| `bridge_node_id` | `UUID` | FK `siaga_bridge_nodes.id` ON DELETE CASCADE, NOT NULL | Node bridge pelapor |
| `source_device_id` | `UUID` | FK `siaga_devices.id` ON DELETE CASCADE, NOT NULL | Perangkat asal yang dijangkau |
| `target_scope` | `VARCHAR(30)` | NOT NULL | `tenant_server`, `group_cluster`, `device_peer` |
| `target_id` | `VARCHAR(100)` | NOT NULL | ID tujuan atau `'cloud'` |
| `transport_type` | `VARCHAR(30)` | NOT NULL | `wifi_direct`, `ble_gatt`, `nearby_cluster`, `cellular_uplink` |
| `hop_count` | `SMALLINT` | DEFAULT 1, NOT NULL | Jarak hop |
| `rssi_dbm` | `SMALLINT` | NULL | Kekuatan sinyal terakhir |
| `estimated_latency_ms` | `INTEGER` | NULL | Estimasi latensi |
| `is_active` | `BOOLEAN` | DEFAULT TRUE, NOT NULL | Status aktif rute |
| `last_verified_at` | `TIMESTAMPTZ` | DEFAULT NOW(), NOT NULL | Terakhir terverifikasi |
| `expires_at` | `TIMESTAMPTZ` | NOT NULL | TTL rute |

- **Index:** `(tenant_id, bridge_node_id, is_active)`, `(tenant_id, source_device_id)`

---

### 4.16 `siaga_relay_envelopes`
**Tujuan:** Registry deduplikasi sisi server terhadap amplop relay terenkripsi yang berhasil masuk dari bridge (*loop & replay defense*).

| Kolom | Tipe Data | Constraint / Default | Keterangan |
|---|---|---|---|
| `id` | `UUID` | PK | ID catatan amplop |
| `tenant_id` | `UUID` | FK `tenants.id` ON DELETE CASCADE, NOT NULL | Isolasi tenant |
| `envelope_id` | `UUID` | NOT NULL | ID unik global amplop buatan pengirim asal |
| `origin_device_id` | `UUID` | FK `siaga_devices.id`, NOT NULL | Perangkat pembuat amplop |
| `last_bridge_node_id` | `UUID` | FK `siaga_bridge_nodes.id`, NULL | Bridge yang mengirim ke cloud |
| `payload_type` | `VARCHAR(30)` | NOT NULL | `sos`, `chat`, `location`, `status` |
| `hop_count` | `SMALLINT` | NOT NULL | Jumlah hop saat tiba di server |
| `max_hops` | `SMALLINT` | NOT NULL | Batas hop amplop |
| `ttl_expires_at` | `TIMESTAMPTZ` | NOT NULL | TTL amplop |
| `signature_valid` | `BOOLEAN` | NOT NULL | Hasil verifikasi tanda tangan Ed25519 pengirim asal |
| `received_at` | `TIMESTAMPTZ` | DEFAULT NOW(), NOT NULL | Waktu diterima server |

- **Unique:** `(tenant_id, envelope_id)`
- **Index:** `(tenant_id, origin_device_id, received_at DESC)`

---

### 4.17 `siaga_sync_queue` (Server-Side Outbound Queue)
**Tujuan:** Antrean sinkronisasi sisi server untuk mengirimkan kembali pesan, SOS, atau pembaruan status kepada perangkat anggota yang sedang offline ketika perangkat tersebut kembali online. **Berbeda dari antrean lokal pada Android Room.**

| Kolom | Tipe Data | Constraint / Default | Keterangan |
|---|---|---|---|
| `id` | `UUID` | PK | ID antrean server |
| `tenant_id` | `UUID` | FK `tenants.id` ON DELETE CASCADE, NOT NULL | Isolasi tenant |
| `target_user_id` | `UUID` | FK `users.id` ON DELETE CASCADE, NOT NULL | Penerima |
| `target_device_id` | `UUID` | FK `siaga_devices.id` ON DELETE CASCADE, NOT NULL | Perangkat target |
| `entity_type` | `VARCHAR(30)` | NOT NULL | `message`, `sos_alert`, `sos_response`, `member_status` |
| `entity_id` | `UUID` | NOT NULL | ID entitas terkait |
| `payload_json` | `JSONB` | NOT NULL | Amplop/ringkasan event untuk dikirim saat pull/reconnect |
| `status` | `VARCHAR(20)` | DEFAULT `'pending'`, NOT NULL | `pending`, `dispatched`, `acked`, `expired` |
| `retry_count` | `SMALLINT` | DEFAULT 0, NOT NULL | Jumlah percobaan push |
| `next_retry_at` | `TIMESTAMPTZ` | DEFAULT NOW(), NOT NULL | Jadwal retry berikutnya |
| `created_at` | `TIMESTAMPTZ` | DEFAULT NOW(), NOT NULL | Masuk antrean |
| `acked_at` | `TIMESTAMPTZ` | NULL | Waktu dikonfirmasi diterima perangkat |

- **Index:** `(tenant_id, target_device_id, status, next_retry_at)`

---

### 4.18 `siaga_audit_logs`
**Tujuan:** Jejak audit keamanan dan insiden khusus Rukunin Siaga (terpisah dari `audit_logs` keuangan agar volume event komunikasi tidak mengganggu audit kas).

| Kolom | Tipe Data | Constraint / Default | Keterangan |
|---|---|---|---|
| `id` | `UUID` | PK | ID audit log Siaga |
| `tenant_id` | `UUID` | FK `tenants.id` ON DELETE CASCADE, NOT NULL | Isolasi tenant |
| `actor_user_id` | `UUID` | FK `users.id` ON DELETE SET NULL, NULL | Pelaku |
| `actor_device_id` | `UUID` | FK `siaga_devices.id` ON DELETE SET NULL, NULL | Perangkat pelaku |
| `action` | `VARCHAR(100)` | NOT NULL | Mis. `device.registered`, `sos.triggered`, `bridge.revoked` |
| `entity_type` | `VARCHAR(60)` | NOT NULL | Jenis entitas |
| `entity_id` | `UUID` | NULL | ID entitas |
| `metadata_json` | `JSONB` | NULL | Ringkasan non-rahasia (tanpa plaintext chat atau token) |
| `ip_hash` | `TEXT` | NULL | Hash IP |
| `created_at` | `TIMESTAMPTZ` | DEFAULT NOW(), NOT NULL | Waktu kejadian |

- **Index:** `(tenant_id, created_at DESC)`, `(tenant_id, entity_type, entity_id)`

---

## 5. Pemisahan Antrean Offline Perangkat (Android Room + SQLCipher)

Database lokal pada Android **bukan** salinan langsung `siaga_sync_queue`. Tabel lokal berikut berjalan di perangkat warga dengan enkripsi AES-256 (`SQLCipher`):

| Tabel Lokal (Room) | Tujuan | Perbedaan dengan Server |
|---|---|---|
| `local_outbox_queue` | Menyimpan pesan chat, SOS, dan update status buatan pengguna saat perangkat offline atau dalam proses kirim (`pending_local`, `sent_local_peer`, `sent_bridge`, `synced_cloud`, `failed`) | Hanya milik perangkat pengirim; menyertakan `client_message_id` / `client_sos_id` & retry backoff |
| `local_relay_buffer` | Menyimpan amplop terenkripsi milik **perangkat lain** saat HP bertindak sebagai Bridge `offline_store_forward` | Menyimpan `envelope_id`, `seen_path_hashes`, `hop_count`, `max_hops`, `ttl_expires_at`, dan blob terenkripsi tanpa kunci dekripsi |
| `local_seen_envelopes` | Cache deduplikasi & anti-loop untuk paket Wi-Fi Direct / BLE / Relay yang sudah diterima | Otomatis dibersihkan setelah `ttl_expires_at` lewat |
| `local_group_keys` | Kunci simetris grup (*Sender Key / Group Key*) per `epoch` & sertifikat keanggotaan lokal bertanda tangan server | Disimpan terenkripsi dengan hardware-backed Android Keystore |
| `local_messages_cache` | Salinan dekripsi pesan grup untuk ditampilkan di UI offline | Disinkronkan dari Wi-Fi Direct maupun `/sync/pull` |
| `local_sos_cache` | Daftar SOS aktif & riwayat ringkas lokal | Dapat diupdate dari mode lokal maupun online |
| `local_sync_cursors` | Menyimpan `last_server_sync_at` per `tenant_id` dan `group_id` | Menjadi acuan `GET /api/v1/siaga/sync/pull` |

---

## 6. Aturan Tenant Isolation & PostgreSQL RLS

Setiap koneksi FastAPI ke PostgreSQL untuk permintaan tenant-scoped wajib mengeksekusi dalam transaksi:
```sql
SELECT set_config('app.current_tenant_id', :tenant_id, true);
```
Contoh kebijakan RLS pada tabel `siaga_*`:
```sql
ALTER TABLE siaga_sos_alerts ENABLE ROW LEVEL SECURITY;

CREATE POLICY tenant_isolation_siaga_sos_alerts
ON siaga_sos_alerts
USING (tenant_id = current_setting('app.current_tenant_id', true)::uuid)
WITH CHECK (tenant_id = current_setting('app.current_tenant_id', true)::uuid);
```
Seluruh composite foreign key antar tabel penting (misalnya `siaga_group_members -> siaga_groups`, `siaga_messages -> siaga_groups`, `siaga_sos_responses -> siaga_sos_alerts`) wajib memvalidasi kesamaan `tenant_id` di layer service dan/atau melalui constraint komposit `(tenant_id, id)`.
