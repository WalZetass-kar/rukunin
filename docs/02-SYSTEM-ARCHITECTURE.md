# 02 — System Architecture

## 1. Arsitektur Tingkat Tinggi (Hybrid Platform)

Rukunin berkembang dari arsitektur Web/API modular monolith menjadi **Hybrid Multi-Tenant Architecture** yang melayani dua klien utama secara konsisten:
1. **Web Platform / PWA (Next.js + TypeScript + Tailwind CSS + shadcn/ui):** Pengelolaan administrasi & keuangan RT/RW, serta **Command & Governance Dashboard Rukunin Siaga** pada mode online.
2. **Android Native App (Kotlin + Jetpack Compose):** Klien utama **Rukunin Siaga** yang mengorkestrasi komunikasi **Online**, **Offline (Wi-Fi Direct + BLE)**, dan **Hybrid Bridge/Store-and-Forward** dengan dukungan *Foreground Service*, *Room (SQLCipher)*, dan audio latensi rendah.

```mermaid
flowchart TB
    subgraph Warga_Devices["Perangkat Warga & Pengurus"]
        ANDROID["Android Native App\n(Kotlin + Compose + Room/SQLCipher)\n[Primary Siaga Client]"]
        WEB["Next.js Web / PWA\n(TypeScript + shadcn/ui)\n[Core Admin & Online Siaga]"]
    end

    subgraph Offline_Local["Jalur Offline Lokal (Tanpa Internet)"]
        BLE["BLE Discovery & Micro-SOS Beacon"]
        WFD["Wi-Fi Direct (WifiP2pManager)\nOpus/UDP (PTT) + TLS-TCP (Chat/SOS/Sync)"]
        BRIDGE["Bridge / Relay Node\n(Store-and-Forward + Online Gateway)"]
    end

    subgraph Cloud_Infra["Infrastruktur Cloud Rukunin"]
        NGINX["Nginx / Reverse Proxy + TLS"]
        API["FastAPI Modular Monolith\n(Core Modules + Siaga Modules)"]
        WS["WebSocket Gateway\n(/api/v1/siaga/ws)"]
        SFU["WebRTC SFU (LiveKit / mediasoup)\n+ STUN/TURN (coturn)"]
        REDIS["Redis\n(Pub/Sub, Floor Lock, Presence, Rate Limit)"]
        PG[("PostgreSQL\nCore Tables + siaga_* Tables + RLS")]
        S3[("Object Storage S3\nBukti Keuangan & Opsional Lampiran")]
        FCM["Firebase Cloud Messaging (FCM)"]
    end

    ANDROID <-->|"Wi-Fi Direct / BLE Lokal"| Offline_Local
    BRIDGE -->|"Seluler 4G/5G (Saat Tersedia)"| NGINX
    ANDROID <-->|"HTTPS REST + WSS"| NGINX
    ANDROID <-->|"SRTP/DTLS Audio PTT"| SFU
    WEB <-->|"HTTPS REST + WSS"| NGINX
    WEB <-->|"WebRTC Audio (Opsional Admin)"| SFU

    NGINX --> API
    NGINX --> WS
    API --> PG
    API --> S3
    API --> REDIS
    API --> FCM
    API -->|"Terbitkan Room Token"| SFU
    WS <--> REDIS
    WS --> PG
    FCM -->|"Wake-up SOS / Chat"| ANDROID
```

---

## 2. Komponen Teknologi Lengkap

| Lapisan | Teknologi | Tanggung Jawab | Catatan Revisi |
|---|---|---|---|
| **Web / PWA** | Next.js + TypeScript + Tailwind CSS + shadcn/ui + Recharts | UI administrasi & keuangan RT/RW, dashboard monitoring Siaga online, peta SOS online | Tidak menjalankan Wi-Fi Direct / BLE lokal |
| **Android Native** | Kotlin + Jetpack Compose + Material 3 | Klien utama Rukunin Siaga (PTT, SOS, Chat, Map, Bridge, Status) | Baru — wajib untuk akses hardware radio & background service |
| **Android Local DB** | Room + SQLCipher + Android Keystore | Antrean offline (`local_outbox_queue`), buffer relay (`local_relay_buffer`), cache terenkripsi | Terpisah dari `siaga_sync_queue` di server |
| **Backend API** | Python FastAPI + Pydantic + SQLAlchemy 2 + Alembic | Business logic Core & Siaga, validasi, otorisasi, token SFU | Tetap modular monolith |
| **Real-time Signaling** | FastAPI WebSocket (`/api/v1/siaga/ws`) + Redis Pub/Sub | Signaling PTT floor control, chat event, SOS broadcast, status warga, presence | Baru untuk Siaga |
| **Online Audio Media** | WebRTC SFU (LiveKit / mediasoup) + STUN/TURN (coturn) | Distribusi stream audio PTT grup saat online | Dipilih menggantikan raw WebSocket audio / P2P N-mesh |
| **Offline Radio** | BLE (Discovery) + Wi-Fi Direct (Transport) | Peer discovery hemat daya, PTT UDP lokal, chat/SOS/sync lokal | Dengan evaluasi batasan hardware & prototype terpisah |
| **Database** | PostgreSQL (+ PostGIS opsional / lat-lng terindeks) | Data transaksi Rukunin Core + data Rukunin Siaga (`siaga_*`) | Wajib tenant isolation (`tenant_id` + RLS) |
| **Push & Jobs** | FCM + Background Worker (Celery/ARQ/FastAPI worker) + Redis | Notifikasi darurat SOS, timer eskalasi SOS, retry sync server | Baru untuk Siaga |
| **File Storage** | S3-compatible private bucket | Bukti pembayaran/pengeluaran; foto darurat/log jika diizinkan | Akses via signed URL berumur pendek |

---

## 3. Struktur Modular Backend (FastAPI)

Seluruh modul Rukunin Siaga hidup di dalam modular monolith yang sama agar berbagi konteks autentikasi, `tenant_id`, dan keanggotaan tanpa duplikasi layanan, namun **terpisah secara domain** dari modul keuangan:

```text
backend/
  app/
    main.py
    core/
      config.py
      security.py              # JWT access/refresh + device signature verification
      permissions.py           # RBAC Core + Siaga group permissions
      tenant_context.py        # Resolusi tenant_id otoritatif dari membership
      database.py
      redis.py                 # Pub/Sub, PTT distributed lock, rate limiter
    modules/
      # --- Rukunin Core (Dipertahankan) ---
      auth/
      tenants/
      memberships/
      households/
      residents/
      invitations/
      cash_accounts/
      fee_types/
      invoices/
      payments/
      ledger/
      expenses/
      reports/
      announcements/
      audit/
      # --- Rukunin Siaga (Baru) ---
      siaga_devices/           # Device registration, key binding, revocation
      siaga_groups/            # Groups, channels, siaga_group_members
      siaga_ptt/               # Floor control, SFU room token, siaga_ptt_sessions
      siaga_chat/              # Messages, E2EE envelopes, receipts
      siaga_sos/               # Trigger, ACK, respond, escalation worker, resolve
      siaga_location/          # Active shares, ephemeral updates, freshness check
      siaga_status/            # Member safety status & expiry handling
      siaga_bridge/            # Bridge registration, health, relay ingestion & dedup
      siaga_sync/              # Batch push/pull & server sync queue
      siaga_ws/                # WebSocket connection manager & event dispatcher
      siaga_audit/             # Audit log operasional Siaga
    workers/
      sos_escalation_worker.py # Escalate unacknowledged SOS
      stale_status_worker.py   # Expire stale locations & safety statuses
      fcm_dispatch_worker.py   # High-priority push delivery
  migrations/
  tests/
```

---

## 4. Arsitektur Tiga Mode Konektivitas (Online, Offline, Hybrid)

### 4.1 Mode Online (Internet Tersedia)
```mermaid
sequenceDiagram
    participant A as Android Pengirim
    participant WS as FastAPI WS + Redis
    participant SFU as WebRTC SFU (LiveKit/mediasoup)
    participant API as FastAPI REST + PostgreSQL
    participant B as Android / Web Penerima

    A->>WS: ptt.request (channel_id, priority)
    WS->>API: Cek membership & izin PTT
    WS->>Redis: SET NX ptt:floor:{channel_id} (TTL 30s)
    WS-->>A: ptt.granted + sfu_token
    A->>SFU: Publish Opus audio track (UDP/SRTP)
    SFU-->>B: Fan-out audio stream
    WS-->>B: ptt.started (speaker_user_id)
    A->>WS: ptt.stopped
    WS->>Redis: DEL ptt:floor:{channel_id}
    WS-->>B: ptt.stopped
```

### 4.2 Mode Offline (Tanpa Internet — Jaringan Lokal Wi-Fi Direct + BLE)
```mermaid
sequenceDiagram
    participant A as HP Warga A
    participant B as HP Warga B (Peer / Group Owner)

    Note over A,B: Fase 1: Discovery Hemat Daya
    A->>B: BLE Advertisement (tenant_hint_hash, ephemeral_device_id, sos_flag)
    Note over A,B: Fase 2: Pembentukan Link & Handshake
    A->>B: Wi-Fi Direct Connect (GO / Client subnet 192.168.49.x)
    A->>B: Local TLS Handshake + Mutual Auth (Ed25519 Signed Membership Ticket)
    Note over A,B: Fase 3: Komunikasi Lokal
    A->>B: UDP Opus Frame (PTT Lokal, floor token via TCP control)
    A->>B: TCP Framed CBOR/Protobuf (Chat E2EE / SOS Lokal / Status)
    B-->>A: Local ACK Receipt (Disimpan di Room SQLCipher)
```

### 4.3 Mode Hybrid & Pergantian Jaringan (*Path Switching & Bridge*)
```mermaid
flowchart LR
    DEV["HP Pengirim (Rukunin Siaga)"] --> CHK{"Cek Jalur Aktif\n(Connection Arbiter)"}
    CHK -->|"Internet Stabil (WS/HTTPS OK)"| ONLINE["Kirim via Online Path\n(WSS + SFU + REST)"]
    CHK -->|"Offline, Ada Peer Wi-Fi Direct"| OFFLINE["Kirim via Local Wi-Fi Direct\n+ Tandai untuk Sync Cloud"]
    CHK -->|"Offline, Ada Bridge Terdekat"| BRIDGE["Kirim Relay Envelope\nke Bridge Node (HP B)"]
    BRIDGE -->|"HP B Punya Seluler"| GW["HP B Unggah ke\nPOST /api/v1/siaga/relay/upload"]
    BRIDGE -->|"HP B Juga Offline"| DTN["HP B Simpan di local_relay_buffer\n(Store-and-Forward, hop+1, TTL)"]
    CHK -->|"Tidak Ada Jalur Sama Sekali"| QUEUE["Simpan di local_outbox_queue\nStatus UI: Menunggu Jalur"]
    QUEUE -->|"Internet / Peer Kembali"| SYNC["WorkManager / Auto-Sync\nIdempotent Push (client_message_id)"]
    ONLINE --> CLOUD[("PostgreSQL + Fanout")]
    GW --> CLOUD
    OFFLINE -->|"Saat Pengirim/Peer Online"| SYNC
    SYNC --> CLOUD
```

---

## 5. Multi-Tenancy, Isolasi Data & Kompatibilitas Core

Model multi-tenancy Rukunin tetap **Shared Database, Shared Schema dengan `tenant_id` wajib** pada seluruh tabel domain tenant (baik Core maupun `siaga_*`) serta **PostgreSQL Row-Level Security (RLS)** sebagai pertahanan berlapis.

Aturan ketat lintas modul:
1. **Satu Sumber Identitas & Membership:** `siaga_groups`, `siaga_devices`, `siaga_sos_alerts`, dan seluruh tabel `siaga_*` merujuk pada `tenants.id` dan `users.id` yang terikat pada `memberships.status = 'active'`.
2. **Validasi Lintas Tenant Nol:** Saat perangkat terhubung via Wi-Fi Direct lokal, pertukaran *Membership Ticket* yang ditandatangani server hanya berlaku untuk `tenant_id` dan `group_id` yang sama; perangkat dari RT lain tidak dapat melakukan handshake masuk grup.
3. **Pemisahan Data Keuangan vs Komunikasi:** Modul `siaga_*` tidak pernah membaca/menulis `invoices`, `payments`, `ledger_entries`, atau `expenses`; sebaliknya, laporan keuangan RT tidak pernah menarik isi pesan chat, rekaman/log PTT, atau koordinat lokasi warga.
4. **Pemisahan Audit Log:** Aksi operasional berfrekuensi tinggi (PTT, relay, sync, location) dicatat di `siaga_audit_logs`, sedangkan perubahan tata kelola organisasi/keuangan tetap dicatat di `audit_logs` inti.

---

## 6. Kebijakan Penyimpanan File & Audio

- **Bukti Keuangan (Core):** Disimpan di object storage S3 privat dengan signed URL berumur pendek.
- **Audio PTT (Siaga):** Bersifat *real-time ephemeral streaming*. Server dan perangkat **tidak** menyimpan rekaman suara PTT secara permanen secara default. Jika fitur rekaman insiden darurat diaktifkan di masa depan, fitur tersebut wajib *opt-in* per tenant dengan notifikasi eksplisit dan retensi otomatis (misalnya auto-purge 7–30 hari).
- **Lampiran Darurat (Opsional Lanjut):** Jika foto insiden SOS ditambahkan pada fase lanjut, file dienkripsi/disimpan di bucket privat terpisah per `tenant_id` dengan kontrol akses hanya bagi anggota grup SOS terkait dan pengurus berwenang.

---

## 7. Keputusan Deployment (Diperbarui)

| Lingkungan | Komponen | Target Deployment |
|---|---|---|
| **Web Frontend** | Next.js Web/PWA | Vercel atau Docker + Nginx |
| **Backend API + WS** | FastAPI + Uvicorn/Gunicorn workers | Ubuntu VPS / Cloud Run / Kubernetes + Nginx TLS (WebSocket upgrade enabled) |
| **State & Broker** | Redis | Managed Redis / Docker container privat |
| **Database** | PostgreSQL | Managed PostgreSQL dengan backup otomatis harian & point-in-time recovery |
| **Media Real-time** | LiveKit Server / mediasoup + `coturn` (STUN/TURN) | Node VPS terpisah berbandwidth rendah-latensi (region `ap-southeast` / Indonesia-Singapura) |
| **Android Client** | APK / AAB (Kotlin) | Google Play Store (Internal/Closed Testing -> Production) + distribusi APK bertanda tangan resmi untuk uji lapangan |
