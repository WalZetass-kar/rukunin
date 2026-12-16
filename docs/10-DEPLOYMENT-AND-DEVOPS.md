# 10 — Deployment and DevOps

## 1. Layout Monorepo Target Produksi

```text
rukunin/
  apps/
    web/                 # Next.js + TypeScript + Tailwind + shadcn/ui (Core & Online Siaga)
    api/                 # Python FastAPI + SQLAlchemy 2 + Alembic + WebSocket Gateway
    android/             # Kotlin + Jetpack Compose + Room/SQLCipher (Klien Utama Siaga)
  infra/
    docker/              # Dockerfile API, Worker, LiveKit, Coturn
    nginx/               # Reverse proxy HTTPS + WSS upgrade + rate limit edge
    monitoring/          # Prometheus, Grafana, Alertmanager
  docs/                  # Seluruh spesifikasi arsitektur, DB, API, Threat Model, Backlog
  .github/
    workflows/           # CI Web, API, Android APK/AAB build & automated tests
  README.md
```

---

## 2. Topologi Lingkungan

### Development
- **Web (Next.js):** `localhost:3000`
- **API & WebSocket (FastAPI):** `localhost:8000`
- **PostgreSQL:** `localhost:5432`
- **Redis:** `localhost:6379`
- **LiveKit / SFU Dev Node:** `localhost:7880`
- **Android Emulator + Perangkat Fisik (USB/ADB):** Wajib memakai **perangkat Android fisik** untuk pengujian Wi-Fi Direct & BLE karena emulator tidak mendukung radio P2P nyata.

### Production (Region Indonesia / Singapura — Latensi Rendah)
- **Web App:** `app.<domain>` (Vercel atau container Next.js di balik Nginx)
- **API & WebSocket Gateway:** `api.<domain>` (`/api/v1/*` dan `WSS /api/v1/siaga/ws`)
- **SFU Media Server:** `media.<domain>` (LiveKit / mediasoup dengan port UDP terdedikasi)
- **STUN / TURN Server:** `turn.<domain>` (`coturn` pada UDP/TCP 3478 & TLS 5349 untuk menembus NAT operator seluler)
- **PostgreSQL & Redis:** Jaringan privat internal (tidak pernah terekspos ke internet publik)

---

## 3. Environment Variables (Template Non-Rahasia)

```env
# --- FastAPI Core & Siaga ---
APP_ENV=production
APP_SECRET_KEY=
DATABASE_URL=postgresql+asyncpg://user:pass@postgres:5432/rukunin
REDIS_URL=redis://redis:6379/0
ACCESS_TOKEN_EXPIRE_MINUTES=15
REFRESH_TOKEN_EXPIRE_DAYS=30
REFRESH_TOKEN_SECRET=
CORS_ORIGINS=https://app.rukunin.id

# --- Siaga Security & Device Keys ---
SIAGA_TICKET_SIGNING_PRIVATE_KEY=
SIAGA_TICKET_TTL_HOURS=168

# --- Media SFU & TURN ---
LIVEKIT_URL=wss://media.rukunin.id
LIVEKIT_API_KEY=
LIVEKIT_API_SECRET=
TURN_SERVER_URL=turns:turn.rukunin.id:5349
TURN_SHARED_SECRET=

# --- Push Notification & Storage ---
FCM_SERVICE_ACCOUNT_JSON_PATH=/run/secrets/fcm-sa.json
STORAGE_ENDPOINT=
STORAGE_BUCKET=rukunin-private
STORAGE_ACCESS_KEY=
STORAGE_SECRET_KEY=

# --- Web ---
NEXT_PUBLIC_API_BASE_URL=https://api.rukunin.id/api/v1
NEXT_PUBLIC_WS_URL=wss://api.rukunin.id/api/v1/siaga/ws
```

---

## 4. Konfigurasi Reverse Proxy Nginx untuk WebSocket & API

Penting untuk Rukunin Siaga: Nginx wajib mendukung upgrade `HTTP/1.1` ke WebSocket (`Upgrade`, `Connection`), timeout idle panjang yang aman untuk koneksi WS dengan heartbeat, dan pembatasan ukuran body request:

```nginx
location /api/v1/siaga/ws {
    proxy_pass http://api_upstream;
    proxy_http_version 1.1;
    proxy_set_header Upgrade $http_upgrade;
    proxy_set_header Connection "upgrade";
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_read_timeout 90s;
    proxy_send_timeout 90s;
}
```

---

## 5. CI/CD Pipeline

### 5.1 Web & Backend Pipeline (Setiap Pull Request)
1. Lint & Type Check (`eslint`, `tsc --noEmit`, `ruff`, `mypy`).
2. Unit tests Core + Siaga.
3. Integration tests FastAPI + PostgreSQL + Redis sementara (termasuk **tenant isolation tests** & **idempotency sync tests**).
4. Alembic migration check (`upgrade head` & `downgrade -1`).
5. Vulnerability & dependency scan (`pip-audit`, `npm audit`, Trivy container scan).
6. Build Docker images (`api`, `worker`, `web`).

### 5.2 Android CI Pipeline (Setiap Pull Request & Release)
1. Kotlin lint (`ktlint` / `detekt`).
2. Unit tests (ViewModel, Connection Arbiter, Crypto/Envelope signer, Room DAO tests).
3. Build signed debug/staging APK untuk QA perangkat fisik.
4. Release build AAB (ProGuard/R8 enabled, mapping symbols diarsipkan) hanya dari tag rilis disetujui.

---

## 6. Database Migration & Redis Resilience

- Semua perubahan skema Rukunin Core & `siaga_*` dikelola melalui **Alembic**.
- Migration yang mengubah tabel besar (`siaga_messages`, `siaga_audit_logs`) harus *zero-downtime compatible* (tambah kolom nullable dulu, backfill, baru pasang constraint).
- Jika Redis mengalami restart sementara:
  - Koneksi WebSocket melakukan *jittered exponential reconnect*.
  - Floor lock PTT otomatis kadaluarsa via TTL (`30–60 detik`) agar channel tidak pernah terkunci selamanya.

---

## 7. Observability & Alerting

- **Structured JSON Logs** dengan `request_id`, `tenant_id` (UUID, bukan nama pribadi), `device_id`, `latency_ms`.
- **Metrik Kritis Rukunin Siaga:**
  - Jumlah koneksi WebSocket aktif & error rate reconnect.
  - Latensi *SOS trigger -> FCM dispatch* dan jumlah SOS yang masuk fase eskalasi.
  - Okupansi SFU room & penggunaan bandwidth TURN relay (indikator biaya).
  - Tingkat sukses/gagal `POST /siaga/sync/push` dan penolakan signature invalid pada `/siaga/relay/upload`.
- **Alert Otomatis:**
  - Backup PostgreSQL gagal.
  - Koneksi Redis atau SFU node putus > 30 detik.
  - Lonjakan anomali penolakan signature relay (indikasi serangan spoofing/replay).

---

## 8. Backup & Pemulihan Bencana

- Backup PostgreSQL otomatis harian + WAL archiving (*Point-in-Time Recovery*) dienkripsi dan disimpan di lokasi object storage terpisah.
- Uji restore terjadwal setiap bulan pada instance staging.
- Riwayat kunci penandatangan server (`SIAGA_TICKET_SIGNING_PRIVATE_KEY`) disimpan di KMS/Secret Manager dengan prosedur rotasi berjadwal tanpa memutus validitas tiket aktif secara mendadak (*dual-key grace period*).
