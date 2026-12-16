# 09 — Hybrid Connectivity & Offline-First Architecture

Dokumen ini menjelaskan cara kerja **Rukunin** dan **Rukunin Siaga** saat perangkat berada dalam kondisi internet stabil (*Online*), terputus total dengan jaringan tetangga lokal (*Offline*), maupun saat berpindah otomatis di antara keduanya (*Hybrid*).

---

## 1. Pemisahan Antrean Lokal Perangkat vs Antrean Server

Agar tidak terjadi kebingungan state antara perangkat warga dan backend PostgreSQL:

| Dimensi | **Antrean Lokal Perangkat (`PendingSyncOperation` di Room)** | **Antrean Sinkronisasi Server (`siaga_sync_queue` di PostgreSQL)** |
|---|---|---|
| **Lokasi & Pemilik** | Database SQLCipher lokal di setiap HP Android. | Database PostgreSQL di backend Express Rukunin. |
| **Tujuan** | Menahan pesan chat, SOS, ACK, dan status yang **dibuat oleh HP ini** saat sinyal uplink ke server mati, agar dapat dikirim lewat BLE/Wi-Fi Direct atau disinkronkan saat online kembali. | Menahan event yang **sudah diterima server** untuk **perangkat penerima lain** yang sedang offline / WebSocket putus, agar dikirim lewat FCM atau saat `GET /sync/pull`. |
| **Kunci Deduplikasi** | `dedupKey` (`clientMessageId`, `clientSosId`, `envelopeId`). | `(tenantId, targetDeviceId, entityType, entityId)` & indeks idempotensi per pesan/SOS. |
| **Mekanisme Pengurasan** | `OutboxSyncCoordinator` -> `POST /api/v1/siaga/sync/push` (via internet) atau `BridgeTransport` (via peer). | `WebSocket broadcast` -> fallback **FCM High-Priority Data** + `GET /api/v1/siaga/sync/pull`. |

---

## 2. Mesin Penentu Jalur (`ConnectionArbiter`)

Komponen `ConnectionArbiter` di `:data:repository` memantau secara reaktif:
1. `ConnectivityManager.NetworkCallback` (mengukur `NET_CAPABILITY_INTERNET` + `NET_CAPABILITY_VALIDATED`).
2. `SiagaWebSocketManager` state (`CONNECTED`, `CONNECTING`, `DISCONNECTED`).
3. `WifiDirectPeerMonitor` & `BleScannerMonitor` (jumlah peer RT terotentikasi yang terlihat).

Dari sinyal tersebut, `ConnectionArbiter` menerbitkan `StateFlow<ConnectivityMode>`:
- **`ONLINE_FULL`:** Internet valid + `WSS /api/v1/siaga/ws` tersambung. REST & WS berjalan penuh; `OutboxSyncCoordinator` menguras antrean lokal.
- **`ONLINE_DEGRADED`:** Internet ada (HTTP REST bisa), WebSocket terputus/reconnecting. SOS/Chat dikirim via REST + antrean disinkronkan; PTT WebSocket mencoba reconnect cepat.
- **`OFFLINE_P2P_LOCAL`:** Internet mati, namun terdeteksi >= 1 peer Wi-Fi Direct / BLE terverifikasi (`OfflineMembershipTicket` valid). Chat & audio PTT berjalan 1-hop; SOS & pesan masuk antrean lokal sekaligus dikirim via radio lokal.
- **`OFFLINE_BRIDGE_AVAILABLE`:** Internet mati, perangkat tidak langsung ke server namun menemukan node Bridge aktif (`capabilityFlags.hasInternetUplink == true` / Bridge DTN). Perangkat mengirim amplop terenkripsi bertanda tangan ke Bridge.
- **`OFFLINE_ISOLATED`:** Tidak ada internet dan tidak ada peer lokal. Read-only cache untuk Rukunin Core, antrean lokal menahan SOS/Chat Siaga dengan UI peringatan jujur.

---

## 3. Diagram Arsitektur Wajib

### 3.1 Online Architecture

```mermaid
flowchart TB
    APP["Rukunin Android App\n(Compose UI + ViewModels + Domain)"]
    REST["OkHttp + Retrofit\n(REST API /api/v1/*)"]
    WS["OkHttp WebSocket\n(WSS /api/v1/siaga/ws)"]
    PTT_ONLINE["PttAudioTransport\n(MVP WS Chunk / Target LiveKit SFU)"]
    FCM["Firebase Cloud Messaging\n(SOS High-Priority Wakeup)"]

    subgraph BACKEND["Backend Rukunin Eksisting (Express + PostgreSQL)"]
        EXP["Express API Server\n(routes.ts + siagaRoutes.ts)"]
        WSS["Node ws Gateway\n(siagaWs.ts)"]
        PG[("PostgreSQL 16\n(16 Core + 18 Siaga Tables)")]
        PUSH["Push Dispatcher [PROPOSED]\n(FCM Admin SDK)"]
    end

    APP --> REST --> EXP --> PG
    APP --> WS <--> WSS --> PG
    APP --> PTT_ONLINE <--> WSS
    PUSH -. "SOS Offline Wakeup" .-> FCM -.-> APP
```

### 3.2 Offline Architecture (Tanpa Internet)

```mermaid
flowchart TB
    UI["Android User Action\n(PTT Hold / SOS / Chat / Cache Read)"]
    ROOM[("Room + SQLCipher\n(13 Entities + Outbox Queue)")]
    ARB["ConnectionArbiter\n(Internet = OFF)"]

    subgraph RADIO["Lapisan Radio Lokal (Single-Hop Cluster)"]
        BLE["BLE Advertising & Scanner\n(Discovery Hemat Daya + Micro-SOS)"]
        WFD["Wi-Fi Direct (WifiP2pManager)\n(GO Pos Ronda .49.1 <-> Client)"]
        AUD["OfflineAudioTransport\n(AudioRecord -> Opus -> UDP :49152)"]
        MSG["LocalControlTransport\n(Noise/TLS TCP :49153 CBOR/JSON)"]
    end

    PEER["HP Tetangga / Node Pos Ronda\n(Validasi OfflineMembershipTicket)"]

    UI --> ARB
    UI <--> ROOM
    ARB --> BLE
    ARB --> WFD
    WFD --> AUD <--> PEER
    WFD --> MSG <--> PEER
    UI -. "Simpan jika 0 peer" .-> ROOM
```

### 3.3 Hybrid Architecture & Bidirectional Sync

```mermaid
flowchart LR
    USER["Aksi Pengguna\n(Chat / SOS / Status / Data Core)"]
    ROOM[("Room + SQLCipher\nLocal Cache & PendingSyncOperation")]
    ARB["ConnectionArbiter"]

    subgraph PATHS["Jalur Pengiriman Adaptif"]
        P_NET["Jalur Online\n(REST + WSS)"]
        P_P2P["Jalur Lokal\n(Wi-Fi Direct + BLE)"]
        P_DTN["Jalur Bridge / DTN\n(Store-and-Forward Node)"]
    end

    SYNC["OutboxSyncCoordinator\n(NetworkCallback + WorkManager)"]
    SERVER[("Express Backend\n/siaga/sync/push & pull\n+ Core REST")]

    USER --> ROOM
    USER --> ARB
    ARB -- "Online" --> P_NET --> SERVER
    ARB -- "Offline + Peer" --> P_P2P
    ARB -- "Offline + Bridge" --> P_DTN -. "Saat Bridge Online" .-> SERVER

    ROOM --> SYNC
    SYNC -- "Backoff Retry + Dedup" --> SERVER
    SERVER -- "Delta + Cache Refresh" --> ROOM
```

---

## 4. Kebijakan Sinkronisasi, Idempotency & Urutan Event

1. **Prioritas Antrean (`priority`):**
   - `0` (*Critical*): Pemicuan SOS & `sos_ack`. Selalu dikirim lebih dulu daripada ratusan pesan chat tertunda.
   - `1` (*High*): Pembaruan status keselamatan (`need_help` / `injured`).
   - `2` (*Normal*): Pesan chat grup (`type = "chat"`).
   - `3` (*Relay*): Amplop titipan tetangga dari mode Bridge (`hopCount > 0`).
2. **Event Ordering & Anti-Jam-Palsu:**
   - Jam internal HP warga bisa tidak sinkron. Client mencatat `originCreatedAtEpochMs`, namun server menetapkan `serverReceivedAt` saat diterima. Pada daftar chat, pengurutan memakai `(originCreatedAtEpochMs, clientMessageId)`, sementara audit log & eskalasi SOS mutlak memakai waktu server.
3. **Deduplikasi Ganda:**
   - **Di HP penerima (P2P + WebSocket + Sync Pull):** Semua pesan & SOS masuk ke Room memakai `@Insert(onConflict = OnConflictStrategy.IGNORE)` atau upsert berbasis `clientMessageId` / `clientSosId` / `envelopeId`, sehingga paket yang sama yang datang lewat Wi-Fi Direct *dan* kemudian lewat WebSocket tidak pernah tampil ganda di layar warga.
   - **Di Server:** `siagaRoutes.ts` (`POST /sync/push`, `POST /groups/:id/messages`, `POST /sos`) sudah menerapkan pengecekan indeks unik `(tenantId, senderUserId, clientMessageId)` dan `(tenantId, senderUserId, clientSosId)`.
4. **Retry Policy & Expiry:**
   - WorkManager `SyncWorker` memakai `BackoffPolicy.EXPONENTIAL` (awal `15 detik`, cap `15 menit`) dengan constraint `NetworkType.CONNECTED`.
   - Amplop Bridge yang melewati `ttlExpiresAt` (default chat 12 jam, SOS 24 jam) dibuang otomatis agar memori perangkat Bridge tidak penuh oleh paket basi.
