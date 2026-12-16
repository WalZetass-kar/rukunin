# 16 — Release Strategy, Environment Configuration & CI/CD

Dokumen ini mengatur isolasi konfigurasi environment, kebijakan keamanan secret, skema penomoran versi, distribusi `APK`/`AAB`, serta pipeline CI/CD untuk **Rukunin Android Native**.

---

## 1. Pemisahan Environment & Keamanan Konfigurasi

| Flavor | `applicationId` | `API_BASE_URL` & `WS_BASE_URL` | Kebijakan Transport & Demo |
|---|---|---|---|
| **`dev`** | `id.rukunin.android.dev` | `http://10.0.2.2:3000/api/v1/` (atau IP LAN Express lokal via `local.properties` tidak ter-commit) | Cleartext **hanya diizinkan** ke subnet lokal via `network_security_config.xml`; `ALLOW_DEMO_LOGIN = true`. |
| **`staging`** | `id.rukunin.android.staging` | `https://staging-api.rukunin.id/api/v1/` & `wss://staging-api.rukunin.id/api/v1/siaga/ws` | Wajib TLS + Certificate Pinning staging; `ALLOW_DEMO_LOGIN = true`. |
| **`prod`** | `id.rukunin.android` | `https://api.rukunin.id/api/v1/` & `wss://api.rukunin.id/api/v1/siaga/ws` | Wajib HTTPS/WSS + Certificate Pinning + R8 minify + **zero cleartext**; `ALLOW_DEMO_LOGIN = false`. |

### Aturan Penjagaan Secret
- **Dilarang keras** menaruh API secret, signing keystore password, private key server, atau DB credential di source code Kotlin/Gradle yang masuk ke Git maupun APK.
- `google-services.json` per flavor (`src/dev/`, `src/staging/`, `src/prod/`) di-inject dari CI Secrets saat build rilis.
- Kunci tanda tangan APK/AAB (`upload-keystore.jks`) hanya disimpan di encrypted secrets GitHub Actions / Vault; pengembang lokal hanya menandatangani build debug dengan `debug.keystore` standar.

---

## 2. Strategi Versioning, APK & Android App Bundle (AAB)

1. **Semantic Versioning (`versionName`):** `MAJOR.MINOR.PATCH` (contoh: `1.0.0`, `1.1.0-rc.1`).
   - `MAJOR`: perubahan besar modul/protokol kompatibilitas lokal.
   - `MINOR`: rilis fase fitur baru (misal Siaga Online -> Siaga Offline -> Bridge).
   - `PATCH`: perbaikan bug/keamanan tanpa perubahan skema besar.
2. **Monotonic `versionCode`:** Dihitung otomatis di CI berbasis offset + nomor run/tag (`10000 + github.run_number`) agar tidak pernah bentrok saat upload ke Google Play Console.
3. **Format Distribusi:**
   - **Android App Bundle (`.aab`)** -> Format **wajib** untuk rilis **Google Play Store** (`prod` release, memanfaatkan Play App Signing & optimasi ukuran unduhan per ABI termasuk native library SQLCipher/Opus).
   - **Signed APK (`.apk` Split / Universal)** -> Dihasilkan pada build `staging`/`dev` untuk **uji lapangan internal pengurus RT & 3-device hardware lab** (didistribusikan via Firebase App Distribution / GitHub Releases terotentikasi).

---

## 3. Pipeline CI/CD (GitHub Actions)

### 3.1 PR Verification Workflow (`android-pr-check.yml`)
Berjalan otomatis di setiap Pull Request yang menyentuh folder `android/`:
1. **Static Analysis & Style:** `./gradlew ktlintCheck detekt` (gagal jika ada pelanggaran aturan arsitektur, force-unwrap berbahaya, atau `Log.d` langsung).
2. **Compilation & Lint:** `./gradlew lintStagingDebug`.
3. **Unit Tests:** `./gradlew testDevDebugUnitTest` (menjalankan seluruh test `:domain`, `:data:*`, `:feature*`, `:core:database` migration tests).
4. **Build Check:** `./gradlew assembleDevDebug` untuk memastikan zero build error & R8 rule sanity check.

### 3.2 Release & Field Distribution Workflow (`android-release.yml`)
Dipicu oleh tag `android-v*.*.*`:
1. Menjalankan penuh PR checks + `./gradlew testProdReleaseUnitTest`.
2. Decode `upload-keystore.jks` & `google-services.json` produksi dari GitHub Secrets (`KEYSTORE_BASE64`, `KEYSTORE_PASS`, `KEY_ALIAS`, `KEY_PASS`).
3. Menjalankan `./gradlew bundleProdRelease` (menghasilkan `.aab`) dan `./gradlew assembleStagingRelease` (menghasilkan `.apk` QA).
4. Menyimpan `mapping.txt` R8 sebagai build artifact agar stacktrace crash ter-deobfuscate tanpa mengekspos source code.
5. Mengunggah `app-staging-release.apk` ke grup penguji internal & mengunggah `app-prod-release.aab` ke track *Internal Testing* Google Play Console.

---

## 4. Crash Reporting, Telemetry & Observability (Tanpa PII)

| Instrumen | Tujuan Operasional | Sanitasi Wajib Sebelum Pengiriman |
|---|---|---|
| **Crash Reporting (Firebase Crashlytics / Sentry Android)** | Mendeteksi `ANR`, `OutOfMemoryError` saat kompresi bukti bayar, `SecurityException` FGS di OEM tertentu, dan crash native JNI SQLCipher/Opus. | Strip `email`, `phone`, `fullName`, `addressDetail`, `latitude/longitude`, `token`, dan payload SQL sebelum dikirim (*beforeSend scrubber*). Hanya simpan `tenantIdHash`, `deviceModel`, `osVersion`, `appVersion`. |
| **Operational Health Metrics (Non-PII)** | Mengukur rasio sukses sinkronisasi `OutboxSyncCoordinator`, latensi handshake PTT (`ptt.request -> ptt.granted`), serta rasio kegagalan koneksi Wi-Fi Direct per merek HP OEM. | Agregat statistik durasi & kode error kategorikal saja; nol konten percakapan maupun identitas warga. |
| **Release Rollout Gate** | Staged rollout Play Store (`5% -> 20% -> 50% -> 100%`). | Rollout dihentikan otomatis bila crash-free users < `99.3%` atau tingkat error auth/payment meningkat > `1%`. |
