# 04 — Dependency Management & Project Configuration

Dokumen ini menetapkan versi dependensi **stabil dan teruji kompatibilitasnya** untuk ekosistem Android Gradle Plugin `8.7.x` + Kotlin `2.0.x` + Compose Compiler Gradle Plugin. Tidak ada versi alpha/eksperimental tanpa alasan teknis.

---

## 1. Matriks Kompatibilitas Toolchain

| Komponen | Versi Terpilih | Catatan Kompatibilitas |
|---|---|---|
| **Gradle Wrapper** | `8.9` | Minimum wajib AGP `8.7.x` dan JDK 17–21 |
| **Android Gradle Plugin (AGP)** | `8.7.3` | Stabil untuk targetSdk 35 & Android Studio Ladybug |
| **Kotlin** | `2.0.21` | Menggunakan Compose Compiler plugin bawaan `org.jetbrains.kotlin.plugin.compose` |
| **KSP (Kotlin Symbol Processing)** | `2.0.21-1.0.28` | Wajib sepasang presisi dengan versi Kotlin `2.0.21` (untuk Room & Hilt; jauh lebih cepat dari `kapt`) |
| **Compile / Target / Min SDK** | `35` / `35` / `26` | Memenuhi target Google Play API 35 & Android 8.0+ |

---

## 2. `gradle/libs.versions.toml`

```toml
[versions]
agp = "8.7.3"
kotlin = "2.0.21"
ksp = "2.0.21-1.0.28"

coreKtx = "1.15.0"
lifecycle = "2.8.7"
activityCompose = "1.9.3"
composeBom = "2024.12.01"
navigationCompose = "2.8.5"
hilt = "2.52"
hiltNavigationCompose = "1.2.0"
hiltWork = "1.2.0"

coroutines = "1.9.0"
kotlinxSerialization = "1.7.3"

retrofit = "2.11.0"
okhttp = "4.12.0"

room = "2.6.1"
sqlcipher = "4.6.1"
sqlite = "2.4.0"
datastore = "1.1.1"
securityCrypto = "1.1.0-alpha06" # Catatan: gunakan Tink + AndroidKeyStore langsung bila menghindari alpha (lihat Section 2.1)

workManager = "2.10.0"
playServicesLocation = "21.3.0"
firebaseBom = "33.7.0"
coil = "2.7.0"
livekit = "2.12.0"
tink = "1.15.0"

# Testing
junit = "4.13.2"
mockk = "1.13.13"
turbine = "1.2.0"
androidxTestExt = "1.2.1"
espresso = "3.6.1"

[libraries]
# AndroidX & Compose
androidx-core-ktx = { group = "androidx.core", name = "core-ktx", version.ref = "coreKtx" }
androidx-lifecycle-runtime-ktx = { group = "androidx.lifecycle", name = "lifecycle-runtime-ktx", version.ref = "lifecycle" }
androidx-lifecycle-runtime-compose = { group = "androidx.lifecycle", name = "lifecycle-runtime-compose", version.ref = "lifecycle" }
androidx-lifecycle-viewmodel-compose = { group = "androidx.lifecycle", name = "lifecycle-viewmodel-compose", version.ref = "lifecycle" }
androidx-activity-compose = { group = "androidx.activity", name = "activity-compose", version.ref = "activityCompose" }

androidx-compose-bom = { group = "androidx.compose", name = "compose-bom", version.ref = "composeBom" }
androidx-compose-ui = { group = "androidx.compose.ui", name = "ui" }
androidx-compose-ui-graphics = { group = "androidx.compose.ui", name = "ui-graphics" }
androidx-compose-ui-tooling = { group = "androidx.compose.ui", name = "ui-tooling" }
androidx-compose-ui-tooling-preview = { group = "androidx.compose.ui", name = "ui-tooling-preview" }
androidx-compose-material3 = { group = "androidx.compose.material3", name = "material3" }
androidx-compose-material-icons-extended = { group = "androidx.compose.material", name = "material-icons-extended" }
androidx-navigation-compose = { group = "androidx.navigation", name = "navigation-compose", version.ref = "navigationCompose" }

# DI (Hilt)
hilt-android = { group = "com.google.dagger", name = "hilt-android", version.ref = "hilt" }
hilt-compiler = { group = "com.google.dagger", name = "hilt-android-compiler", version.ref = "hilt" }
hilt-navigation-compose = { group = "androidx.hilt", name = "hilt-navigation-compose", version.ref = "hiltNavigationCompose" }
hilt-work = { group = "androidx.hilt", name = "hilt-work", version.ref = "hiltWork" }
hilt-androidx-compiler = { group = "androidx.hilt", name = "hilt-compiler", version.ref = "hiltWork" }

# Async & Serialization
kotlinx-coroutines-android = { group = "org.jetbrains.kotlinx", name = "kotlinx-coroutines-android", version.ref = "coroutines" }
kotlinx-coroutines-core = { group = "org.jetbrains.kotlinx", name = "kotlinx-coroutines-core", version.ref = "coroutines" }
kotlinx-coroutines-test = { group = "org.jetbrains.kotlinx", name = "kotlinx-coroutines-test", version.ref = "coroutines" }
kotlinx-serialization-json = { group = "org.jetbrains.kotlinx", name = "kotlinx-serialization-json", version.ref = "kotlinxSerialization" }

# Network
retrofit-core = { group = "com.squareup.retrofit2", name = "retrofit", version.ref = "retrofit" }
retrofit-kotlinx-serialization = { group = "com.squareup.retrofit2", name = "converter-kotlinx-serialization", version.ref = "retrofit" }
okhttp-core = { group = "com.squareup.okhttp3", name = "okhttp", version.ref = "okhttp" }
okhttp-logging = { group = "com.squareup.okhttp3", name = "logging-interceptor", version.ref = "okhttp" }
okhttp-mockwebserver = { group = "com.squareup.okhttp3", name = "mockwebserver", version.ref = "okhttp" }

# Local Database & Storage
room-runtime = { group = "androidx.room", name = "room-runtime", version.ref = "room" }
room-ktx = { group = "androidx.room", name = "room-ktx", version.ref = "room" }
room-compiler = { group = "androidx.room", name = "room-compiler", version.ref = "room" }
room-testing = { group = "androidx.room", name = "room-testing", version.ref = "room" }
sqlcipher-android = { group = "net.zetetic", name = "sqlcipher-android", version.ref = "sqlcipher" }
androidx-sqlite-ktx = { group = "androidx.sqlite", name = "sqlite-ktx", version.ref = "sqlite" }
androidx-datastore-preferences = { group = "androidx.datastore", name = "datastore-preferences", version.ref = "datastore" }
google-tink-android = { group = "com.google.crypto.tink", name = "tink-android", version.ref = "tink" }

# Background, Location, Push, Media
androidx-work-runtime-ktx = { group = "androidx.work", name = "work-runtime-ktx", version.ref = "workManager" }
androidx-work-testing = { group = "androidx.work", name = "work-testing", version.ref = "workManager" }
play-services-location = { group = "com.google.android.gms", name = "play-services-location", version.ref = "playServicesLocation" }
firebase-bom = { group = "com.google.firebase", name = "firebase-bom", version.ref = "firebaseBom" }
firebase-messaging = { group = "com.google.firebase", name = "firebase-messaging-ktx" }
firebase-auth = { group = "com.google.firebase", name = "firebase-auth-ktx" }
coil-compose = { group = "io.coil-kt", name = "coil-compose", version.ref = "coil" }
livekit-android = { group = "io.livekit", name = "livekit-android", version.ref = "livekit" }

# Testing
junit = { group = "junit", name = "junit", version.ref = "junit" }
mockk = { group = "io.mockk", name = "mockk", version.ref = "mockk" }
turbine = { group = "app.cash.turbine", name = "turbine", version.ref = "turbine" }
androidx-junit = { group = "androidx.test.ext", name = "junit", version.ref = "androidxTestExt" }
androidx-espresso-core = { group = "androidx.test.espresso", name = "espresso-core", version.ref = "espresso" }
androidx-compose-ui-test-junit4 = { group = "androidx.compose.ui", name = "ui-test-junit4" }
androidx-compose-ui-test-manifest = { group = "androidx.compose.ui", name = "ui-test-manifest" }

[plugins]
android-application = { id = "com.android.application", version.ref = "agp" }
android-library = { id = "com.android.library", version.ref = "agp" }
kotlin-android = { id = "org.jetbrains.kotlin.android", version.ref = "kotlin" }
kotlin-jvm = { id = "org.jetbrains.kotlin.jvm", version.ref = "kotlin" }
kotlin-compose = { id = "org.jetbrains.kotlin.plugin.compose", version.ref = "kotlin" }
kotlin-serialization = { id = "org.jetbrains.kotlin.plugin.serialization", version.ref = "kotlin" }
ksp = { id = "com.google.devtools.ksp", version.ref = "ksp" }
hilt = { id = "com.google.dagger.hilt.android", version.ref = "hilt" }
```

### 2.1 Catatan Pilihan Library Keamanan & Audio
- **Mengganti `androidx.security:security-crypto` (`alpha`) dengan Google Tink `1.15.0` (Stabil) + Android Keystore langsung:** `security-crypto` pernah berhenti pada `1.1.0-alpha06` dan mengalami deprecasi sebagian di AndroidX terbaru. Menggunakan `tink-android:1.15.0` stabil (`AndroidKeysetManager`) memberi enkripsi AEAD (`AES256-GCM`) & streaming encryption yang stabil untuk DataStore Preferences dan kunci Ed25519/X25519.
- **`livekit-android` (`2.12.0`):** Disiapkan di modul `:feature-siaga:ptt` / `:data:siaga` di belakang interface `PttAudioTransport`, dan baru diaktifkan penuh saat `PROPOSED API /siaga/ptt/sfu-token` tersedia di backend; untuk MVP langsung memakai `AudioRecord`/`AudioTrack` + WebSocket (`siagaWs.ts`).

---

## 3. Spesifikasi File Gradle Utama

### 3.1 `settings.gradle.kts`

```kotlin
pluginManagement {
    includeBuild("build-logic")
    repositories {
        google {
            content {
                includeGroupByRegex("com\\.android.*")
                includeGroupByRegex("com\\.google.*")
                includeGroupByRegex("androidx.*")
            }
        }
        mavenCentral()
        gradlePluginPortal()
    }
}

dependencyResolutionManagement {
    repositoriesMode.set(RepositoriesMode.FAIL_ON_PROJECT_REPOS)
    repositories {
        google()
        mavenCentral()
    }
}

rootProject.name = "RukuninAndroid"

include(":app")

// Core
include(":core:common")
include(":core:designsystem")
include(":core:database")
include(":core:network")
include(":core:security")
include(":core:location")
include(":core:notification")
include(":core:testing")

// Domain
include(":domain")

// Data
include(":data:authentication")
include(":data:resident")
include(":data:household")
include(":data:billing")
include(":data:payment")
include(":data:finance")
include(":data:announcement")
include(":data:siaga")
include(":data:repository")

// Features (Core Rukunin)
include(":feature:authentication")
include(":feature:onboarding")
include(":feature:dashboard")
include(":feature:residents")
include(":feature:household")
include(":feature:billing")
include(":feature:payment")
include(":feature:finance")
include(":feature:reports")
include(":feature:announcements")
include(":feature:profile")
include(":feature:settings")

// Features (Rukunin Siaga)
include(":feature-siaga:dashboard")
include(":feature-siaga:ptt")
include(":feature-siaga:sos")
include(":feature-siaga:chat")
include(":feature-siaga:location")
include(":feature-siaga:bridge")
include(":feature-siaga:status")
include(":feature-siaga:group")
```

### 3.2 `build.gradle.kts` (Root)

```kotlin
plugins {
    alias(libs.plugins.android.application) apply false
    alias(libs.plugins.android.library) apply false
    alias(libs.plugins.kotlin.android) apply false
    alias(libs.plugins.kotlin.jvm) apply false
    alias(libs.plugins.kotlin.compose) apply false
    alias(libs.plugins.kotlin.serialization) apply false
    alias(libs.plugins.ksp) apply false
    alias(libs.plugins.hilt) apply false
}
```

### 3.3 `app/build.gradle.kts` (Varian Build & Konfigurasi Environment)

```kotlin
plugins {
    alias(libs.plugins.android.application)
    alias(libs.plugins.kotlin.android)
    alias(libs.plugins.kotlin.compose)
    alias(libs.plugins.kotlin.serialization)
    alias(libs.plugins.ksp)
    alias(libs.plugins.hilt)
}

android {
    namespace = "id.rukunin.android"
    compileSdk = 35

    defaultConfig {
        applicationId = "id.rukunin.android"
        minSdk = 26
        targetSdk = 35
        versionCode = 1
        versionName = "0.1.0"
        testInstrumentationRunner = "androidx.test.runner.AndroidJUnitRunner"
    }

    flavorDimensions += "environment"
    productFlavors {
        create("dev") {
            dimension = "environment"
            applicationIdSuffix = ".dev"
            versionNameSuffix = "-dev"
            buildConfigField("String", "API_BASE_URL", "\"http://10.0.2.2:3000/api/v1/\"")
            buildConfigField("String", "WS_BASE_URL", "\"ws://10.0.2.2:3000/api/v1/siaga/ws\"")
            buildConfigField("Boolean", "ALLOW_DEMO_LOGIN", "true")
            buildConfigField("Boolean", "ALLOW_CLEARTEXT_LOCAL", "true")
        }
        create("staging") {
            dimension = "environment"
            applicationIdSuffix = ".staging"
            versionNameSuffix = "-staging"
            buildConfigField("String", "API_BASE_URL", "\"https://staging-api.rukunin.id/api/v1/\"")
            buildConfigField("String", "WS_BASE_URL", "\"wss://staging-api.rukunin.id/api/v1/siaga/ws\"")
            buildConfigField("Boolean", "ALLOW_DEMO_LOGIN", "true")
            buildConfigField("Boolean", "ALLOW_CLEARTEXT_LOCAL", "false")
        }
        create("prod") {
            dimension = "environment"
            buildConfigField("String", "API_BASE_URL", "\"https://api.rukunin.id/api/v1/\"")
            buildConfigField("String", "WS_BASE_URL", "\"wss://api.rukunin.id/api/v1/siaga/ws\"")
            buildConfigField("Boolean", "ALLOW_DEMO_LOGIN", "false")
            buildConfigField("Boolean", "ALLOW_CLEARTEXT_LOCAL", "false")
        }
    }

    buildTypes {
        debug {
            isMinifyEnabled = false
        }
        release {
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(
                getDefaultProguardFile("proguard-android-optimize.txt"),
                "proguard-rules.pro"
            )
        }
    }

    buildFeatures {
        compose = true
        buildConfig = true
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions {
        jvmTarget = "17"
    }
}
```

### 3.4 Pola Build File per Tipe Modul (`build-logic/convention/`)
1. **`rukunin.jvm.domain` (`:domain`):** `kotlin-jvm` + `kotlinx.coroutines.core` + `javax.inject` (tanpa Android SDK).
2. **`rukunin.android.library` (`:core:*` non-UI, `:data:*`):** `android-library` + `kotlin-android` + `ksp` + `hilt` + `kotlinx-serialization`.
3. **`rukunin.android.feature` (`:feature:*`, `:feature-siaga:*`):** mewarisi `rukunin.android.library` + `kotlin-compose` + Compose BOM + `hilt-navigation-compose` + `lifecycle-runtime-compose`.

---

## 4. `app/proguard-rules.pro` (Aturan R8 Minimum)

```proguard
# Kotlinx Serialization
-keepattributes *Annotation*, InnerClasses
-dontnote kotlinx.serialization.AnnotationsKt
-keepclassmembers class kotlinx.serialization.json.** { *** Companion; }
-keepclasseswithmembers class kotlinx.serialization.json.** { kotlinx.serialization.KSerializer serializer(...); }
-keep,includedescriptorclasses class id.rukunin.android.core.network.dto.**$$serializer { *; }
-keepclassmembers class id.rukunin.android.core.network.dto.** { *** Companion; }

# SQLCipher & Room
-keep class net.zetetic.** { *; }
-keep class net.sqlcipher.** { *; }

# Keep Retrofit / OkHttp response DTOs
-keepclassmembers class * {
    @kotlinx.serialization.SerialName <fields>;
}

# Strip debug logs in Release
-assumenosideeffects class android.util.Log {
    public static int v(...);
    public static int d(...);
    public static int i(...);
}
```

> **Catatan Konfigurasi Jaringan Lokal Dev:** `usesCleartextTraffic` **dilarang** di `prod` dan `staging`. Khusus flavor `dev` menggunakan `network_security_config.xml` di `src/dev/res/xml/` yang mengizinkan HTTP/WS hanya untuk `10.0.2.2`, `127.0.0.1`, dan IP LAN `192.168.x.x` saat menguji server lokal Express.
