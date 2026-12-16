# 07 — Security and Privacy

## 1. Prinsip Dasar

1. **Least Privilege:** Pengguna dan perangkat hanya memperoleh akses minimum sesuai peran di `memberships` dan `siaga_group_members`.
2. **Zero Trust Client:** Frontend Web/Android tidak pernah dipercaya menentukan `tenant_id`, `role`, atau hak bicara PTT tanpa validasi server.
3. **Tenant Isolation Mutlak:** Data satu RT/RW tidak dapat diakses, dicari, maupun disadap oleh tenant lain baik pada jalur online maupun Wi-Fi Direct/BLE offline.
4. **Data Minimization:** Tidak menyimpan NIK tanpa kebutuhan sah, tidak melakukan pelacakan lokasi latar belakang tanpa izin aktif, dan **tidak menyimpan rekaman audio PTT secara permanen secara default**.
5. **Cryptographic Independence:** Keamanan komunikasi tidak bergantung semata pada TLS transport; isi pesan dan relay dilindungi di layer aplikasi.

---

## 2. Kontrol Keamanan Inti & Rukunin Siaga

### 2.1 Autentikasi & Device Binding
- **Akun Rukunin:** Password di-hash dengan **Argon2id** (atau bcrypt kuat); access token JWT berumur pendek (`15 menit`) + refresh token rotatable yang dapat dicabut.
- **Device Binding (`siaga_devices`):**
  - Saat aktivasi Siaga di Android, aplikasi menghasilkan pasangan kunci **Ed25519** (signing) dan **X25519** (key agreement) di **Android Keystore** (hardware-backed TEE/StrongBox bila didukung).
  - Server menantang perangkat dengan nonce acak (`POST /api/v1/siaga/devices/challenge`), lalu menandatangani **Offline Membership Ticket** bertanda tangan server yang memuat `tenant_id`, `user_id`, `device_id`, `group_ids`, `key_epoch`, dan `expires_at` (maks. 7 hari).
  - Jika HP hilang atau warga pindah/dicabut keanggotaannya, pengurus menjalankan `POST /api/v1/siaga/devices/{id}/revoke`, yang menambahkan `device_id` ke **Certificate Revocation List (CRL)** dan memicu rotasi kunci grup (*key epoch increment*).

### 2.2 Otorisasi & Validasi Keanggotaan Grup
- Setiap request REST/WebSocket memvalidasi:
  1. Access token valid & belum dicabut.
  2. `memberships.status == 'active'` untuk `tenant_id` terkait.
  3. `siaga_devices.trust_status == 'trusted'` (untuk endpoint perangkat Android).
  4. `siaga_group_members.status == 'active'` beserta izin granular (`can_ptt`, `can_send_sos`, `can_share_location`, `can_act_as_bridge`).
- Saat offline di Wi-Fi Direct, kedua perangkat saling memverifikasi **Offline Membership Ticket** menggunakan public key server yang sudah di-pin di aplikasi serta mencocokkan `tenant_id` dan `CRL` lokal terbaru.

### 2.3 Keamanan Transport & Penyimpanan Lokal
- **Jalur Internet:** TLS 1.3 wajib (`HTTPS`, `WSS`), WebRTC menggunakan **DTLS-SRTP** wajib.
- **Jalur Wi-Fi Direct Lokal:**
  - WPA2/WPA3-PSK pada level Wi-Fi Direct Group + **Mutual TLS / Noise Protocol (`Noise_XX`)** pada socket TCP lokal agar penyadap pasif di sekitar lingkungan tidak dapat mengendus traffic TCP maupun meniru peer.
  - Frame audio UDP lokal dienkripsi dengan **AEAD (`ChaCha20-Poly1305` / `XChaCha20-Poly1305`)** memakai kunci grup/sesi sementara.
- **Penyimpanan Lokal Android:**
  - Database `Room` dienkripsi penuh menggunakan **SQLCipher (AES-256)** dengan kunci database yang dibungkus oleh **Android Keystore**.
  - Token refresh disimpan di `EncryptedSharedPreferences` / Android Crypto Tink.

### 2.4 Evaluasi & Desain End-to-End Encryption (E2EE)

| Media | Model Enkripsi Direkomendasikan | Penjelasan & Konsekuensi |
|---|---|---|
| **Chat Grup & DM** | **E2EE (`XChaCha20-Poly1305`) + Sender Keys / X25519 Pairwise** | Isi pesan hanya dapat didekripsi oleh anggota grup aktif pemegang kunci epoch terbaru. Server PostgreSQL dan **perangkat Bridge/Relay hanya melihat `ciphertext_payload`** sehingga privasi warga terjaga bahkan bila relay melewati perangkat tetangga. |
| **Relay Envelope (SOS/Chat/Status)** | **Signed + Encrypted Envelope (AEAD + Ed25519 Signature)** | Node bridge hanya membaca header routing minimal (`envelope_id`, `tenant_hint_hash`, `group_id`, `hop_count`, `max_hops`, `ttl_expires_at`, `payload_type`). Bridge tidak bisa membaca atau memodifikasi isi pesan tanpa merusak signature pengirim. |
| **SOS Alert** | **Authenticated + Encrypted per Grup (dengan opsi metadata darurat minimum)** | Payload detail insiden (`description`, koordinat presisi) dienkripsi untuk anggota grup; namun jika `sos.created` membutuhkan dispatch **FCM push / eskalasi Web Admin**, server perlu mengetahui `group_id`, `emergency_type`, `severity`, dan koordinat untuk peta koordinator online yang terotorisasi. Lihat *Open Technical Decision* di Dokumen 11 & 16 terkait opsi *E2EE penuh vs Server-Assisted SOS Routing*. |
| **PTT Audio Online (SFU)** | **DTLS-SRTP (Transport ke SFU) + Opsional E2EE Insertable Streams/Frame Encryption** | Pada MVP, DTLS-SRTP via SFU terkelola sudah mengamankan audio in-transit dengan latensi rendah; E2EE *frame-level* (SFrame) di SFU disiapkan sebagai peningkatan lanjutan karena rotasi kunci cepat saat warga keluar-masuk grup perlu orkestrasi ekstra. |
| **PTT Audio Offline (Wi-Fi Direct)** | **Group Session Key AEAD (`ChaCha20-Poly1305`) per Frame Opus** | Karena seluruh peer berada di grup lokal yang sama, enkripsi simetris ber-epoch per frame Opus memberikan latensi sangat rendah (< 1 ms overhead) tanpa bottleneck. |

### 2.5 Proteksi Replay Attack, Message ID & Rate Limiting
- **Anti-Replay:** Setiap pesan chat, SOS, dan relay envelope menyertakan `envelope_id` / `client_message_id` (UUID unik), `origin_created_at` / `triggered_at`, `ttl_expires_at`, dan tanda tangan Ed25519 atas hash seluruh field kritis (`envelope_id || tenant_id || group_id || origin_created_at || ciphertext`).
- Paket yang melewati `ttl_expires_at` (atau clock skew > toleransi) maupun memiliki `envelope_id` yang sudah ada di `local_seen_envelopes` / `siaga_relay_envelopes` langsung ditolak dan dijatuhkan.
- **Rate Limiting (Redis Sliding Window):**
  - Login / validasi undangan: ketat terhadap brute-force.
  - Trigger SOS: maksimal 5 trigger/menit/user (namun **tidak boleh memblokir** retry idempoten `client_sos_id` yang sama!).
  - Relay upload bridge: batas kuota amplop per menit untuk mencegah *relay flooding attack* atau baterai habis terencana.

### 2.6 Privasi Lokasi & Kebijakan Audio
- **Pembatasan Akses Lokasi:**
  - Lokasi real-time hanya dapat diakses oleh anggota aktif dalam `group_id` yang sama saat sesi `siaga_location_shares` berstatus `is_active = true` dan belum `expires_at`.
  - Riwayat koordinat `siaga_location_updates` non-SOS dihapus otomatis setelah **24 jam** oleh background retention job.
  - Tersedia opsi `approximate_100m` jika warga hanya ingin memberi perkiraan posisi ronda tanpa titik rumah persis.
- **Kebijakan Rekaman Audio PTT:**
  - Default sistem: **Tidak ada penyimpanan permanen audio PTT** di server maupun perangkat (`recording_object_key = NULL`).
  - Mikrofon hanya aktif ketika tombol PTT ditekan dan ditahan oleh pengguna, dengan indikator visual OS & aplikasi yang eksplisit.

### 2.7 Batas Keamanan Perangkat Bridge / Relay
- Ketika HP B menjadi relay untuk HP A menuju HP C atau server:
  - HP B **wajib** memverifikasi tanda tangan dan `ttl_expires_at` paket sebelum meneruskan (mencegah penyebaran spam tak bertanda tangan).
  - HP B **tidak boleh** memiliki kunci privat untuk membaca isi chat DM atau pesan terenkripsi di luar grup yang ia ikuti.
  - HP B dapat membatasi ukuran buffer (`max_queue_mb`) dan memutus penerimaan relay bila baterai di bawah ambang pengguna.

---

## 3. Audit Log Terintegrasi

- **`audit_logs` (Core):** Login/logout, perubahan role/membership, perubahan data rumah, pembuatan/pembatalan invoice, verifikasi/penolakan/reversal pembayaran, approval/posting/void pengeluaran, perubahan konfigurasi kas & iuran.
- **`siaga_audit_logs` (Siaga):** Registrasi & pencabutan perangkat, pembuatan/perubahan grup & izin anggota, pemicuan/ACK/eskalasi/penyelesaian SOS, aktivasi/pencabutan node bridge, dan penolakan paket relay invalid.
- **Larangan Logging:** Password, token JWT, refresh token, kunci privat, secret key, isi plaintext pesan chat, dan koordinat detail di log teks standar dilarang keras ditulis ke application logs.

---

## 4. Checklist Keamanan Sebelum Produksi (Diperluas)
- [ ] Seluruh checklist keamanan Rukunin Core (HTTPS, CORS, rate limit auth, RLS tenant isolation tests, backup/restore teruji).
- [ ] Verifikasi `tenant_id` + `group_id` pada seluruh endpoint WebSocket dan SFU room token.
- [ ] Uji penetrasi lintas-tenant untuk `siaga_messages`, `siaga_sos_alerts`, `siaga_location_updates`, dan `siaga_relay_envelopes`.
- [ ] Verifikasi database SQLCipher Android tidak dapat dibaca tanpa kunci Keystore.
- [ ] Verifikasi node bridge tidak dapat mendekripsi payload DM maupun memalsukan `origin_signature`.
- [ ] Audit pembersihan otomatis koordinat `siaga_location_updates` > 24 jam.
