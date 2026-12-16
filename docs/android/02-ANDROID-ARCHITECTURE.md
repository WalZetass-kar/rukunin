# 02 — Android Architecture

## 1. Pola Arsitektur Inti

Rukunin Android menerapkan **Clean Architecture + MVVM + Unidirectional Data Flow (UDF)** yang terbagi menjadi tiga lapisan logis dan diimplementasikan lewat multi-modul Gradle:

1. **Presentation Layer (`:feature:*`, `:feature-siaga:*`, `:app`):**
   - **Jetpack Compose Screens:** Pure stateless composable yang menerima `UiState` immutable dan mengirimkan `UiAction`/`Event` ke `ViewModel`, serta mengoleksi `UiEffect` sekali-pakai (*one-off snackbar, navigasi, getar/alarm darurat*).
   - **ViewModel (`@HiltViewModel`):** Mengorkestrasi `UseCase`, memetakan `Domain Result` ke `UiState` via `StateFlow`, dan menangani `viewModelScope` dengan aman terhadap perubahan konfigurasi (*process death* didukung melalui `SavedStateHandle` pada parameter kunci seperti `invoiceId` / `groupId`).
   - **Larangan Tegas:** `Activity` dan `@Composable` **dilarang** melakukan pemanggilan Retrofit, query Room, enkripsi Keystore, atau manipulasi socket secara langsung.

2. **Domain Layer (`:domain`):**
   - Pure Kotlin module (tanpa ketergantungan Android Framework `android.*` agar 100% dapat diuji dengan JVM Unit Test super cepat).
   - Berisi **Domain Models**, **Repository Interfaces**, dan **Single-Responsibility Use Cases** (misalnya `ObservePortalSummaryUseCase`, `SubmitPaymentProofUseCase`, `TriggerSosAlertUseCase`, `AcquirePttFloorUseCase`, `EvaluateConnectionModeUseCase`).

3. **Data & Infrastructure Layer (`:data:*`, `:core:*`):**
   - Mengimplementasikan seluruh interface di `:domain` menggunakan pola **Offline-First Repository** untuk domain cacheable/offline-queueable dan **Server-Authoritative Repository** untuk mutasi keuangan sensitif.
   - Mengelola sumber data **Remote** (Retrofit, OkHttp, `SiagaWebSocketClient`, `SfuAudioTransport`), **Local Persistence** (Room + SQLCipher), dan **Local Radio** (`WifiDirectTransport`, `BleDiscoveryEngine`, `BridgeStoreForwardEngine`).

---

## 2. Diagram Ketergantungan Antar-Lapisan & Modul

```mermaid
flowchart TB
    APP[":app (MainActivity, Navigation Host, DI Root, App Startup)"]

    subgraph PRES["Presentation Layer (Compose + ViewModel)"]
        F_CORE[":feature:* (auth, dashboard, residents, billing, payment, finance, reports, announcements, profile, settings)"]
        F_SIAGA[":feature-siaga:* (dashboard, ptt, sos, chat, location, bridge, status, group)"]
    end

    DOM[":domain (Pure Kotlin Models, Repo Contracts, UseCases)"]

    subgraph DATA["Data Implementation Layer"]
        D_CORE[":data:* (authentication, resident, household, billing, payment, finance, announcement, repository)"]
        D_SIAGA[":data:siaga"]
    end

    subgraph CORE["Core Infrastructure Layer"]
        C_DS[":core:designsystem"]
        C_CMN[":core:common"]
        C_NET[":core:network"]
        C_DB[":core:database"]
        C_SEC[":core:security"]
        C_LOC[":core:location"]
        C_NOTIF[":core:notification"]
    end

    APP --> F_CORE
    APP --> F_SIAGA
    APP --> D_CORE
    APP --> D_SIAGA
    APP --> C_DS
    APP --> C_NOTIF

    F_CORE --> DOM
    F_CORE --> C_DS
    F_CORE --> C_CMN

    F_SIAGA --> DOM
    F_SIAGA --> C_DS
    F_SIAGA --> C_CMN
    F_SIAGA --> C_LOC

    D_CORE --> DOM
    D_CORE --> C_NET
    D_CORE --> C_DB
    D_CORE --> C_SEC
    D_CORE --> C_CMN

    D_SIAGA --> DOM
    D_SIAGA --> C_NET
    D_SIAGA --> C_DB
    D_SIAGA --> C_SEC
    D_SIAGA --> C_LOC
    D_SIAGA --> C_NOTIF
    D_SIAGA --> C_CMN

    C_NET --> C_SEC
    C_DB --> C_SEC
    DOM --> C_CMN
```

### Aturan Ketergantungan Tegas (*Dependency Governance*)
1. **Zero Circular Dependencies:** Modul `feature:*` dan `feature-siaga:*` **tidak pernah** bergantung satu sama lain secara langsung; navigasi lintas-fitur melalui router/deep-link di `:app`.
2. **Isolasi Domain:** `:domain` hanya bergantung pada Kotlin Stdlib, Coroutines, `javax.inject`, dan `:core:common`. Tidak ada import Room, Retrofit, Compose, atau `Context`.
3. **Encapsulation Data:** Modul `:feature:*` **tidak boleh** mengimpor `:data:*`, `:core:database`, atau `:core:network`. Hilt di `:app` mengikat (*bind*) implementasi `:data:*` ke interface `:domain`.
4. **Pemisahan Siaga:** Modul `feature-siaga:*` dan `data:siaga` tetap terisolasi dari tabel/fitur akuntansi Core agar dapat dikembangkan, diuji di perangkat keras, dan dirilis bertahap tanpa mengganggu kestabilan fitur penagihan RT.

---

## 3. Aliran Data Unidirectional (UDF)

```mermaid
flowchart LR
    UI["Compose Screen (Stateless)"] -- "UiAction (Click, Hold PTT, Submit)" --> VM["Hilt ViewModel"]
    VM -- "Invoke" --> UC["Domain UseCase"]
    UC -- "Flow / Suspend" --> REPO["Repository (:domain contract)"]
    REPO -- "Cache + Sync" --> DB["Room + SQLCipher"]
    REPO -- "HTTPS / WSS / Wi-Fi Direct" --> IO["Network & Radio"]
    DB -- "Reactive Flow" --> REPO
    REPO -- "Result / DomainState" --> VM
    VM -- "StateFlow<UiState>" --> UI
    VM -. "Channel<UiEffect>" .-> UI
```

### Kontrak Error Handling Terpadu
Seluruh komunikasi `Repository -> UseCase -> ViewModel` mengembalikan tipe `AppResult<T>` (atau `Flow<Resource<T>>`) dengan taksonomi error yang konsisten:
- `AppError.NetworkUnavailable`: Perangkat offline / timeout; memicu fallback baca cache atau masuk antrean outbox bila diizinkan.
- `AppError.ServerDomain(code, message, httpStatus)`: Dipetakan langsung dari format JSON backend `{ "error": { "code": "...", "message": "..." } }` (misalnya `INVALID_CREDENTIALS`, `CHANNEL_BUSY`, `PROOF_REQUIRED`, `RESIDENCE_NOT_LINKED`).
- `AppError.UnauthorizedSession`: HTTP 401 -> membersihkan token sesi secara aman dan memicu navigasi ke layar Login.
- `AppError.ForbiddenRole`: HTTP 403 -> menampilkan penjelasan hak akses tanpa crash.
- `AppError.Validation(fieldErrors)`: Validasi klien sebelum request dikirim.
- `AppError.RadioHardware(reason)`: Wi-Fi Direct / BLE / Mikrofon / GPS dimatikan atau izin ditolak pengguna.

---

## 4. Kontrak Navigasi & Role-Based Routing

- Menggunakan **Type-Safe Navigation Compose** (berbasis `@Serializable` route objects dengan `kotlinx.serialization` pada Navigation `2.8+`).
- **Role-Based Graph Partitioning:** Setelah autentikasi & resolusi tenant (`GET /api/v1/auth/me` + `X-Tenant-Id`):
  - Jika user belum tergabung ke tenant mana pun -> diarahkan ke **Onboarding / Join via Invite Code / Create Demo Workspace**.
  - Jika `role == "resident"` -> Bottom Navigation **Portal Warga** (`Beranda`, `Tagihan & Bayar`, `Siaga`, `Pengumuman`, `Profil`).
  - Jika `role in [rt_chair, treasurer, staff]` -> Bottom Navigation **Pengurus RT** (`Dashboard`, `Warga & Kas`, `Tagihan & Bayar`, `Siaga`, `Lainnya`).
- **Deep Link Terdaftar (`rukunin://` & HTTPS App Links):**
  - `rukunin://invoice/{invoiceId}` -> Detail tagihan & unggah bukti.
  - `rukunin://siaga/sos/{sosId}` -> Layar detail insiden SOS & aksi respon cepat (dipicu oleh notifikasi FCM darurat).
  - `rukunin://siaga/ptt/{groupId}/{channelId}` -> Masuk langsung ke kanal Walkie-Talkie.
  - `rukunin://invite/{code}` -> Pra-isi kode undangan bergabung ke RT.
