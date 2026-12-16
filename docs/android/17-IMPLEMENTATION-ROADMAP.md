# 17 — Implementation Roadmap & Open Technical Decisions

Roadmap pengembangan **Rukunin Android Native** disusun dalam **7 Fase inkremental** dengan prinsip **MVP-first**: Core Administrasi RT/RW dan komunikasi online diuji stabil terlebih dahulu sebelum mengaktifkan lapisan radio offline dan Bridge DTN yang kompleks secara perangkat keras.

---

## Ringkasan Ketergantungan Fase

```mermaid
flowchart LR
    P1["Phase 1\nFoundation"] --> P2["Phase 2\nMain Rukunin"]
    P2 --> P3["Phase 3\nOffline-First"]
    P1 --> P4["Phase 4\nSiaga Online"]
    P3 --> P4
    P4 --> P5["Phase 5\nSiaga Offline"]
    P5 --> P6["Phase 6\nBridge / Relay"]
    P3 --> P7["Phase 7\nProduction"]
    P4 --> P7
    P6 --> P7
```

---

## Phase 1 — Foundation
- **Objective:** Membangun fondasi multi-modul, Design System, DI, jaringan terotentikasi ke backend Express, dan keamanan penyimpanan dasar.
- **Tasks:** Setup `RUKUNIN-ANDROID/`, Gradle Version Catalog (`libs.versions.toml`), `:build-logic`, `:core:designsystem` (`#173C35`, `#2E765D`, `#F5F7F4`, Plus Jakarta Sans), `:core:security` (Android Keystore + Tink AES-256-GCM), `:core:network` (Retrofit + OkHttp + Header `Authorization`/`X-Tenant-Id`), navigasi type-safe, dan alur **Login / Register / Invite Join / Tenant Switch** pada `:feature:authentication` & `:feature:onboarding`.
- **Dependencies:** Backend Express + PostgreSQL aktif (`/api/v1/auth/*`, `/api/v1/tenants*`, `/api/v1/invitations/*`).
- **Deliverables:** Proyek Gradle buildable (`dev`/`staging`/`prod`), Design System preview catalog, dan autentikasi terhubung ke server lokal.
- **Acceptance Criteria:** Login akun lokal (`demo@rukunin.local`, `warga-demo@rukunin.local`) sukses, token tersimpan terenkripsi (nol `SharedPreferences` plaintext), `X-Tenant-Id` aktif di setiap request, seluruh unit test auth lolos.
- **Risks:** Ketidaksesuaian format JSON jika DTO tidak memakai casing `camelCase`; dimitigasi dengan kontrak uji `MockWebServer` terhadap respons Express nyata.

## Phase 2 — Main Rukunin (Core RT/RW)
- **Objective:** Menyediakan seluruh fitur administrasi & keuangan RT berbasis online untuk `resident`, `staff`, `treasurer`, dan `rt_chair`.
- **Tasks:** Implementasi `:feature:dashboard` (adaptif role), `:feature:residents` & `:feature:household`, `:feature:billing` & `:feature:payment` (viewer QRIS RT, kompresi foto bukti <= 750 KB, `Idempotency-Key`, alur verifikasi/tolak/reversal bendahara), `:feature:finance` & `:feature:reports` (saldo kas, pengeluaran, buku kas immutable, ekspor CSV + generator PDF lokal), `:feature:announcements`, `:feature:profile`, dan `:feature:settings`.
- **Dependencies:** Phase 1 selesai.
- **Deliverables:** Aplikasi inti administrasi & keuangan RT paritas fungsional dengan aplikasi web Rukunin.
- **Acceptance Criteria:** Warga dapat melihat tagihan rumah sendiri & mengirim bukti bayar QRIS (`status = pending`); bendahara dapat memverifikasi dan saldo kas bertambah akurat; warga tetap terisolasi datanya dari rumah tangga lain; UI Compose test core lolos.
- **Risks:** `OutOfMemoryError` saat mengompresi foto kamera resolusi tinggi di HP 2 GB RAM; dimitigasi dengan subsampling `BitmapFactory.inSampleSize` bertahap di `:core:common`.

## Phase 3 — Offline-First Core & Sync Infrastructure
- **Objective:** Menambahkan cache lokal terenkripsi dan infrastruktur antrean sinkronisasi yang jujur membedakan fitur read-only offline vs mutasi online-only.
- **Tasks:** Implementasi `:core:database` (Room + SQLCipher untuk 13 entity + export JSON schema migrasi), `ConnectionArbiter` di `:data:repository`, `OutboxSyncCoordinator` + WorkManager `SyncWorker`, cache read-only tagihan/pengumuman/warga dengan cap waktu sinkronisasi terakhir, serta banner pengunci mutasi keuangan saat offline.
- **Dependencies:** Phase 2 selesai.
- **Deliverables:** Aplikasi tetap terbuka dan menampilkan informasi terakhir saat tanpa internet tanpa crash atau klaim transaksi palsu.
- **Acceptance Criteria:** Uji putus internet: user dapat membuka tagihan & pengumuman tersimpan, tidak dapat memalsukan status "Lunas" offline, `MigrationTestHelper` dan WorkManager test lolos.
- **Risks:** Error migrasi SQLCipher atau kehabisan ruang disk akibat menyimpan gambar Base64 di Room; dimitigasi dengan menyimpan `proofDataUrl` sebagai file cache Coil terenkripsi terpisah dengan batas 20 MB.

## Phase 4 — Rukunin Siaga Online
- **Objective:** Mengaktifkan modul koordinasi keamanan online berbasis `WSS /api/v1/siaga/ws`, REST `/api/v1/siaga/*`, GPS, dan FCM.
- **Tasks:** Implementasi registrasi perangkat kriptografis (`Ed25519`/`X25519`), `:feature-siaga:dashboard`, `:feature-siaga:chat` (dengan `PendingSyncOperation` queue & dedup `clientMessageId`), `:feature-siaga:ptt` dengan `WsRelayAudioTransport` (langsung jalan di `siagaWs.ts`) di balik abstraksi `AudioTransportLayer`, `:feature-siaga:sos` (trigger, ACK, respond, escalate, resolve, `PROPOSED` FCM high-priority wakeup), `:feature-siaga:location` (FusedLocation + tombol Stop eksplisit), `:feature-siaga:status`, dan `SiagaForegroundService` (`microphone`/`location`).
- **Dependencies:** Phase 1 + Phase 3 (untuk outbox) + endpoint Siaga Express aktif.
- **Deliverables:** Komunikasi PTT, Chat, SOS, Lokasi, dan Status Keselamatan real-time antar Android dan Web Rukunin.
- **Acceptance Criteria:** Android dan Web saling bertukar pesan & SOS secara idempoten; PTT floor control mencegah double-talk dan mendukung `emergency` override; notifikasi FGS patuh Android 14/15 tanpa `SecurityException`.
- **Risks:** Latensi audio via WebSocket `ptt.audio_chunk` pada jaringan 3G padat; dimitigasi melalui ukuran chunk ringkas dan kesiapan upgrade ke `LiveKitSfuAudioTransport` (`PROPOSED API`).

## Phase 5 — Rukunin Siaga Offline (Single-Hop Radio Lokal)
- **Objective:** Memungkinkan warga berkomunikasi darurat dalam satu cluster fisik ketika internet mati total.
- **Tasks:** Implementasi `BleDiscoveryEngine` (iklan terenkripsi/hashed `tenantHintHash` + **Micro-SOS Beacon**), `WifiDirectClusterManager` (GO Pos Ronda `.49.1` & Client), pertukaran & validasi `OfflineMembershipTicket` (bersama `PROPOSED API /devices/challenge` & `/verify`), enkripsi TCP/UDP lokal (`Noise_XX`/TLS + AEAD `ChaCha20-Poly1305`), serta `WifiDirectUdpAudioTransport` dengan `AudioRecord`/`AudioTrack` + **Opus**.
- **Dependencies:** Phase 4 selesai; minimal 2 HP fisik berbeda OEM tersedia di lab.
- **Deliverables:** PTT offline 1-hop, Chat lokal, dan SOS lokal antar HP tanpa akses seluler/Wi-Fi router.
- **Acceptance Criteria:** Skenario **RD-01** & **RD-04** (pada Dokumen 15) lulus di perangkat fisik; tidak ada duplikasi saat HP kembali ke mode online dan `sync/push` dijalankan.
- **Risks:** Dialog izin Wi-Fi Direct berulang di beberapa OEM atau gangguan koneksi router rumah; dimitigasi dengan dokumentasi UX GO persisten dan evaluasi pembanding Google Nearby Connections.

## Phase 6 — Bridge / Relay (DTN & Online Gateway)
- **Objective:** Memperluas jangkauan pesan/SOS darurat melewati batas 1-hop secara asinkron tanpa mengklaim *live multi-hop audio*.
- **Tasks:** Implementasi `BridgeRelayEngine` (`hopCount`, `maxHops`, `ttlExpiresAt`, `seenEnvelopeIds`, `maxQueueMb`, pemantauan kebijakan baterai), mode **Online Gateway Bridge** + mode **Offline Store-and-Forward Mule**, integrasi dengan `POST /siaga/sync/push` + `PROPOSED POST /siaga/relay/upload`, serta **prototipe uji wajib 3 HP fisik (`RD-02` & `RD-03`)**.
- **Dependencies:** Phase 5 lolos + `PROPOSED API` tiket offline & relay upload siap di backend (atau diuji terhadap cabang staging Express).
- **Deliverables:** Protokol Bridge DTN terverifikasi di lapangan untuk SOS, ACK, Status, dan Chat darurat.
- **Acceptance Criteria:** Uji 3 perangkat lintas zona terisolasi lulus (`A -> B -> C`), zero routing loop, baterai di bawah ambang otomatis menjeda node Bridge sesuai kebijakan pengguna.
- **Risks:** Aggressive OS Doze/OEM killer mematikan BLE/Socket Bridge saat layar mati; dimitigasi lewat `SiagaForegroundService(connectedDevice)` aktif selama shift ronda dan pesan batas OS yang transparan.

## Phase 7 — Production Hardening & Release
- **Objective:** Audit keamanan menyeluruh, efisiensi baterai/performa, kepatuhan izin Google Play, serta peluncuran bertahap (`5% -> 100%`).
- **Tasks:** Pengaktifan penuh `CertificatePinner`, audit `SafeLogger` nol PII, verifikasi Google Play *Foreground Service* & *Location Declaration Forms*, profiling memory/APK size (R8/AAB split), integrasi Crashlytics PII-scrubbed, CI/CD release pipeline, dan uji regresi penuh Core + Siaga.
- **Dependencies:** Seluruh fase target rilis selesai dan lulus Real-Device Matrix.
- **Deliverables:** Rilis `.aab` produksi di Google Play Console + `.apk` terverifikasi + runbook operasional.
- **Acceptance Criteria:** Crash-free session > 99.3% di Internal/Closed Testing warga nyata selama min 14 hari; zero kebocoran token/PII di audit security; peninjauan Play Store lolos tanpa penolakan izin `ACCESS_BACKGROUND_LOCATION` / `FGS`.
- **Risks:** Penolakan review Google Play akibat deklarasi izin lokasi latar atau FGS mikrofon; dimitigasi dengan permintaan izin just-in-time dan video demo alur ronda untuk reviewer Play Console.

---

<a id="open-technical-decisions"></a>
## OPEN TECHNICAL DECISIONS (OTD)

Bagian ini mendokumentasikan keputusan teknis terbuka hasil audit codebase vs kebutuhan jangka panjang untuk diputuskan sebelum eksekusi kode Fase 1–6:

| ID | Topik Keputusan | Alternatif | Kelebihan | Kekurangan & Risiko | Rekomendasi Final |
|---|---|---|---|---|---|
| **OTD-01** | **Target Backend (`Express Live` vs `FastAPI Plan`)** | A. Integrasi penuh ke Express/Drizzle aktif + `PROPOSED API`<br>B. Menunggu/migrasi ke FastAPI | A. Langsung jalan & zero breaking change<br>B. Sesuai dokumen konsep lama | A. Perlu adaptasi `camelCase` REST vs `snake_case` WS<br>B. Menunda Android berbulan-bulan | **Pilih A.** Targetkan backend Express yang hidup saat ini dan catat penambahan API secara eksplisit. |
| **OTD-02** | **Audio Online PTT (`WS Chunk Relay` vs `LiveKit WebRTC SFU`)** | A. Abstraksi `AudioTransportLayer`: MVP WS Relay -> Migrasi SFU<br>B. Wajib LiveKit sejak Fase 1 | A. Langsung terhubung ke `siagaWs.ts` tanpa server media tambahan<br>B. Skala SFU UDP unggul | A. WS TCP rentan jitter di 3G/4G padat<br>B. Butuh deploy `LiveKit + coturn + PROPOSED token endpoint` sebelum tes pertama | **Pilih A.** Mulai MVP online dengan `WsRelayAudioTransport` dan siapkan interface bersih ke `LiveKitSfuAudioTransport`. |
| **OTD-03** | **Transport Lokal Offline (`WifiP2pManager + BLE` vs `Google Nearby Connections`)** | A. `BLE + WifiP2pManager` murni<br>B. `Google Nearby Connections API`<br>C. Abstraksi `LocalTransport` + benchmark Fase 5 | A. Kontrol UDP Opus & E2EE penuh, jalan di non-GMS<br>B. Pairing lebih mulus di banyak OEM GMS<br>C. Data empiris nyata sebelum lock | A. Dialog pairing OEM di beberapa HP<br>B. Butuh GMS & abstraksi socket membatasi kontrol jitter UDP<br>C. Sedikit biaya komparasi di Fase 5 | **Pilih C (Baseline A).** Gunakan `BLE Discovery + Single-Hop Wi-Fi Direct` sebagai default di belakang `LocalTransport`, lalu uji banding 3 HP dengan Nearby Connections pada Fase 5. |
| **OTD-04** | **JSON Serialization (`kotlinx.serialization` vs `Moshi`)** | A. `kotlinx.serialization`<br>B. `Moshi` | A. Compile-time Kotlin, ramah sealed class WS & multi-casing `@SerialName`<br>B. Matang di proyek Java/Kotlin lama | A. Wajib konfigurasi plugin Gradle Kotlin selaras<br>B. Overhead reflection/codegen tambahan | **Pilih A (`kotlinx.serialization 1.7.3`).** |
| **OTD-05** | **Manajemen Token Lokal (`local.*` 7 hari tanpa refresh endpoint)** | A. EncryptedDataStore + Android Keystore + `PROPOSED /auth/refresh` & `/logout`<br>B. Hanya simpan password terenkripsi untuk silent re-login | A. Praktik terbaik OAuth/JWT tanpa menyimpan kredensial mentah<br>B. Tidak perlu ubah backend | A. Selama endpoint refresh belum ditambah backend, setelah 7 hari user login ulang<br>B. Menyimpan password warga berisiko lebih tinggi | **Pilih A.** Jangan pernah menyimpan password plaintext/terenkripsi untuk re-login diam-diam; tambah `POST /auth/refresh` & `/logout` di backend sebelum rilis umum. |
| **OTD-06** | **Enkripsi Room DB (`SQLCipher` vs `Room Plaintext`)** | A. `Room + SQLCipher` (Keystore-wrapped key)<br>B. Room standar | A. Seluruh PII warga, SOS, tagihan & `OfflineMembershipTicket` terenkripsi at-rest<br>B. APK lebih kecil & setup sederhana | A. Menambah ukuran APK (~3–5 MB per ABI, teratasi di AAB)<br>B. Data lokal mudah dibaca bila HP di-root/diambil | **Pilih A (`SQLCipher 4.6.1`).** Wajib untuk aplikasi berisi PII lingkungan & kredensial offline. |
| **OTD-07** | **E2EE Chat Online Web <-> Android (`tls_server` vs `e2ee_xchacha20`)** | A. Interoperabel ganda (`tls_server` saat ini + `e2ee_xchacha20` pada Wi-Fi Direct/Bridge + siap Group Sender Key online)<br>B. Paksa E2EE online langsung | A. Web PWA dan Android langsung bisa saling berkirim chat<br>B. Zero server visibility sejak hari 1 | A. Pesan online saat ini masih terbaca server via TLS hingga web mengadopsi Group Sender Key<br>B. Android tidak akan bisa membaca chat dari web PWA yang ada saat ini | **Pilih A.** Jaga kompatibilitas penuh dengan web PWA sambil menegakkan E2EE ketat di radio lokal terbuka (`Wi-Fi Direct / Bridge`). |
