# Rukunin Android Native — Indeks Dokumentasi Teknis (`docs/android/`)

Dokumentasi ini adalah spesifikasi teknis dan cetak biru arsitektur resmi untuk pengembangan aplikasi **Rukunin Android Native** (Kotlin + Jetpack Compose + MVVM + Clean Architecture + Rukunin Siaga Hybrid). Seluruh dokumen disusun berdasarkan audit kode sumber backend dan database Rukunin yang sedang berjalan (`server.ts`, `src/server/*`, `src/middleware/auth.ts`, `src/db/schema.ts`), sehingga konsisten dengan platform web dan menjaga agar tidak ada backend/database terpisah.

> **Status Dokumentasi:** Blueprint Siap Implementasi (Pre-Coding Foundation Gate).
> **Paket Arsip:** `docs/rukunin-android-documentation.zip`

---

## Peta Dokumen (17 Spesifikasi + Indeks)

| No | Dokumen | Fokus Utama | Audiens Prioritas |
|---|---|---|---|
| **00** | [README.md](./README.md) | Indeks dokumentasi, audit realitas backend, peta baca, ringkasan OTD | Semua Engineer & PM |
| **01** | [01-ANDROID-TECHNICAL-SPECIFICATION.md](./01-ANDROID-TECHNICAL-SPECIFICATION.md) | Scope produk, target SDK, matriks role RBAC, kendala perangkat & jaringan RT | Architect, PM, Tech Lead |
| **02** | [02-ANDROID-ARCHITECTURE.md](./02-ANDROID-ARCHITECTURE.md) | Clean Architecture, MVVM + UDF, boundary modul, diagram dependensi Mermaid | Kotlin Architect, Android Lead |
| **03** | [03-PROJECT-STRUCTURE.md](./03-PROJECT-STRUCTURE.md) | Struktur multi-modul `RUKUNIN-ANDROID/` (`app`, `core:*`, `data:*`, `domain`, `feature:*`, `feature-siaga:*`) | Seluruh Android Engineer |
| **04** | [04-DEPENDENCY-MANAGEMENT.md](./04-DEPENDENCY-MANAGEMENT.md) | `libs.versions.toml`, Gradle Kotlin DSL, `build.gradle.kts`, varian build, ProGuard/R8 | Android Lead, DevOps |
| **05** | [05-DESIGN-SYSTEM.md](./05-DESIGN-SYSTEM.md) | Token Material 3 (`#173C35`, `#2E765D`, `#F5F7F4`), Plus Jakarta Sans, anti-slop, komponen darurat | UI/UX & Compose Engineer |
| **06** | [06-SCREEN-SPECIFICATION.md](./06-SCREEN-SPECIFICATION.md) | Spesifikasi seluruh halaman per role, state UI, navigasi Compose, deep link | Compose & Product Engineer |
| **07** | [07-API-INTEGRATION-CONTRACT.md](./07-API-INTEGRATION-CONTRACT.md) | Kontrak REST Express (`camelCase`) + WebSocket `ws` (`snake_case`) & label eksplisit `PROPOSED API` | Mobile & Backend Engineer |
| **08** | [08-LOCAL-DATABASE-DESIGN.md](./08-LOCAL-DATABASE-DESIGN.md) | Skema Room + SQLCipher (13 entity), relasi, migrasi, kebijakan offline vs online-only | Android Data Engineer |
| **09** | [09-OFFLINE-FIRST-ARCHITECTURE.md](./09-OFFLINE-FIRST-ARCHITECTURE.md) | `ConnectionArbiter`, antrean lokal vs server, deduplikasi, diagram Mermaid Online/Offline/Hybrid | Mobile System Architect |
| **10** | [10-RUKUNIN-SIAGA-ANDROID.md](./10-RUKUNIN-SIAGA-ANDROID.md) | Modul `feature-siaga/*`, siklus SOS (+ Mermaid), chat offline queue, Fused Location, status warga | Siaga Mobile Engineer |
| **11** | [11-PTT-ENGINE-DESIGN.md](./11-PTT-ENGINE-DESIGN.md) | `AudioEngine`, `AudioTransportLayer` (WS/LiveKit vs Wi-Fi Direct UDP Opus), Floor Control (+ Mermaid) | Audio/WebRTC Engineer |
| **12** | [12-WIFI-DIRECT-AND-BRIDGE.md](./12-WIFI-DIRECT-AND-BRIDGE.md) | Evaluasi Wi-Fi Direct/BLE/Aware/Nearby, protokol 4-layer, DTN Bridge Relay (+ Mermaid), uji 3 HP | Network & Firmware Engineer |
| **13** | [13-SECURITY-AND-PERMISSIONS.md](./13-SECURITY-AND-PERMISSIONS.md) | Android Keystore, SQLCipher, E2EE XChaCha20/Ed25519, Zero-PII logging, permission Android 8–15 | Security & Android Engineer |
| **14** | [14-BACKGROUND-SERVICE-DESIGN.md](./14-BACKGROUND-SERVICE-DESIGN.md) | `SiagaForegroundService`, WorkManager, FCM high-priority wake-up, batas background Android 14+ | System Android Engineer |
| **15** | [15-TESTING-STRATEGY.md](./15-TESTING-STRATEGY.md) | Unit test (JUnit/MockK/Turbine), Integration (Room/MockWebServer), Compose UI, Real-Device Matrix | QA & Android Engineer |
| **16** | [16-RELEASE-AND-CICD.md](./16-RELEASE-AND-CICD.md) | Environment `dev`/`staging`/`prod`, `BuildConfig`, signing AAB/APK, CI/CD GitHub Actions, monitoring | Release & DevOps Engineer |
| **17** | [17-IMPLEMENTATION-ROADMAP.md](./17-IMPLEMENTATION-ROADMAP.md) | Roadmap Fase 1–7 (Objective, Tasks, Dependencies, AC, Risks) + **Open Technical Decisions (OTD)** | Tech Lead, PM, Stakeholder |

---

## Ringkasan Penyelarasan dengan Codebase Eksisting

1. **Backend Berjalan Saat Ini:** Node.js + TypeScript + **Express** (`server.ts`, `src/server/routes.ts`, `src/server/siagaRoutes.ts`) dengan **Drizzle ORM + PostgreSQL 16** (`src/db/schema.ts`: 16 tabel Core + 18 tabel `siaga_*`) dan **`ws`** (`src/server/siagaWs.ts`). Dokumen lama (`docs/02`–`04`, `docs/14`) menyebut FastAPI/Redis/LiveKit sebagai visi masa depan; spesifikasi Android ini mengikat integrasi pada endpoint **Express aktif** dan menandai celah endpoint/fitur yang belum dibangun backend dengan **`PROPOSED API`**.
2. **Konvensi Payload JSON:**
   - **REST API (`/api/v1/*`, `/api/v1/siaga/*`):** memakai **`camelCase`** mengikuti keluaran objek Drizzle.
   - **WebSocket (`WSS /api/v1/siaga/ws`):** memakai **`snake_case`** pada envelope (`event`, `event_id`, `tenant_id`, `sent_at`, `data`).
3. **Autentikasi & Multi-Tenant:** `Authorization: Bearer <token>` (mendukung token lokal HMAC-SHA256 `local.*` berlaku 7 hari maupun Firebase ID Token) serta header opsional `X-Tenant-Id` untuk memilih lingkungan RT aktif dari daftar `memberships`.
4. **Role & RBAC:** Tenant role aktif di backend saat ini adalah `rt_chair`, `treasurer`, `staff`, `resident` (+ group role Siaga: `group_admin`, `coordinator`, `member`, `listener_only`). `super_admin` belum diimplementasikan di backend dan dicatat sebagai **`PROPOSED`**.

---

## Daftar Open Technical Decisions (Ringkas)

Detail lengkap alternatif, kelebihan, kekurangan, risiko, dan rekomendasi terdokumentasi di [17-IMPLEMENTATION-ROADMAP.md](./17-IMPLEMENTATION-ROADMAP.md#open-technical-decisions):
- **OTD-01:** Kontrak API menargetkan backend Express eksisting terlebih dahulu (`PROPOSED API` untuk fitur tambahan/FastAPI target).
- **OTD-02:** `PttAudioTransport` memisahkan implementasi MVP kompatibel `siagaWs.ts` (`ptt.audio_chunk`) dan target produksi `LiveKit WebRTC SFU` (`PROPOSED API`).
- **OTD-03:** Transport lokal offline menggunakan `BLE Discovery + Single-Hop Wi-Fi Direct Cluster` sebagai fondasi utama, dengan benchmark `Google Nearby Connections` wajib pada uji prototipe 3 HP.
- **OTD-04:** Serializer JSON utama menggunakan **`kotlinx.serialization`**.
- **OTD-05:** Manajemen sesi menggabungkan `EncryptedDataStore + Android Keystore` + usulan `PROPOSED API /auth/refresh` untuk akun lokal.
- **OTD-06:** Enkripsi database lokal menggunakan **Room + SQLCipher**.
- **OTD-07:** Pemisahan **WorkManager** (sync background) dan **Foreground Service** (hanya aktif saat PTT/patroli/SOS berjalan).
