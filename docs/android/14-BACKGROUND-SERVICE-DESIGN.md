# 14 — Android Background Execution & Service Lifecycle Design

Aplikasi Android modern (terutama Android 12–15 / API 31–35) membatasi ketat akses mikrofon, lokasi, jaringan, dan CPU saat berada di latar belakang (*background*). Dokumen ini mengatur strategi eksekusi latar agar Rukunin patuh terhadap kebijakan OS dan Google Play sekaligus jujur mengenai batasannya.

---

## 1. Pemetaan Tugas Latar: WorkManager vs Foreground Service vs FCM

| Kebutuhan Tugas | Mekanisme Resmi Android | Alasan Teknis & Larangan |
|---|---|---|
| **Sinkronisasi Outbox Offline (`PendingSyncOperation`), Refresh Cache Tagihan/Pengumuman, Pembersihan Cache TTL** | **`WorkManager` (`SyncWorker`, `HousekeepingWorker`)** | Dijamin berjalan kembali saat jaringan pulih (`NetworkType.CONNECTED`) meski aplikasi sudah ditutup dan HP reboot. **DILARANG keras menggunakan WorkManager untuk streaming audio PTT real-time atau menjaga socket WebSocket permanen!** |
| **Notifikasi SOS Masuk / Eskalasi / Pesan Penting Saat Aplikasi Tertutup (*Idle/Killed*)** | **Firebase Cloud Messaging (`FCM`) High-Priority Data Message** | Menembus mode *Doze / App Standby* jauh lebih andal daripada menjaga WebSocket terbuka di background sepanjang hari yang memboroskan baterai. |
| **Sesi Walkie-Talkie PTT Aktif, Berbagi Lokasi Patroli Ronda Aktif, atau Bridge Node Aktif** | **`SiagaForegroundService` (FGS) dengan Notifikasi Persisten** | Diperlukan Android 14+ agar akses mikrofon/GPS/socket P2P tidak langsung diputus OS beberapa detik setelah layar dimatikan. |

---

## 2. Desain `SiagaForegroundService` (Android 14+ Compliant)

### 2.1 Deklarasi Manifest & Tipe FGS Dinamis
Pada `AndroidManifest.xml`, `SiagaForegroundService` mendeklarasikan `android:foregroundServiceType="microphone|location|connectedDevice"`, namun saat memanggil `ServiceCompat.startForeground(...)` secara runtime, layanan **hanya mengaktifkan flag tipe yang izinnya benar-benar sedang dipegang dan dibutuhkan** (`FOREGROUND_SERVICE_TYPE_MICROPHONE` hanya saat PTT aktif, `LOCATION` saat berbagi lokasi patroli aktif, `CONNECTED_DEVICE` saat cluster Wi-Fi Direct / Bridge aktif).

> **Aturan Keras Android 14+:** Memulai FGS tipe `microphone` dari background (tanpa aplikasi berada di foreground atau tanpa pengecualian FGS resmi) akan ditolak OS. Oleh karena itu, transmisi PTT TX **dimulai dari aksi pengguna di layar/notifikasi aktif** (atau tombol media headset saat sesi PTT sudah disiapkan di foreground).

### 2.2 Notification Channels (`NotificationChannelManager`)

| Channel ID | Importance | Perilaku |
|---|---|---|
| `siaga_sos_critical` | `IMPORTANCE_HIGH` | Suara alarm darurat khusus, getaran panjang, `setCategory(CATEGORY_ALARM)`, tombol aksi cepat **Buka Detail & ACK**. |
| `siaga_service_ongoing` | `IMPORTANCE_LOW` | Notifikasi persisten sunyi saat mode PTT/Patroli/Bridge aktif lengkap dengan tombol **Matikan Sesi Siaga / Stop Lokasi**. |
| `siaga_chat_messages` | `IMPORTANCE_DEFAULT` | Pesan chat grup masuk saat aplikasi di latar. |
| `rukunin_core_billing` | `IMPORTANCE_DEFAULT` | Tagihan iuran terbit, status verifikasi pembayaran, dan pengumuman RT baru. |

---

## 3. Siklus Hidup Audio, Jaringan & Konektivitas

1. **Audio Focus & Microphone Lifecycle:**
   - Sebelum membuka `AudioRecord`, `PttSessionController` meminta `AudioFocusRequest` (`AUDIOFOCUS_GAIN_TRANSIENT_MAY_DUCK`).
   - Jika panggilan telepon GSM/WhatsApp masuk (`AUDIOFOCUS_LOSS`), transmisi PTT otomatis dihentikan (`ptt.stopped(reason="interrupted")`), `AudioRecord` dilepas seketika agar tidak bentrok, dan mic dikembalikan ke sistem.
2. **Network Monitoring (`ConnectivityManager.NetworkCallback`):**
   - Didaftarkan di proses aktif aplikasi untuk memicu transisi cepat `ConnectionArbiter` antara `ONLINE_FULL` -> `OFFLINE_P2P_LOCAL` tanpa polling boros baterai.
   - Saat internet kembali tersambung, memicu `OutboxSyncCoordinator` dan WebSocket reconnect secara instan.

---

## 4. Keterbatasan Background Execution & Dampaknya (Penjelasan Jujur)

| Skenario OS / OEM | Dampak Nyata pada Fitur Siaga | Mitigasi di Rukunin Android |
|---|---|---|
| **Doze Mode & App Standby (Android 6–15)** | Koneksi `WSS /api/v1/siaga/ws` hampir pasti diputus oleh OS setelah layar mati beberapa menit bila tidak menjalankan FGS. | **Mode Standar (Hemat Baterai):** Mengandalkan **FCM High-Priority Data Push** untuk membangunkan HP saat ada SOS masuk, bukan memaksa WebSocket terus menyala 24 jam. FGS hanya aktif saat warga memilih masuk mode **"Siaga Ronda Aktif"**. |
| **Aggressive OEM Battery Killer (Xiaomi MIUI/HyperOS, OPPO ColorOS, Vivo Funtouch, Realme)** | Sistem pabrikan sering membunuh service atau memblokir BLE scan di latar belakang saat aplikasi di-swipe dari *Recents*. | Layar pengaturan Siaga menyediakan diagnostik transparan + panduan kontekstual pengecualian baterai (`REQUEST_IGNORE_BATTERY_OPTIMIZATIONS` *hanya opsional untuk Petugas Ronda/Bridge*, dengan fallback aman tanpa memaksa warga biasa). |
| **Android 14/15 FGS Microphone & Location Limits** | Jika user menolak izin saat aplikasi di latar, FGS gagal naik atau langsung dilepas OS. | Cek permission sebelum `startForeground()`; bila dibatasi OS, tampilkan status jujur dan beralih ke mode pasif/online-only. |
| **App Killed (*Force Stop* oleh User)** | Android menghentikan seluruh WorkManager, BroadcastReceiver, maupun FCM hingga aplikasi dibuka kembali oleh user. | Dokumentasikan hal ini pada panduan petugas ronda bahwa **Force Stop** menonaktifkan penerimaan sinyal lokal/FCM sampai aplikasi diluncurkan ulang. |
