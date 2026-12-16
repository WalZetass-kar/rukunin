# 08 — PWA and Offline Strategy

## 1. Posisi Strategis PWA vs Android Native

Rukunin kini memiliki dua profil klien dengan tanggung jawab berbeda namun saling melengkapi:

| Aspek | Web / PWA (Next.js) | Android Native (Kotlin) |
|---|---|---|
| **Target Pengguna Utama** | Pengurus RT/RW di desktop/laptop, serta warga yang mengakses tagihan & portal online dari browser apa pun (termasuk iOS). | **Klien utama Rukunin Siaga** untuk seluruh warga, petugas ronda, dan pengurus di lapangan. |
| **Akses Rukunin Core** | Penuh (Rumah, Tagihan, Pembayaran, Kas, Laporan, Pengaturan). | Terintegrasi (Ringkasan tagihan, pengumuman, pembayaran warga, & profil RT). |
| **Rukunin Siaga Online** | Penuh untuk monitoring dashboard, peta SOS, chat grup online, manajemen grup/bridge, dan audit log. | Penuh (PTT SFU, SOS, Chat, Peta, Status). |
| **Rukunin Siaga Offline (Wi-Fi Direct / BLE / Bridge)** | **Tidak Didukung secara Teknis** — browser web modern tidak mengekspos API `WifiP2pManager`, BLE GATT advertiser latar belakang, maupun raw UDP socket lokal. | **Didukung Penuh** melalui Foreground Service, Wi-Fi Direct, BLE Discovery, Room + SQLCipher, dan Bridge Store-and-Forward. |

> **Prinsip Kejujuran Produk:** PWA Rukunin tidak boleh mengklaim dapat melakukan komunikasi radio offline/Wi-Fi Direct dari dalam browser. Jika pengguna membuka modul Siaga dari PWA saat offline, antarmuka wajib menjelaskan secara jelas bahwa komunikasi offline P2P hanya tersedia di aplikasi Android Rukunin dan menyarankan instalasi aplikasi Android.

---

## 2. Strategi Cache & Offline PWA (Web)

### 2.1 Implementasi PWA Inti
- **Web App Manifest:** Ikon `192x192`, `512x512`, `maskable`, `display: standalone`, `theme_color: #173C35`, `background_color: #F5F7F4`.
- **Service Worker (Workbox / Serwist):** HTTPS wajib, strategi update terkontrol (`skipWaiting` dengan prompt pembaruan aman agar pengguna tidak terjebak versi lama).

### 2.2 Kebijakan Cache per Jenis Data di Web/PWA

| Jenis Data | Strategi Cache PWA | Aturan Keamanan |
|---|---|---|
| Aset statis (`JS`, `CSS`, font, ikon) | `CacheFirst` dengan versioning | Aman di-cache |
| App shell halaman | `NetworkFirst` dengan precache fallback | Aman |
| Pengumuman publik | `NetworkFirst` dengan fallback cache | Hanya data non-sensitif |
| Tagihan & status Siaga pribadi | `NetworkFirst`; cache minimal sementara | Bersihkan cache saat logout untuk mencegah kebocoran di perangkat bersama |
| Mutasi pembayaran & kas | **Network-only** | Tidak boleh dianggap berhasil atau mengubah saldo saat offline |
| Sinyal SOS di Web/PWA | **Network-only** dengan fallback pesan error jujur | Jika browser offline, tampilkan instruksi beralih ke aplikasi Android atau kontak darurat lokal |

---

## 3. Strategi Offline Android Native (Rukunin Siaga)

Berbeda dari PWA, aplikasi Android Rukunin dirancang untuk bertahan penuh saat jaringan seluler terputus:

1. **Penyimpanan Terenkripsi Lokal (`Room + SQLCipher`):**
   - Menyimpan salinan aman daftar grup, anggota grup, kunci grup terotentikasi, pesan chat terakhir, dan daftar SOS aktif agar halaman tetap terbuka dan berfungsi tanpa internet.
2. **Antrean Lokal Terpisah (`local_outbox_queue` & `local_relay_buffer`):**
   - Pesan chat, SOS, dan pembaruan status keselamatan yang dibuat saat offline disimpan lokal dengan UUID idempoten (`client_message_id` / `client_sos_id`).
   - Status pengiriman di UI dibedakan secara jujur:
     - `Menunggu Jalur` (tersimpan lokal, belum terkirim ke mana pun).
     - `Terkirim Lokal (Wi-Fi Direct)` (diterima peer sekitar, belum sinkron ke server cloud).
     - `Diteruskan via Bridge` (dititipkan ke node perantara).
     - `Tersinkronisasi Cloud` (server telah mengonfirmasi penerimaan).
3. **Sinkronisasi Otomatis (`WorkManager` + Reconnect Hook):**
   - Saat konektivitas internet kembali (`NetworkType.CONNECTED`) atau WebSocket berhasil tersambung ulang, Android langsung memanggil `POST /api/v1/siaga/sync/push` diikuti `GET /api/v1/siaga/sync/pull?since=...`.
   - Konflik data (misalnya perubahan status keselamatan di dua perangkat atau penutupan SOS saat terputus) diselesaikan dengan aturan **timestamp otoritatif + server reconciliation** (lihat detail di Dokumen 13).

---

## 4. Push Notification (Web Push vs Android FCM)

- **Web Push (PWA):** Dipakai untuk pengingat tagihan, pengumuman penting, dan alert SOS bagi pengurus yang membuka dashboard di desktop/browser (tanpa menampilkan detail finansial sensitif pada lock screen).
- **Firebase Cloud Messaging (Android):** Menggunakan **High-Priority Data Message** (bukan sekadar notification payload pasif) agar layanan Android dapat langsung membunyikan alarm SOS darurat khusus, memvalidasi kepatuhan Doze Mode, dan memperbarui cache lokal meskipun aplikasi sedang di latar belakang.
