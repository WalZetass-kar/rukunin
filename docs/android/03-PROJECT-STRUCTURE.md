# 03 — Project Structure (`RUKUNIN-ANDROID/`)

Struktur multi-modul berikut dirancang untuk menjaga batas tanggung jawab yang tegas (*modular boundaries*), mempercepat *incremental Gradle build*, serta memungkinkan tim mengembangkan fitur Core RT dan modul Rukunin Siaga secara paralel tanpa konflik dependensi.

---

## 1. Pohon Direktori Proyek

```text
RUKUNIN-ANDROID/
├── build-logic/
│   └── convention/                      # Custom Gradle Convention Plugins (Kotlin/Compose/Hilt/AndroidLibrary)
├── gradle/
│   ├── libs.versions.toml               # Single Source of Truth versi seluruh dependensi
│   └── wrapper/
├── settings.gradle.kts                  # Registrasi seluruh sub-modul (:app, :core:*, :data:*, :domain, :feature:*, :feature-siaga:*)
├── build.gradle.kts                     # Root plugin declarations (apply false)
├── config/
│   └── detekt/detekt.yml                # Aturan kualitas kode statis
│
├── app/                                 # Composition Root, MainActivity, NavHost, SiagaForegroundService, AppInitializer
│   └── src/main/
│       ├── AndroidManifest.xml
│       ├── java/id/rukunin/android/
│       │   ├── RukuninApp.kt            # @HiltAndroidApp + WorkManager Configuration + NotificationChannels
│       │   ├── MainActivity.kt          # Single-Activity edge-to-edge host + Deep Link intent handler
│       │   ├── navigation/              # Top-level Navigation Compose graph & role-based bottom bar
│       │   ├── di/                      # Repository binding modules & AppConfig providers
│       │   └── service/                 # SiagaForegroundService & FirebaseMessagingService
│       └── res/
│
├── core/
│   ├── common/                          # Pure Kotlin/Coroutine helpers, AppResult, Dispatchers, IDR/Date formatters
│   ├── designsystem/                    # RukuninTheme, Color, Type (Plus Jakarta Sans), Components, Anti-slop UI tokens
│   ├── database/                        # Room Database, SQLCipher SupportFactory, 13 Entities, DAOs, Migrations
│   ├── network/                         # Retrofit, OkHttp, Auth/Tenant Interceptors, DTOs, SiagaWebSocketClient
│   ├── security/                        # Android Keystore Manager, EncryptedDataStore, Ed25519/X25519/XChaCha20 crypto
│   ├── location/                        # FusedLocationProviderClient wrapper, freshness tracker, battery-aware intervals
│   ├── notification/                    # NotificationChannel builder, Emergency SOS full-screen intent helper, FCM router
│   └── testing/                         # Shared test rules, TestDispatchers, FakeData factories (testImplementation only)
│
├── domain/                              # Pure Kotlin: Domain models, Repository interfaces, UseCases (Core + Siaga)
│
├── data/
│   ├── authentication/                  # AuthRepositoryImpl, SessionStore, Tenant switcher, Firebase bridge
│   ├── resident/                        # ResidentRepositoryImpl (list, detail, profile update)
│   ├── household/                       # HouseholdRepositoryImpl (households + occupancy)
│   ├── billing/                         # FeeTypeRepositoryImpl, InvoiceRepositoryImpl
│   ├── payment/                         # PaymentRepositoryImpl (QRIS/transfer proof, verify/reject/reverse, allocations)
│   ├── finance/                         # CashAccount, Expense, LedgerEntry, ReportsRepositoryImpl
│   ├── announcement/                    # AnnouncementRepositoryImpl + Read cache
│   ├── siaga/                           # SiagaGroup, PTT, SOS, Chat, Location, Status, Device, Bridge/Relay & SyncRepos
│   └── repository/                      # Coordinator orchestrator: NetworkMonitor, ConnectionArbiter, OutboxSyncManager
│
├── feature/
│   ├── authentication/                  # Splash, Login, Register, Invite Join, Forgot Password [PROPOSED UI]
│   ├── onboarding/                      # Tenant selector, Create demo/RT onboarding, Contextual permission explainer
│   ├── dashboard/                       # Role-adaptive Home (Resident vs RT Chair/Treasurer/Staff) + Siaga Quick Banner
│   ├── residents/                       # Resident list, search/filter, detail, add/edit
│   ├── household/                       # Household list, member linking, house billing summary
│   ├── billing/                         # Invoice list, detail, periodic invoice generator (pengurus)
│   ├── payment/                         # QRIS viewer, proof uploader (gallery/camera -> <=750KB), cash/verify queue
│   ├── finance/                         # Cash accounts, manual income, expenses approval, immutable ledger list
│   ├── reports/                         # Monthly summary, arrears, CSV download & PDF preview/export
│   ├── announcements/                   # Notice board list, detail, create notice (pengurus)
│   ├── profile/                         # Account info, linked resident data, tenant switch, logout
│   └── settings/                        # RT profile, QRIS settings, fee config, invitations, staff roles, audit logs
│
└── feature-siaga/
    ├── dashboard/                       # Pusat kendali Siaga: status konektivitas, safety status card, SOS banner
    ├── ptt/                             # Walkie-Talkie Hold-to-Talk screen, channel selector, speaker indicator, volume/mute
    ├── sos/                             # Emergency SOS trigger, kategori darurat, ACK/Respond/Escalate/Resolve & history
    ├── chat/                            # Chat grup, status pengiriman (queued/sent/delivered/read), offline banner
    ├── location/                        # Live map / daftar koordinat warga, freshness badge, tombol Stop Share eksplisit
    ├── bridge/                          # Konfigurasi node Bridge/Relay, daftar peer Wi-Fi Direct/BLE, health queue monitor
    ├── status/                          # Matriks status keselamatan seluruh warga & update status pribadi
    └── group/                           # Manajemen grup Siaga, kanal PTT, hak anggota, daftar perangkat terpercaya
```

---

## 2. Tanggung Jawab Detail per Kategori Modul

### 2.1 `:core:*` (9 Modul)
- **`:core:common`**: Tidak memiliki dependensi Android UI. Mendefinisikan `AppResult<T>`, `AppError`, `DispatcherProvider`, formatter mata uang Rupiah (`toIdrDisplay()` dari string desimal `"50000.00"` — **bebas `Double` float arithmetic**), serta formatter ISO-8601 UTC.
- **`:core:designsystem`**: Mengekspor `RukuninTheme`, token warna (`ForestGreen`, `SecondaryGreen`, `SurfaceOffWhite`, `EmergencyRed`), komponen standar (`RukuninCard`, `RukuninStatusBadge`, `RukuninSkeleton`, `SiagaHoldButton`, `SosTriggerButton`).
- **`:core:database`**: Hanya mengelola Room `@Database(version = 1)` dengan SQLCipher `SupportOpenHelperFactory`, 13 `@Entity`, `@Dao`, dan `TypeConverter`. Tidak memanggil network.
- **`:core:network`**: Berisi Retrofit service interface (`CoreApiService`, `SiagaApiService`), `AuthHeaderInterceptor` (`Authorization: Bearer ...`, `X-Tenant-Id: ...`, `Idempotency-Key`), `TokenAuthenticator` (siap untuk `PROPOSED /auth/refresh`), serta `SiagaWebSocketManager` berbasis OkHttp WebSocket.
- **`:core:security`**: Mengenkripsi token sesi, kunci privat Ed25519/X25519 perangkat di Android Keystore (`KeyGenParameterSpec`), mengenkripsi `OfflineMembershipTicket`, menandatangani amplop offline, dan menyediakan `SafeLogger` yang memblokir output PII/token ke Logcat di build release.
- **`:core:location`**: Membungkus `FusedLocationProviderClient` menjadi reactive `Flow<GeoSnapshot>` dengan klasifikasi kesegaran (`REALTIME`, `LAST_KNOWN`, `UNAVAILABLE`) sesuai umur timestamp koordinat.
- **`:core:notification`**: Mengelola `NotificationChannel` (`siaga_sos_critical` dengan bypass DND/alarm prioritas tinggi, `siaga_chat`, `rukunin_billing`) serta `PendingIntent` deep link.
- **`:core:testing`**: Library bantu pengujian (`MainDispatcherRule`, in-memory Room builder, fake clock). Hanya ditambahkan dengan konfigurasi `testImplementation` / `androidTestImplementation`.

### 2.2 `:domain` (1 Modul Tunggal atau Sub-Paket Terstruktur)
Memiliki sub-paket jelas agar mudah dinavigasi:
- `id.rukunin.android.domain.model.*` (`User`, `Tenant`, `MembershipRole`, `Household`, `Resident`, `Invoice`, `Payment`, `CashAccount`, `LedgerEntry`, `SiagaGroup`, `SosAlert`, `SiagaMessage`, `MemberLocation`, `BridgePeer`, `ConnectivityMode`).
- `id.rukunin.android.domain.repository.*` (`AuthRepository`, `ResidentRepository`, `BillingRepository`, `PaymentRepository`, `FinanceRepository`, `AnnouncementRepository`, `SiagaRepository`, `PttRepository`, `BridgeRepository`).
- `id.rukunin.android.domain.usecase.*` (Logika validasi bisnis murni, misalnya memastikan total alokasi pembayaran tidak melebihi nominal, memastikan pengguna tidak memicu PTT saat `isMutedByAdmin`, dan penentuan mode hybrid `ConnectionArbiter`).

### 2.3 `:data:*` (9 Modul)
- Setiap modul `:data:<domain>` membungkus DTO JSON (`:core:network`), Mapper `DTO <-> Entity <-> Domain`, serta kebijakan sinkronisasi masing-masing:
  - `:data:payment` & `:data:finance` wajib **Online-Authoritative** (menolak klaim transaksi lunas lokal; hanya membaca cache untuk tampilan read-only offline).
  - `:data:siaga` mendukung **Hybrid Read/Write**: membaca cache Room, menulis pesan/SOS ke `PendingSyncOperation` saat offline, serta meneruskan paket ke jalur Wi-Fi Direct / BLE / Bridge bila tersedia.
  - `:data:repository` menampung `OutboxSyncCoordinator` yang dipicu oleh `ConnectivityManager.NetworkCallback` dan `SyncWorker` (WorkManager) untuk menguras antrean offline ke `POST /api/v1/siaga/sync/push` secara idempoten.

### 2.4 `:feature:*` & `:feature-siaga:*` (20 Modul Fitur)
Setiap modul fitur mengikuti struktur paket seragam:
```text
feature/<nama>/src/main/java/id/rukunin/android/feature/<nama>/
├── <Nama>Route.kt          # Entry point @Composable + Navigation destination definition
├── <Nama>Screen.kt         # Pure stateless UI Compose (Previewable tanpa Hilt/ViewModel)
├── <Nama>ViewModel.kt      # @HiltViewModel + StateFlow<UiState> + Effect channel
├── <Nama>Contract.kt       # data class UiState, sealed interface UiAction / UiEffect
└── components/             # Sub-komponen lokal khusus fitur ini
```

---

## 3. Nama Paket & Konvensi Penamaan

- **Root Namespace:** `id.rukunin.android`
- **Modul Namespace:** `id.rukunin.android.<layer>.<name>` (contoh: `id.rukunin.android.core.network`, `id.rukunin.android.feature.siaga.ptt`).
- **Konsistensi Penamaan Class:**
  - DTO API: `*Dto` (misal `InvoiceDto`, `SosAlertDto`, `WsEnvelopeDto`).
  - Room Entity: `Cached*` + `PendingSyncOperation` + `DeviceSession` (konsisten dengan daftar pada `08-LOCAL-DATABASE-DESIGN.md`).
  - Domain Model: tanpa prefiks (`Invoice`, `SosAlert`, `Payment`).
  - Use Case: kata kerja + objek + `UseCase` (misal `SubmitResidentPaymentUseCase`).
