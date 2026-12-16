# 13 — Security, Privacy & Android Permissions Design

Keamanan Rukunin melindungi dua aset paling kritis: **integritas data keuangan RT/PII warga** dan **keaslian pesan/SOS darurat pada jalur radio lokal tanpa internet**.

---

## 1. Penyimpanan Aman, Kriptografi & Android Keystore

1. **Token Sesi & Identitas:**
   - **Dilarang mutlak** menyimpan Bearer token (`local.*` / Firebase ID token), `OfflineMembershipTicket`, atau kunci privat di `SharedPreferences` biasa atau file JSON plaintext.
   - Menggunakan **Android Keystore Hardware-Backed Master Key** (`PURPOSE_ENCRYPT | PURPOSE_DECRYPT`, AES-256-GCM) melalui Google **Tink (`AndroidKeysetManager`)** untuk mengenkripsi `DataStore Preferences`.
2. **Database Lokal Terenkripsi:**
   - Room dijalankan di atas **SQLCipher (`4.6.1`)** dengan passphrase acak 256-bit yang di-generate saat instalasi pertama dan di-wrap dengan Android Keystore.
3. **Identitas Kriptografi Perangkat (`siaga_devices`):**
   - Saat registrasi perangkat Siaga (`POST /siaga/devices/register`), Android membangkitkan:
     - **Signing Keypair (Ed25519)** -> kunci privat tersimpan aman di vault terenkripsi Keystore (atau ECDSA P-256 hardware-backed jika kompatibilitas TEE Android 8–10 diperlukan), dipakai menandatangani setiap SOS/amplop Bridge agar tidak dapat dipalsukan di jaringan Wi-Fi Direct terbuka.
     - **Key-Agreement Keypair (X25519)** -> disiapkan untuk pertukaran kunci E2EE sesi grup/lokal.
4. **Keamanan Transport Jaringan & Certificate Pinning:**
   - Produksi (`prod` & `staging`) wajib **HTTPS & WSS** (`usesCleartextTraffic = false`).
   - OkHttp `CertificatePinner` mem-pin SPKI SHA-256 sertifikat root/intermediate CA produksi (+ backup pin cadangan) guna mencegah serangan MITM di Wi-Fi publik.
5. **Safe Logging (Zero PII di Logcat):**
   - ProGuard/R8 menghapus `Log.d/v/i` di build release, dan wrapper `SafeLogger` menyensor `Authorization`, email, nomor HP, NIK/alamat rumah, token FCM, serta koordinat presisi dari seluruh log crash/telemetry.
6. **Proteksi Replay & Validasi Input:**
   - Setiap request offline/Bridge menyertakan `nonce`, `timestamp`, dan `envelopeId`. Paket lokal ditolak jika selisih waktu melebihi `ttlExpiresAt` atau `envelopeId` sudah tercatat.
   - Seluruh form (nominal Rupiah, upload foto <= 750 KB, input kode rumah, batas karakter pesan 1–2000) divalidasi di klien **dan** tetap bergantung pada validasi otoritatif server (`routes.ts`, `finance.ts`).

---

## 2. Evaluasi End-to-End Encryption (E2EE) untuk Chat & PTT

### Kondisi Backend Saat Ini vs Target E2EE
- **Audit Realitas (`src/server/siagaRoutes.ts:1125`):** Saat ini backend web PWA mengirim pesan sebagai plaintext JSON `content`, lalu server menyimpan dengan `encryptionScheme = 'tls_server'`. Di sisi lain, kolom `publicIdentityKey`, `publicSigningKey`, `siaga_groups.e2eeMode = 'group_sender_key'`, dan `siaga_messages.encryptionScheme / senderSignature` **sudah disiapkan di PostgreSQL**.
- **Rekomendasi Arsitektur Android (Bertahap & Interoperabel):**
  1. **Jalur Lokal Wi-Fi Direct & Bridge (`Fase 5–6`):** **Wajib E2EE sejak hari pertama** menggunakan **AEAD `XChaCha20-Poly1305`** (untuk chat/SOS/amplop) dan **`ChaCha20-Poly1305`** (untuk frame UDP Opus PTT) menggunakan **Group Sender Key** yang didistribusikan secara terotentikasi (karena sinyal Wi-Fi Direct/BLE di udara dapat di-sniff perangkat lain maupun diteruskan oleh node Bridge pihak ketiga!).
  2. **Jalur Online Web <-> Android (`Fase 4 -> Fase 7`):** Untuk MVP online agar web PWA dan Android bisa saling membaca chat secara instan dengan backend saat ini, modul chat Android membaca `encryptionScheme` pada pesan masuk (`tls_server` vs `e2ee_xchacha20`). Ketika backend dan klien web mengaktifkan pertukaran *Group Sender Key*, Android mengaktifkan mode `e2ee_xchacha20` penuh tanpa memecah kompatibilitas data lama.

---

## 3. Kebijakan Isolasi Tenant & RBAC

- Header `X-Tenant-Id` hanya diambil dari daftar `memberships` aktif milik user login.
- **UI Guard != Security Boundary:** Aplikasi menyembunyikan menu pengurus dari `resident`, namun keamanan mutlak tetap di-enforce oleh backend (`requireTenantRole(...)`).
- Ketika user berganti RT (`switchTenant`) atau logout, seluruh cache Room non-aktif/tercabut dan socket aktif (`WSS` / `WifiP2pManager`) langsung ditutup.

---

## 4. Matriks Android Runtime Permissions (Kontekstual Android 8–15)

> **Aturan Keras UX Izin:** **DILARANG** meminta seluruh permission sekaligus saat aplikasi pertama kali dibuka! Setiap izin hanya diminta *just-in-time* disertai layar edukasi singkat mengenai manfaat fitur terkait.

| Permission | Versi Android | Konteks Permintaan | Perilaku Jika Ditolak (*Graceful Degradation*) |
|---|---|---|---|
| `CAMERA` / Photo Picker (`READ_MEDIA_IMAGES` tidak wajib bila memakai Android `PickVisualMedia`) | Semua | Saat warga unggah foto bukti bayar QRIS/transfer atau pengurus upload QRIS RT. | Gunakan Android System Photo Picker tanpa butuh izin baca galeri penuh (`READ_EXTERNAL_STORAGE`). |
| `POST_NOTIFICATIONS` | **Android 13+ (API 33+)** | Setelah pengguna login atau mengaktifkan pengingat tagihan / Rukunin Siaga. | Aplikasi tetap berjalan penuh; banner di dashboard mengingatkan pengguna bahwa alarm SOS latar bisa terlewat tanpa izin notifikasi. |
| `RECORD_AUDIO` | Semua | **Saat pertama kali menekan/membuka Walkie-Talkie PTT.** | PTT masuk mode *Dengar Saja* (hanya bisa menerima audio RX); tombol kirim TX diganti ajakan aktifkan izin mikrofon. |
| `ACCESS_COARSE_LOCATION` & `ACCESS_FINE_LOCATION` | Semua | **Saat membuka SOS, Berbagi Lokasi, atau mengaktifkan Discovery Wi-Fi Direct / BLE (Android <= 11).** | SOS tetap dapat dikirim dengan status `locationFreshness = "unavailable"`; lokasi peta diganti input deskripsi manual blok rumah. |
| `ACCESS_BACKGROUND_LOCATION` | Android 10+ (API 29+) | **HANYA jika pengguna secara eksplisit mengaktifkan mode "Shift Ronda / Berbagi Lokasi di Latar"** *(bukan saat onboarding biasa!)*. | Berbagi lokasi hanya aktif ketika aplikasi berada di layar depan atau ditopang `ForegroundService` aktif; patuh penuh aturan review Google Play! |
| `NEARBY_WIFI_DEVICES` (`neverForLocation` jika hanya P2P, atau disertai lokasi untuk scan geofence) | **Android 13+ (API 33+)** | Saat mengaktifkan **Mode Lokal Wi-Fi Direct / Bridge**. | Mode offline Wi-Fi Direct tidak aktif; fitur online dan cache tagihan tetap berjalan normal. |
| `BLUETOOTH_SCAN`, `BLUETOOTH_ADVERTISE`, `BLUETOOTH_CONNECT` | **Android 12+ (API 31+)** | Saat mengaktifkan **Discovery Tetangga BLE / Micro-SOS Beacon**. | Discovery BLE nonaktif; Wi-Fi Direct manual atau jalur internet tetap bekerja. |
| `FOREGROUND_SERVICE`, `FOREGROUND_SERVICE_MICROPHONE`, `FOREGROUND_SERVICE_LOCATION`, `FOREGROUND_SERVICE_CONNECTED_DEVICE` | **Android 14+ (API 34+)** | Normal permissions di `AndroidManifest.xml` (wajib dideklarasikan tipe per layanan). | Wajib ada agar `SiagaForegroundService` tidak melempar `SecurityException` pada targetSdk 34/35. |
