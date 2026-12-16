# Rukunin — Dokumentasi Proyek & Rukunin Siaga

**Tagline:** Lingkungan Tertata, Warga Sejahtera.  
**Produk:** Platform SaaS Multi-Tenant untuk Administrasi, Keuangan RT/RW, dan Modul Komunikasi Keamanan Darurat **Rukunin Siaga** berbasis *Hybrid Connectivity* (Offline Wi-Fi Direct/BLE + Online Internet).

---

## Ringkasan Platform

Rukunin memiliki dua pilar fungsi terintegrasi dalam satu ruang tenant RT/RW yang terisolasi:

1. **Rukunin Core (Administrasi & Keuangan RT/RW):**
   - Pendataan rumah tangga dan warga, undangan berbasis token, tagihan iuran per rumah tangga, verifikasi pembayaran, buku kas/ledger *immutable*, pengeluaran dengan approval, laporan transparan, dan audit log.
2. **Rukunin Siaga (Komunikasi, Keamanan & Koordinasi Darurat Hybrid):**
   - Walkie-talkie *Push-to-Talk* (PTT) offline (Wi-Fi Direct) dan online (WebRTC SFU + Opus), sinyal SOS darurat dengan eskalasi dan ACK, chat grup/antarwarga berizin dengan *store-and-forward*, berbagi lokasi selektif, status keselamatan warga, serta dukungan perluasan jangkauan (*Bridge/Relay*) secara realistis sesuai batasan Android.

---

## Daftar Dokumentasi

### Dokumentasi Inti (Revisi Terintegrasi Rukunin + Rukunin Siaga)

| Dokumen | Ringkasan Isi |
|---|---|
| [`01-PRD.md`](./01-PRD.md) | Product Requirements Document: visi produk, masalah, tujuan, persona/role, ruang lingkup Rukunin Core & Rukunin Siaga, kebutuhan fungsional/nonfungsional, dan aturan bisnis. |
| [`02-SYSTEM-ARCHITECTURE.md`](./02-SYSTEM-ARCHITECTURE.md) | Arsitektur sistem hybrid: Modular Monolith FastAPI, Next.js Web/PWA, Android Native (Kotlin), WebSocket + Redis, SFU WebRTC, konektivitas Offline/Online/Hybrid, serta multi-tenancy. |
| [`03-DATABASE-DESIGN.md`](./03-DATABASE-DESIGN.md) | Skema PostgreSQL lengkap: 18 tabel inti Rukunin + 18 tabel Rukunin Siaga (`siaga_*`), pemisahan tabel lokal Android Room/SQLCipher, ERD Mermaid, indeks, constraint, dan tenant isolation/RLS. |
| [`04-API-SPECIFICATION.md`](./04-API-SPECIFICATION.md) | Spesifikasi REST API (`/api/v1` & `/api/v1/siaga`), WebSocket events (`WSS /api/v1/siaga/ws`), contoh payload JSON realistis, rate limit, dan validasi. |
| [`05-USER-FLOWS.md`](./05-USER-FLOWS.md) | Alur pengguna lengkap: onboarding RT, undangan warga, tagihan/pembayaran/pengeluaran, serta alur PTT, SOS, Chat offline-online, Location Sharing, Status Warga, dan Bridge. |
| [`06-UI-UX-GUIDELINES.md`](./06-UI-UX-GUIDELINES.md) | Panduan desain *Modern Civic Technology*: palet warna resmi Rukunin + status Siaga, tipografi, navigasi Web/Android, dan rancangan 10 halaman utama Rukunin Siaga. |
| [`07-SECURITY-AND-PRIVACY.md`](./07-SECURITY-AND-PRIVACY.md) | Kebijakan keamanan & privasi: JWT + device binding, RBAC, TLS, E2EE pada PTT/chat/relay, enkripsi lokal SQLCipher/Keystore, perlindungan lokasi, retensi audio, dan audit trail. |
| [`08-PWA-AND-OFFLINE.md`](./08-PWA-AND-OFFLINE.md) | Strategi PWA (Web App Manifest, Service Worker, batas kemampuan browser terhadap hardware P2P) vs strategi Offline Native Android (*store-and-forward* & antrean lokal). |
| [`09-ROADMAP-AND-ACCEPTANCE.md`](./09-ROADMAP-AND-ACCEPTANCE.md) | Roadmap bertahap Rukunin Core & Phase 1–6 Rukunin Siaga, dependensi, risiko, Definition of Done, dan Acceptance Criteria terukur. |
| [`10-DEPLOYMENT-AND-DEVOPS.md`](./10-DEPLOYMENT-AND-DEVOPS.md) | Topologi repo, environment dev/staging/prod, Docker + Nginx + FastAPI + Redis + PostgreSQL + LiveKit/coturn, CI/CD Android & Web, backup/restore, dan observability. |

### Dokumentasi Khusus Modul Rukunin Siaga

| Dokumen | Ringkasan Isi |
|---|---|
| [`11-RUKUNIN-SIAGA-SPECIFICATION.md`](./11-RUKUNIN-SIAGA-SPECIFICATION.md) | Spesifikasi produk & teknis menyeluruh modul Rukunin Siaga: matrik fitur wajib (PTT, SOS, Chat, Location, Bridge, Status Warga), integrasi dengan Rukunin Core, dan *Open Technical Decisions*. |
| [`12-ANDROID-TECHNICAL-DESIGN.md`](./12-ANDROID-TECHNICAL-DESIGN.md) | Arsitektur aplikasi Android (Kotlin, Jetpack Compose, Foreground Service, AudioRecord/AudioTrack + Opus, WebRTC, Room + SQLCipher, WorkManager, FCM, permission Android 8–15). |
| [`13-OFFLINE-NETWORK-AND-BRIDGE.md`](./13-OFFLINE-NETWORK-AND-BRIDGE.md) | Desain jaringan lokal tanpa internet: evaluasi mendalam Wi-Fi Direct, Wi-Fi Aware, BLE, Nearby Connections API, handshake autentikasi peer, transportasi UDP/TCP lokal, *store-and-forward*, dan mekanisme realistis Bridge/Relay. |
| [`14-REALTIME-COMMUNICATION.md`](./14-REALTIME-COMMUNICATION.md) | Desain komunikasi real-time online & hybrid: evaluasi WebRTC P2P vs SFU (LiveKit/mediasoup) + STUN/TURN, protokol WebSocket signaling, *floor control* PTT, konvergensi *hybrid path switching*, dan biaya infrastruktur. |
| [`15-TESTING-STRATEGY.md`](./15-TESTING-STRATEGY.md) | Strategi pengujian menyeluruh: Unit, Integration, API, Android multi-device fisik, offline/mesh/bridge field test, battery profiling, security/penetration test, load test, dan matriks 10 skenario uji nyata. |
| [`16-THREAT-MODEL.md`](./16-THREAT-MODEL.md) | Pemodelan ancaman STRIDE khusus Rukunin Siaga (offline Wi-Fi Direct, BLE spoofing, relay tampering, replay attack, location tracking abuse, tenant isolation breach) beserta mitigasi dan kontrol residual. |
| [`17-IMPLEMENTATION-BACKLOG.md`](./17-IMPLEMENTATION-BACKLOG.md) | Backlog implementasi terstruktur per Phase (Epic, Task ID, Deskripsi, Dependensi, Prioritas, Status Bukti: *Designed / Needs Prototype / Proven*, dan Acceptance Gate). |

---

## Ringkasan Keputusan Arsitektur (Baseline Terkini)

| Aspek | Rukunin Core (Web & Admin) | Rukunin Siaga (Komunikasi & Darurat) |
|---|---|---|
| **Klien Utama** | Next.js + TypeScript + Tailwind CSS + shadcn/ui (Web/PWA) | **Android Native (Kotlin + Jetpack Compose)**; Web/PWA untuk dashboard & koordinasi online |
| **Backend** | Python FastAPI (Modular Monolith) + Pydantic + SQLAlchemy 2 + Alembic | Modul `siaga` dalam FastAPI + WebSocket Gateway (`/api/v1/siaga/ws`) |
| **Database Server** | PostgreSQL (shared schema + `tenant_id` + RLS) | PostgreSQL tabel `siaga_*` terisolasi `tenant_id` (terpisah dari tabel ledger keuangan) |
| **Database Lokal** | Cache selektif Service Worker (non-finansial) | **Room + SQLCipher** (tabel `local_*`, terpisah dari `siaga_sync_queue` server) |
| **Real-time & Presence** | REST HTTPS + Push Notification terjadwal | WebSocket Signaling + **Redis** (Pub/Sub, PTT floor lock, presence) + **FCM** |
| **Audio PTT** | N/A (monitoring status & riwayat sesi di Web) | **Offline:** Opus/UDP lokal di atas Wi-Fi Direct. **Online:** WebRTC SFU (LiveKit/mediasoup) + STUN/TURN |
| **Offline & Bridge** | Read-only shell & non-sensitive cache | Discovery **BLE**, transport **Wi-Fi Direct**, Bridge **Opportunistic Store-and-Forward & Online Gateway** (bukan klaim mesh Wi-Fi Direct multi-hop otomatis) |

---

## Catatan Kematangan Fitur (Status Kejujuran Rekayasa)

Dalam seluruh dokumentasi ini, setiap kapabilitas diklasifikasikan secara tegas:
1. **[PROVEN / BASELINE]** — Pola teknis standar industri yang perilaku dan batasannya terdokumentasi jelas (REST/JWT/PostgreSQL/Room/WebRTC SFU).
2. **[DESIGNED]** — Spesifikasi arsitektural, kontrak API, skema database, dan protokol keamanan yang siap diimplementasikan.
3. **[NEEDS PROTOTYPE & DEVICE TEST]** — Mekanisme yang bergantung pada perilaku chipset/OEM Android di lapangan (terutama *Wi-Fi Direct role switching*, koeksistensi Wi-Fi Direct + internet seluler, dan *multi-hop store-and-forward bridge*). Fitur tersebut **tidak** boleh diklaim siap produksi sebelum lolos uji perangkat nyata sesuai `15-TESTING-STRATEGY.md`.
