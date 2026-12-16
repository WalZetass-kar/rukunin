# 12 — Android Technical Design

## 1. Peran Aplikasi Android dalam Rukunin

Aplikasi **Android Native (Kotlin)** adalah **klien utama Rukunin Siaga** karena fitur komunikasi offline (`Wi-Fi Direct`, `BLE Advertising/Scanning`, `Foreground Service`, `low-latency AudioRecord/AudioTrack`, serta `Keystore + SQLCipher`) tidak dapat dieksekusi oleh aplikasi Web/PWA di browser. Pada saat yang sama, aplikasi Android tetap menyediakan akses cepat ke fitur warga Rukunin Core (tagihan, riwayat bayar, pengumuman).

---

## 2. Stack & Struktur Arsitektur Aplikasi Android

- **Bahasa & UI:** Kotlin 2.x + **Jetpack Compose** (Material 3 + Rukunin Civic Design Tokens) + Navigation Compose.
- **Pola Arsitektur:** Clean Architecture / MVVM dengan Unidirectional Data Flow (`StateFlow` / `SharedFlow`), DI menggunakan **Hilt (Dagger)**.
- **Networking:** `Ktor Client` atau `Retrofit + OkHttp` (HTTPS REST + WebSocket client dengan heartbeat & reconnect backoff).
- **Local Storage:** **Room** + **SQLCipher** (enkripsi AES-256) + **Android Keystore** (hardware-backed Ed25519/X25519 keys) + **DataStore / EncryptedSharedPreferences**.
- **Media & Audio:** `AudioRecord`, `AudioTrack`, `libopus` (JNI binding untuk encoding/decoding Opus 16 kHz mono 20 ms), **LiveKit Android SDK** (WebRTC SFU).
- **Background Work & Push:** **Android Foreground Service** + **WorkManager** + **Firebase Cloud Messaging (FCM)**.

```text
app/
  src/main/java/id/rukunin/app/
    core/
      network/        # OkHttp, WebSocketClient, ConnectionArbiter (Online/Offline/Hybrid)
      security/       # KeystoreManager, E2EECrypto (XChaCha20/Ed25519), OfflineTicketVerifier
      database/       # SQLCipher RoomDatabase, DAOs (local_outbox_queue, local_relay_buffer, ...)
      service/        # SiagaForegroundService (WakeLock ringan, BLE + Wi-Fi Direct + Audio)
      sync/           # WorkManager SyncWorker (push/pull + conflict reconciliation)
    feature/
      auth/           # Login Rukunin, Device Binding
      core_portal/    # Ringkasan Tagihan & Pengumuman Warga
      siaga_home/     # Dashboard Siaga & Status Keselamatan Warga
      ptt/            # Walkie-Talkie UI, FloorControlManager, AudioEngine (Opus + SFU)
      sos/            # SOS Trigger (2s Hold), Alarm/Notifikasi, Timeline Penanganan
      chat/           # Chat Grup/DM & Map Pin Viewer
      map/            # Peta Anggota & Location Sharing Manager
      bridge/         # Bridge Policy UI, RelayRouter, BatteryMonitor
      settings/       # Pengaturan Perangkat, Izin Android, & Tata Kelola Pengurus
```

---

## 3. Evaluasi & Desain Komponen Kritis Android

### 3.1 Manajemen Perizinan Android (Android 8 s.d. Android 15 / API 26–35)

| Izin Android | Versi Target | Tujuan & Waktu Meminta | Fallback jika Ditolak |
|---|---|---|---|
| `RECORD_AUDIO` | Semua | Mengambil suara saat tombol PTT ditahan | Mode hanya mendengar (`listener_only`); PTT TX dinonaktifkan dengan penjelasan jelas |
| `ACCESS_FINE_LOCATION` | Semua (wajib API <= 32 untuk Wi-Fi/BLE scan; API >= 29 untuk GPS) | Koordinat SOS, berbagi lokasi, & Wi-Fi Direct/BLE pada Android < 13 | SOS tetap dikirim tanpa koordinat (`location_freshness = 'unavailable'`) |
| `NEARBY_WIFI_DEVICES` (`neverForLocation` jika hanya P2P) | Android 13+ (API 33+) | Discovery & koneksi Wi-Fi Direct | Mode offline Wi-Fi Direct nonaktif; jatuh kembali ke mode Online / BLE beacon |
| `BLUETOOTH_SCAN`, `BLUETOOTH_ADVERTISE`, `BLUETOOTH_CONNECT` | Android 12+ (API 31+) | BLE discovery peer hemat daya & micro-SOS beacon | Mengandalkan scan Wi-Fi Direct manual atau koneksi internet |
| `POST_NOTIFICATIONS` | Android 13+ (API 33+) | Alert SOS, pesan masuk, notifikasi Foreground Service | Aplikasi tetap bekerja saat terbuka; banner peringatan ditampilkan di dashboard |
| `FOREGROUND_SERVICE` + `FOREGROUND_SERVICE_CONNECTED_DEVICE` + `FOREGROUND_SERVICE_MICROPHONE` + `FOREGROUND_SERVICE_LOCATION` | Android 14+ (API 34+) | Menjaga socket Wi-Fi Direct, transmisi PTT, dan live share saat layar mati | Tidak dapat menjaga link P2P latar belakang saat app di-minimize |
| `REQUEST_IGNORE_BATTERY_OPTIMIZATIONS` (Opsional via dialog sistem) | Android 6+ | Mencegah Doze Mode memutus koneksi pos ronda/bridge | Ditandai pada `siaga_devices.battery_optimization_exempt = false`; pengguna diberi panduan pengaturan OEM |

> **Kepatuhan Kebijakan Google Play:** Aplikasi wajib memisahkan permintaan izin secara bertahap (*just-in-time permission rationale*). Izin `FOREGROUND_SERVICE_MICROPHONE` hanya dideklarasikan dan dijalankan saat pengguna aktif menggunakan PTT atau menyetujui mode siaga pos ronda; `ACCESS_BACKGROUND_LOCATION` dihindari pada MVP jika berbagi lokasi cukup berjalan melalui Foreground Service aktif berindikator notifikasi permanen!

---

### 3.2 Desain Foreground Service (`SiagaForegroundService`)
- **Kapan Berjalan:**
  1. Saat pengguna mengaktifkan mode **"Siaga Aktif / Ronda"** atau **"Bridge Aktif"**, atau
  2. Selama pengguna berada di halaman Walkie-Talkie / memiliki sesi `Location Share` aktif / mengirim SOS.
- **Persistent Notification:** Menampilkan status jujur saat ini: *"Rukunin Siaga Aktif — Terhubung ke 3 perangkat lokal (Wi-Fi Direct)"* atau *"Mode Online — Siap menerima SOS"* beserta tombol aksi cepat `Jeda Siaga`.
- **Manajemen Daya & WakeLock:**
  - Tidak memegang `PARTIAL_WAKE_LOCK` terus-menerus saat idle.
  - Hanya mengambil `PARTIAL_WAKE_LOCK` berbatas waktu (maks. 45 detik) saat transmisi audio PTT atau saat memproses relay envelope masuk.
  - Menggunakan *BLE low-power scan window* (`SCAN_MODE_LOW_POWER` saat idle, meningkat sementara ke `SCAN_MODE_BALANCED` selama 15 detik saat ada SOS aktif).

---

### 3.3 Audio Engine (AudioRecord, Opus, AudioTrack & SFU)

```mermaid
flowchart LR
    MIC["Mic Hardware"] --> AR["AudioRecord\n(16kHz, Mono, PCM 16-bit)\n+ Hardware AEC / NS"]
    AR --> ENC["Opus Encoder (libopus)\nFrame 20ms (~40-60 bytes)"]
    ENC -->|"Mode Online"| SFU_TX["LiveKit / WebRTC Track\n(DTLS-SRTP)"]
    ENC -->|"Mode Offline"| WFD_TX["AEAD Encrypt + UDP Packet\n(Wi-Fi Direct Socket :49152)"]

    SFU_RX["WebRTC Audio Track"] --> JB["Adaptive Jitter Buffer\n(40-100ms)"]
    WFD_RX["UDP Receiver + AEAD Decrypt"] --> JB
    JB --> DEC["Opus Decoder"]
    DEC --> AT["AudioTrack\n(USAGE_VOICE_COMMUNICATION)"]
```

- **Kenapa 16 kHz Mono Opus (16–24 kbps)?** Suara manusia (walkie-talkie) sangat jernih pada *wideband* 16 kHz dengan konsumsi bandwidth sangat kecil (~2–3 KB/detik). Ini krusial agar Wi-Fi Direct tidak jenuh oleh multi-peer dan kuota seluler warga tetap sangat hemat.
- **AudioFocus & Bluetooth Headset:** Mengelola `AudioManager.AUDIOFOCUS_GAIN_TRANSIENT_MAY_DUCK` saat PTT diterima agar tidak bentrok dengan aplikasi lain, serta mendukung tombol PTT / headset Bluetooth SCO bila tersedia.

---

### 3.4 Database Lokal Room + SQLCipher & WorkManager Sync

1. **Enkripsi Database Lokal:** Kunci 256-bit dibuat acak saat instalasi pertama, dienkripsi dengan master key **Android Keystore (`AES/GCM/NoPadding`)**, dan disimpan di `EncryptedSharedPreferences`. Tanpa membuka Keystore, file `.db` tidak terbaca.
2. **WorkManager (`SiagaSyncWorker`):**
   - Dijalankan dengan constraint `NetworkType.CONNECTED` (OneTimeWork saat ada item baru di `local_outbox_queue` atau `local_relay_buffer`, dan PeriodicWork tiap 15 menit saat mode Siaga aktif).
   - Mengunggah batch maksimal 50 item per panggilan `POST /api/v1/siaga/sync/push` dengan exponential backoff (`10s -> 20s -> 40s ...`).
   - Memanggil `GET /api/v1/siaga/sync/pull?since=<cursor>` untuk memperbarui pesan yang terlewat, status SOS terkini, dan **Certificate Revocation List (CRL)** perangkat yang dicabut pengurus.

---

### 3.5 Connection Arbiter (Otak Peralihan Offline <-> Online)

Komponen `ConnectionArbiter` memantau 3 sinyal kesehatan jalur secara reaktif:
1. `ConnectivityManager.NetworkCallback` (`NET_CAPABILITY_VALIDATED` + ping/WS heartbeat ke `api.rukunin.id`).
2. `WifiP2pManager` group state + daftar peer terautentikasi pada subnet lokal.
3. `BleDiscoveryManager` daftar tetangga bertanda tangan dalam jangkauan & status bridge.

Aturan keputusan jalur:
- **Prioritas 1 (Online Stabil):** WS terhubung -> PTT via SFU, Chat/SOS/Status via WS/REST. Jika saat bersamaan ada peer lokal yang hanya offline, aplikasi dapat meneruskan SOS/pesan mereka bila berperan sebagai *Online Gateway Bridge*.
- **Prioritas 2 (Offline dengan Peer Wi-Fi Direct):** Internet putus / WS gagal -> PTT beralih ke Opus/UDP lokal, Chat/SOS via TCP Wi-Fi Direct + tetap masuk `local_outbox_queue` untuk sinkronisasi server nanti.
- **Prioritas 3 (Offline Hanya BLE / Tidak Ada Peer):** Tidak ada internet & Wi-Fi Direct belum tersambung -> Chat masuk `local_outbox_queue`; jika pengguna menekan **SOS**, perangkat menyalakan **BLE Micro-SOS Beacon** sambil tetap mencoba membentuk koneksi Wi-Fi Direct darurat ke perangkat warga yang terdeteksi dan menampilkan status jujur di layar.
