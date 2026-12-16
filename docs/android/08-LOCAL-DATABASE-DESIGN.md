# 08 — Local Database Design (Room + SQLCipher)

Database lokal Rukunin Android menggunakan **Room `2.6.1`** di atas **SQLCipher (`net.zetetic:sqlcipher-android:4.6.1`)** dengan kunci enkripsi 256-bit yang di-wrap oleh **Android Keystore (AES-256-GCM)** dan disimpan di `EncryptedDataStore`. Seluruh tabel Room diisolasi berdasarkan `tenantId` aktif.

> **Larangan Keamanan:** Data sensitif (token Bearer, secret kunci privat Ed25519/X25519, passphrase Wi-Fi Direct, maupun gambar bukti QRIS ukuran mentah) **tidak boleh** disimpan ke `SharedPreferences` biasa. Token dan materi kunci disimpan di `:core:security` (Android Keystore + Tink AES-256-GCM).

---

## 1. Daftar Lengkap Entity Room (13 Tabel)

| No | Entity Room (`@Entity`) | Tabel Server Sumber (`src/db/schema.ts`) | Primary Key | Foreign Key & Index Utama | Masa Kedaluwarsa / Retensi |
|---|---|---|---|---|---|
| 1 | `CachedUser` | `users`, `memberships` | `userId` (`String`) | Index `(tenantId, role)` | Selama sesi login aktif; wipe saat logout |
| 2 | `CachedHousehold` | `households` | `id` (`String`) | Index `(tenantId, houseCode)` | TTL cache 24 jam (diperbarui setiap fetch) |
| 3 | `CachedResident` | `residents` | `id` (`String`) | FK `householdId -> CachedHousehold(id)` (`CASCADE`), Index `(tenantId, householdId)`, `(userId)` | TTL cache 24 jam (khusus warga: hanya rumah sendiri) |
| 4 | `CachedInvoice` | `invoices` | `id` (`String`) | FK `householdId -> CachedHousehold(id)`, Index `(tenantId, status, dueDate)`, `(householdId)` | TTL cache 6 jam untuk badge/ringkasan offline |
| 5 | `CachedPayment` | `payments` (+ `payment_allocations` summary JSON) | `id` (`String`) | FK `householdId -> CachedHousehold(id)`, Index `(tenantId, paidAt, status)` | **Tidak menyimpan `proofDataUrl` Base64 besar di Room** (pakai file terenkripsi/cache disk Coil terbatas max 20 MB); retensi 90 hari |
| 6 | `CachedAnnouncement` | `announcements` | `id` (`String`) | Index `(tenantId, publishedAt)` | TTL cache 30 hari |
| 7 | `CachedSiagaGroup` | `siaga_groups`, `siaga_group_members`, `siaga_channels` | `id` (`String`) | Index `(tenantId, isDefault, isActive)` | Refresh pada `GET /siaga/bootstrap` |
| 8 | `CachedMessage` | `siaga_messages`, `siaga_message_receipts` | `clientMessageId` (`String`) | FK `groupId -> CachedSiagaGroup(id)` (`CASCADE`), Unique Index `(tenantId, clientMessageId)`, Index `(groupId, originCreatedAt)` | Retensi maksimal 1.000 pesan per grup atau 30 hari |
| 9 | `CachedSOS` | `siaga_sos_alerts`, `siaga_sos_responses` | `clientSosId` (`String`) | FK `groupId -> CachedSiagaGroup(id)`, Index `(tenantId, status, triggeredAt)`, Unique Index `(serverId)` | Retensi 90 hari; insiden `triggered`/`responding` tidak boleh kena auto-eviction |
| 10 | `CachedLocation` | `siaga_location_updates`, `siaga_location_shares` | `userId` (`String`) | Index `(tenantId, groupId, expiresAt)` | **Wajib dipangkas otomatis** setelah `expiresAt + 1 jam` (`freshnessState` menjadi `EXPIRED` lalu dihapus) |
| 11 | `CachedMemberStatus` | `siaga_member_status` | `userId` (`String`) | Index `(tenantId, safetyStatus, expiresAt)` | Disinkronkan via bootstrap / WS; flag `isStale` otomatis saat `now > expiresAt` |
| 12 | `PendingSyncOperation` | Antrean lokal outbox Android -> `POST /siaga/sync/push` | `operationId` (`String`) | Index `(tenantId, status, priority, nextRetryAt)`, Unique Index `(dedupKey)` | Dihapus setelah `status = SYNCED` (>24 jam) atau kadaluarsa > 7 hari |
| 13 | `DeviceSession` | `siaga_devices`, `siaga_sessions` + metadata lokal | `deviceUuid` (`String`) | Index `(tenantId, userId, trustStatus)` | Diperbarui saat device registration & heartbeat; wiped saat revoke/logout |

---

## 2. Spesifikasi Skema Entity & Relasi Utama (Kotlin Room)

### 2.1 Relasi Entitas (`@Embedded` + `@Relation`)
- `HouseholdWithResidents`: menggabungkan `CachedHousehold` dengan list `CachedResident` dan ringkasan `CachedInvoice` untuk layar detail rumah tanpa query N+1.
- `SiagaGroupWithActiveSos`: menggabungkan `CachedSiagaGroup` dengan daftar `CachedSOS` yang belum `resolved`.

### 2.2 Definisi Kolom Kritis (`CachedInvoice`, `CachedMessage`, `CachedSOS`, `PendingSyncOperation`)

```kotlin
@Entity(
    tableName = "cached_invoices",
    indices = [
        Index(value = ["tenantId", "status", "dueDate"]),
        Index(value = ["tenantId", "householdId"])
    ]
)
data class CachedInvoice(
    @PrimaryKey val id: String,
    val tenantId: String,
    val householdId: String,
    val feeTypeId: String,
    val feeNameSnapshot: String,
    val periodLabel: String,
    val periodStart: String,      // ISO Date yyyy-MM-dd
    val periodEnd: String,
    val dueDate: String,
    val amount: String,           // Decimal string e.g. "50000.00" (tanpa Double)
    val paidAmount: String,
    val status: String,           // unpaid | partially_paid | paid | overdue | cancelled
    val syncedAtEpochMs: Long
)

@Entity(
    tableName = "cached_messages",
    indices = [
        Index(value = ["tenantId", "groupId", "originCreatedAtEpochMs"]),
        Index(value = ["serverId"])
    ]
)
data class CachedMessage(
    @PrimaryKey val clientMessageId: String,
    val serverId: String?,
    val tenantId: String,
    val groupId: String,
    val channelId: String?,
    val senderUserId: String,
    val senderName: String,
    val messageType: String,      // text | location | sos_ref | system
    val plaintextOrCipher: String,
    val encryptionScheme: String, // tls_server | e2ee_xchacha20_local
    val originMode: String,       // online | wifi_direct | bridge_relay
    val deliveryStatus: String,   // queued_local | sent_p2p | synced_server | delivered | read
    val hopCount: Int,
    val originCreatedAtEpochMs: Long,
    val expiresAtEpochMs: Long?
)

@Entity(
    tableName = "pending_sync_operations",
    indices = [
        Index(value = ["tenantId", "state", "priority", "nextRetryAtEpochMs"]),
        Index(value = ["dedupKey"], unique = true)
    ]
)
data class PendingSyncOperation(
    @PrimaryKey val operationId: String,
    val tenantId: String,
    val dedupKey: String,         // misal "sos:<clientSosId>" atau "chat:<clientMessageId>"
    val operationType: String,    // SEND_CHAT | TRIGGER_SOS | ACK_SOS | UPDATE_STATUS | BRIDGE_ENVELOPE
    val priority: Int,            // 0 = SOS Critical, 1 = Status/ACK, 2 = Chat, 3 = Relay Envelope
    val payloadJson: String,
    val transportAttempted: String, // none | ble | wifi_direct | bridge | waiting_internet
    val state: String,            // PENDING | IN_FLIGHT | RELAYED_P2P | SYNCED | FAILED_PERMANENT
    val retryCount: Int,
    val nextRetryAtEpochMs: Long,
    val createdAtEpochMs: Long,
    val expiresAtEpochMs: Long
)
```

---

## 3. Strategi Migrasi & Pembersihan Cache

1. **Schema Export Wajib:** `ksp { arg("room.schemaLocation", "$projectDir/schemas") }` di `:core:database` sehingga setiap perubahan skema tercatat di Git dalam JSON schema snapshot.
2. **Aturan Migrasi Eksplisit:** **Dilarang menggunakan `fallbackToDestructiveMigration()` pada build `staging`/`prod`**, karena dapat menghapus antrean SOS/Chat yang belum tersinkron. Wajib menulis objek `Migration(startVersion, endVersion)`.
3. **Tenant Switching Isolation:** Semua DAO query wajib menyertakan `WHERE tenantId = :activeTenantId`. Ketika pengguna mencabut membership dari sebuah RT, `TenantCleanupUseCase` menghapus seluruh baris dengan `tenantId` terkait dalam satu transaksi DB.
4. **TTL & Eviction Worker:** `CacheHousekeepingWorker` berjalan tiap 24 jam via WorkManager untuk menghapus `CachedLocation` yang kedaluwarsa dan `CachedMessage` di atas batas retensi 30 hari.

---

## 4. Kebijakan Konflik (*Conflict Resolution*)

| Domain Data | Sumber Kebenaran (*Authoritative Source*) | Kebijakan Saat Konflik |
|---|---|---|
| **Tagihan, Pembayaran, Buku Kas** | **PostgreSQL Server** | **Server-Wins Mutlak.** Klien selalu mengganti baris Room dengan respons terbaru server. |
| **Chat Siaga (`CachedMessage`)** | **Append-Only + Deduplikasi UUID** | Idempoten berdasarkan `(tenantId, senderUserId, clientMessageId)`. Urutan tampilan memakai `originCreatedAtEpochMs` dengan penanda waktu server jika selisih jam perangkat > 5 menit. |
| **SOS Alert (`CachedSOS`)** | **Server Monotonic State Machine + Lokal Idempoten** | Insiden baru dideduplikasi via `clientSosId`. Perubahan status mengikuti hierarki terminal (`triggered -> acknowledged -> responding -> resolved/cancelled`); klien tidak dapat membalikkan status yang sudah `resolved` di server. |
| **Status Keselamatan (`CachedMemberStatus`)** | **Last-Write-Wins (LWW) dengan `clientUpdatedAt`** | Server membandingkan `clientUpdatedAt` saat menerima update offline agar status lama dari antrean yang baru terkirim tidak menimpa status lebih baru. |

---

## 5. Batas Tegas Fitur Offline vs Online-Only

| Kapabilitas / Fitur | Mode Offline (Tanpa Internet) | Syarat & Penjelasan Jujur |
|---|---|---|
| **Lihat Ringkasan Tagihan, Pengumuman, Warga (Read-Only Cache)** | **Didukung** | Menampilkan data terakhir tersinkron lengkap dengan label *"Terakhir diperbarui: <waktu>"*. |
| **Catat/Verifikasi Pembayaran, Pengeluaran, Hapus Tagihan** | **Online-Only** | Tombol aksi diblokir dengan penjelasan jelas untuk menjaga integritas akuntansi dan bukti transfer. |
| **Ajukan Bukti Pembayaran Warga (`POST /resident/payments`)** | **Online-Only (Draft Form Lokal Opsional)** | Pembayaran tidak pernah dianggap lunas di HP; pengguna hanya boleh menyimpan foto/draft untuk dikirim ketika sinyal kembali. |
| **Push-to-Talk (PTT) & Chat Grup** | **Didukung via Wi-Fi Direct Lokal (1-Hop)** | Hanya menjangkau anggota yang terhubung langsung ke cluster Wi-Fi Direct / pos ronda terdekat. |
| **Kirim SOS & Status Keselamatan** | **Disimpan ke Antrean + Kirim via Radio Lokal Bila Ada Peer** | Jika tidak ada internet maupun peer radio terdekat, aplikasi wajib memberi tahu: *"Tidak ada jalur keluar saat ini — tersimpan menunggu koneksi/peer"*. |
| **Login Akun Baru** | **Online-Only** | Sesi lama tetap dapat dibuka jika token/identitas tersimpan terenkripsi dan belum dicabut. |
