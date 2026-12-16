# 16 — Threat Model (Rukunin Core & Rukunin Siaga)

## 1. Aset Kritis yang Dilindungi

1. **Isolasi Tenant (`tenant_id`):** Batas privasi antar RT/RW pada database, WebSocket, SFU, dan jaringan lokal Wi-Fi Direct/BLE.
2. **Privasi Komunikasi & Suara Warga:** Isi percakapan chat, audio PTT, dan identitas pembicara.
3. **Privasi Lokasi & Keselamatan Warga:** Koordinat GPS real-time warga, pola pergerakan rumah tangga, dan status kesehatan/darurat (`need_help`, `injured`).
4. **Integritas Sinyal SOS & Relay:** Keaslian pengirim SOS serta pencegahan pemalsuan/banjir alert (*SOS spoofing / alert fatigue*).
5. **Kredensial & Kunci Kriptografi Perangkat:** Token JWT, refresh token, kunci SQLCipher, dan kunci Ed25519/X25519 di Android Keystore.

---

## 2. Trust Boundaries (Batas Kepercayaan)

1. **Client Android/Web <-> Reverse Proxy/FastAPI:** Zona publik internet — tidak tepercaya; wajib TLS 1.3, validasi JWT, RBAC, rate limit.
2. **Perangkat Warga <-> Perangkat Warga Lain (Wi-Fi Direct / BLE):** Zona radio lokal terbuka secara fisik — penyerang dapat berada di jalan dekat RT untuk mengendus BLE/Wi-Fi atau mengirim paket liar.
3. **Perangkat Pengirim <-> Perangkat Bridge/Relay <-> Server:** Bridge adalah perantara semi-tepercaya (*honest-but-curious* atau berpotensi kompromi); **Bridge hanya boleh melakukan routing amplop, tidak boleh membaca plaintext maupun mengubah isi amplop**.
4. **FastAPI <-> PostgreSQL + Redis + SFU:** Zona privat internal — dilindungi network isolation + PostgreSQL RLS.

---

## 3. Analisis Ancaman STRIDE & Mitigasi Teknis

| Kategori STRIDE | ID | Skenario Ancaman Spesifik Rukunin Siaga | Dampak | Mitigasi Wajib | Kontrol Residual / Catatan |
|---|---|---|---|---|---|
| **Spoofing** | **T-01** | Penyerang di luar RT meniru perangkat warga di BLE/Wi-Fi Direct untuk masuk grup lokal atau menyuntikkan SOS palsu | Tinggi | Handshake wajib bertukar **Offline Membership Ticket** bertanda tangan Ed25519 server (`tenant_id`, `device_id`, `expires_at`) + challenge-response menggunakan kunci Keystore perangkat. | Perlu mekanisme sinkronisasi CRL (`revoked_devices`) berkala saat HP mendapat koneksi internet. |
| **Spoofing** | **T-02** | Penyerang mencoba mendaftarkan perangkat baru ke tenant lain (`tenant_id` dimanipulasi di body JSON) | Kritis | Server mengekstrak `tenant_id` secara eksklusif dari `memberships` aktif milik user terautentikasi; `tenant_id` dari body request ditolak/diabaikan. | Automated cross-tenant security test pada CI. |
| **Tampering** | **T-03** | Node Bridge (HP B) yang nakal memodifikasi isi pesan, koordinat SOS, atau mengubah pengirim sebelum diunggah ke `/relay/upload` | Kritis | Seluruh field inti amplop ditandatangani dengan **Ed25519 `origin_signature`** oleh kunci privat pengirim asal. Server & penerima memverifikasi signature sebelum menerima pesan; manipulasi sekecil 1 bit membuat amplop ditolak & dicatat di `siaga_audit_logs`. | `hop_count` dan `visited_device_hashes` berada di luar `origin_signature` namun dibatasi oleh `max_hops <= 3`. |
| **Tampering** | **T-04** | Penyadapan & injeksi paket UDP audio Opus di Wi-Fi Direct lokal | Sedang | Seluruh frame Opus UDP lokal dienkripsi + diautentikasi dengan AEAD (`ChaCha20-Poly1305`) per grup dan nomor urut (*nonce/counter*) anti-injeksi. | Anggota grup yang memang aktif tetap memiliki kunci sesi grup; perlu rotasi epoch saat anggota dikeluarkan. |
| **Repudiation** | **T-05** | Warga mengirim SOS palsu berulang (*prank*) atau pengurus menyangkal perubahan izin/mute saat insiden | Sedang | `client_sos_id` + `origin_signature` + `sender_device_id` + `siaga_audit_logs` membuktikan asal pemicuan SOS, ACK, dan resolusi; rate limit mencegah spam. | — |
| **Information Disclosure** | **T-06** | Node Bridge (HP B) mencoba mengintip isi pesan DM atau pesan grup lain yang numpang lewat via Store-and-Forward | Kritis | Payload dienkripsi **E2EE (`XChaCha20-Poly1305`)** memakai kunci grup tujuan atau kunci pasangan X25519 penerima; Bridge hanya melihat header routing minimal (`envelope_id`, `group_id`, `ttl`, `hop_count`). | Lihat **OTD-03** untuk trade-off SOS metadata agar koordinator Web & FCM tetap berjalan cepat. |
| **Information Disclosure** | **T-07** | Kebocoran data lokasi warga (pelacakan rumah kosong / kebiasaan penghuni) oleh sesama warga atau saat HP hilang | Tinggi | (1) Lokasi tidak dikirim di latar belakang tanpa sesi `timed_live` / `patrol_shift` / `SOS` aktif. (2) Opsi presisi `approximate_100m`. (3) Koordinat non-SOS `siaga_location_updates` dihapus otomatis > 24 jam. (4) Room database dienkripsi **SQLCipher + Keystore**. | Pengurus dapat memantau siapa yang membuka sesi share lokasi melalui audit. |
| **Information Disclosure** | **T-08** | Pengiklanan BLE (`BLE Advertising`) membocorkan identitas tetap warga kepada pelacak pasif di pinggir jalan (*MAC/ID tracking*) | Sedang | Paket BLE memakai **rotating `ephemeral_device_hash`** dan `tenant_hint_hash` ber-salt harian (bukan UUID permanen user atau nama asli warga dalam plaintext). | Bergantung juga pada rotasi BLE Random Resolvable Private Address (RPA) OS Android. |
| **Denial of Service** | **T-09** | *Relay Flooding / Battery Drain Attack*: penyerang mengirim ribuan amplop palsu agar buffer & baterai node Bridge habis | Tinggi | (1) Verifikasi `Offline Membership Ticket` & `origin_signature` sebelum menulis ke `local_relay_buffer`. (2) Batas ketat `max_queue_mb` (10 MB) + *priority eviction* (SOS diprioritaskan). (3) Cut-off otomatis jika baterai < ambang kebijakan user. (4) Rate limit `/relay/upload`. | — |
| **Denial of Service** | **T-10** | Monopoli saluran PTT (*mic hogging*) saat situasi darurat terjadi | Tinggi | `ptt_max_duration_sec` memutus paksa transmisi setelah 30 detik + *cooldown* 1 detik + hak `preempted_sos` bagi koordinator/sinyal darurat. | Admin grup dapat mengaktifkan `is_muted_by_admin` seketika. |
| **Denial of Service** | **T-11** | *Replay Attack*: penyerang merekam paket SOS/chat lokal lalu memutarnya ulang keesokan hari | Tinggi | Cek `envelope_id` di `local_seen_envelopes` & `siaga_relay_envelopes` serta tolak tegas paket jika `now > ttl_expires_at` atau `origin_created_at` terlalu lama. | Menjaga konsistensi jam perangkat dengan peringatan UI bila clock skew > 10 menit. |
| **Elevation of Privilege** | **T-12** | Warga biasa memaksa kirim sinyal sebagai Koordinator atau mencabut node bridge warga lain | Tinggi | RBAC diperiksa di setiap endpoint backend berdasarkan `memberships.role` dan `siaga_group_members.group_role`; kunci penandatangan server hanya ada di backend KMS. | — |

---

## 4. Batas Keamanan Khusus Relay / Bridge

Ringkasan kontrak keamanan yang wajib ditampilkan transparan kepada pengguna saat mengaktifkan Bridge:
1. **Zero Plaintext Visibility:** Perangkat Bridge tidak memperoleh kunci dekripsi DM maupun pesan di luar grup tempat pemilik Bridge menjadi anggota aktif.
2. **Signed Origin Only:** Bridge hanya meneruskan amplop yang memiliki tanda tangan kriptografis valid dari perangkat anggota satu tenant RT/RW.
3. **Bounded Resource:** Kuota penyimpanan relay (`<= 10 MB`), batas hop (`max_hops <= 3`), dan batas baterai minimum (`30%` / `50%`) memastikan perangkat warga tidak disalahgunakan sebagai server relay tanpa batas.
