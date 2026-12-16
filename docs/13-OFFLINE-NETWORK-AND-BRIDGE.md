# 13 — Offline Network and Bridge Architecture

## 1. Tujuan & Prinsip Kejujuran Rekayasa

Dokumen ini merancang protokol komunikasi **tanpa internet** serta mekanisme perluasan jangkauan (**Bridge / Relay**) pada perangkat Android warga.

> **Pernyataan Teknis Wajib:**
> Android `WifiP2pManager` (Wi-Fi Direct) **tidak menyediakan jaringan mesh multi-hop otomatis**. Dalam spesifikasi Wi-Fi Direct standar, setiap grup terdiri atas **1 Group Owner (GO)** dan **beberapa Client** dalam satu hop (topologi bintang). Sebagian besar chipset Wi-Fi ponsel komersial hanya memiliki **1 radio Wi-Fi fisik** (atau dual-STA/P2P terbatas), sehingga sebuah ponsel tidak dapat menjadi Client di dua grup Wi-Fi Direct berbeda secara bersamaan dengan throughput penuh. Oleh karena itu, Rukunin Siaga **tidak mengklaim live multi-hop audio streaming**, melainkan menggunakan kombinasi realistis: **BLE Discovery + Single-Hop Wi-Fi Direct Cluster + Opportunistic Bridge/Relay (Online Gateway & Store-and-Forward DTN)**.

---

## 2. Evaluasi Teknologi Radio Lokal Android

| Teknologi | Jangkauan (Urban RT) | Bandwidth | Konsumsi Daya | Dukungan Hardware Android | Kesesuaian & Batasan di Rukunin Siaga |
|---|---|---|---|---|---|
| **Wi-Fi Direct (`WifiP2pManager`)** | ±25–80 m (line-of-sight), ±10–25 m terhalang tembok | Tinggi (10–150 Mbps) | Sedang–Tinggi saat aktif | Hampir semua Android 5+ | **Transport utama lokal** untuk audio PTT (Opus/UDP) dan transfer pesan/SOS (TCP). **Batasan:** pairing awal kadang memunculkan dialog konfirmasi di beberapa OEM, dapat memengaruhi Wi-Fi router rumah, dan terbatas 1 grup aktif. |
| **Bluetooth Low Energy (BLE)** | ±10–35 m | Sangat rendah (payload adv <=31 byte; GATT ~10–100 kbps) | **Sangat Rendah** | Hampir semua Android 6+ | **Mesin Discovery utama** untuk menemukan tetangga RT tanpa menguras baterai dan **Micro-SOS Beacon** saat Wi-Fi Direct gagal terbentuk. Tidak cocok untuk audio PTT. |
| **Wi-Fi Aware (NAN)** | ±20–60 m | Sedang–Tinggi | Rendah–Sedang | Terbatas (Android 8+, butuh hardware chipset NAN; banyak HP entry-level di Indonesia belum mendukung) | **Hanya jalur opsional/bonus** jika `PackageManager.FEATURE_WIFI_AWARE` tersedia; tidak boleh dijadikan syarat wajib MVP. |
| **Google Nearby Connections API** | Menggabungkan BLE + BT + Wi-Fi Direct/Hotspot | Adaptif (Rendah -> Tinggi) | Sedang | Butuh Google Play Services (GMS) | Alternatif kuat untuk discovery + payload byte/stream jika seluruh target user memakai HP GMS. Namun **mengabstraksi socket** sehingga kontrol UDP low-latency PTT dan verifikasi E2EE per hop lebih sulit dikustomisasi dibanding `WifiP2pManager` + BLE langsung (*lihat OTD-01*). |

---

## 3. Arsitektur Protokol Offline Lokal (4 Lapisan)

```text
+-----------------------------------------------------------------------+
| Layer 4: Rukunin Siaga Application & E2EE Protocol                    |
|   - PTT Floor Control & Opus Frames | Encrypted Chat | Signed SOS     |
|   - Relay Envelope (envelope_id, hop_count, max_hops, ttl, sig)       |
+-----------------------------------------------------------------------+
| Layer 3: Local Transport & Mutual Auth                                |
|   - UDP Port 49152 (AEAD ChaCha20-Poly1305 Opus Audio Frames)         |
|   - TCP Port 49153 (TLS / Noise_XX + CBOR Length-Prefixed Frames)     |
+-----------------------------------------------------------------------+
| Layer 2: Link Establishment                                           |
|   - Wi-Fi Direct Group (GO = Pos Ronda / Perangkat Terpilih, IP .49.1)|
|   - Fallback: BLE GATT Micro-Transfer (untuk SOS < 2 KB jika WFD gagal)|
+-----------------------------------------------------------------------+
| Layer 1: Low-Power Discovery                                          |
|   - BLE Service Advertisement (tenant_hint_hash, ephemeral_id, flags) |
|   - Wi-Fi Direct NSD / DNS-SD Service Discovery                       |
+-----------------------------------------------------------------------+
```

---

## 4. Alur Koneksi Offline Lengkap

### 4.1 Device Discovery (BLE + Wi-Fi Direct NSD)
1. Setiap perangkat Siaga yang mengaktifkan mode lokal memancarkan **BLE Advertising Packet** dengan UUID layanan tetap Rukunin (`0xFDxx` / 128-bit UUID privat) dan `Service Data` ringkas (24 bytes):
   - `version` (1 byte)
   - `tenant_hint_hash` (6 bytes: `HMAC-SHA256(tenant_id, rotating_daily_salt)[:6]` — mencegah pelacakan identitas permanen oleh pihak luar RT!)
   - `ephemeral_device_hash` (6 bytes)
   - `capability_flags` (1 byte: `wifi_direct_ready`, `is_group_owner`, `is_bridge`, `has_internet_uplink`, `sos_active`)
   - `battery_bucket` (1 byte) & `nonce` (3 bytes).
2. Jika `sos_active = 1`, `Service Data` menyertakan kode kategori darurat singkat sehingga perangkat warga terdekat langsung menerima indikasi awal adanya SOS di sekitar bahkan sebelum Wi-Fi Direct selesai tersambung.

### 4.2 Pembentukan Peer Connection (Wi-Fi Direct)
- **Strategi Mengurangi Dialog Konfirmasi Berulang:**
  - Pada pos ronda atau perangkat koordinator yang ditunjuk, aplikasi dapat membuat **Persistent / Autonomous Wi-Fi Direct Group (`createGroup`)** sebagai **Group Owner (GO)** dengan SSID `DIRECT-RK-<kode>` dan passphrase acak yang dibagikan secara aman melalui *BLE GATT terotentikasi* atau *pre-synced group config* saat masih online (`connect` menggunakan `WifiP2pConfig.Builder` pada Android 10+ bila sesuai).
  - Pada komunikasi spontan antar 2 warga tanpa GO tetap, perangkat dengan skor kapabilitas lebih tinggi (baterai lebih besar / sedang online / bridge aktif) memprioritaskan `groupOwnerIntent = 15`.

### 4.3 Network Handshake & Autentikasi Anggota Offline
Setelah IP lokal terbentuk di subnet `192.168.49.0/24` (GO di `192.168.49.1`):
1. Client membuka koneksi TCP ke GO (atau antar peer) di port `49153`.
2. Kedua sisi menjalankan handshake terenkripsi (**Noise_XX** atau TLS 1.3 dengan certificate pinning kunci Ed25519 perangkat).
3. Kedua sisi bertukar **Offline Membership Ticket** yang sebelumnya ditandatangani oleh server Rukunin:
   ```json
   {
     "tenant_id": "11111111-2222-3333-4444-555555555555",
     "user_id": "aaaa1111-...",
     "device_id": "5b1f0e3a-...",
     "group_ids": ["22222222-..."],
     "key_epoch": 3,
     "expires_at": "2026-12-18T10:00:00Z",
     "server_signature": "base64:..."
   }
   ```
4. Peer memvalidasi:
   - `server_signature` cocok dengan public key server Rukunin yang di-embed di APK.
   - `tenant_id` **sama persis** dengan `tenant_id` pengguna lokal.
   - Minimal 1 `group_id` beririsan dan `expires_at` belum lewat.
   - `device_id` tidak terdapat dalam daftar **CRL (`revoked_devices`)** lokal terbaru.
5. Jika valid, sesi lokal resmi terotentikasi dan kedua peer saling bertukar versi delta `local_seen_envelopes` untuk menghindari pengiriman ulang data yang sudah dimiliki peer.

---

### 4.4 Transportasi Audio PTT, Chat & SOS Lokal
- **PTT Audio Lokal:**
  - Permintaan bicara dikirim via TCP control channel (`LOCAL_PTT_FLOOR_REQ`). GO memberikan token bicara tunggal (`LOCAL_PTT_FLOOR_GRANT`) selama maksimal `ptt_max_duration_sec`.
  - Frame audio Opus (20 ms) dienkripsi menggunakan AEAD `ChaCha20-Poly1305` memakai kunci sesi grup (`local_group_keys`), dibungkus header ringkas (`channel_hash`, `seq_num`, `session_id`), dan dikirim via **UDP port `49152`** ke alamat GO untuk di-fanout ke client terhubung (atau unicast langsung bila hanya 2 perangkat).
- **Chat & SOS Lokal:**
  - Dikirim sebagai frame **CBOR/Protobuf** melalui koneksi TCP terenkripsi dengan `ACK` eksplisit (`LOCAL_MSG_ACK` / `LOCAL_SOS_ACK`).
  - Saat SOS Lokal diterima oleh peer B, aplikasi di peer B membunyikan alarm lokal dan menyimpannya ke `local_sos_cache` + `local_relay_buffer` (jika peer B adalah bridge).

---

## 5. Arsitektur Bridge / Relay (Perluasan Jangkauan)

### 5.1 Dua Skenario Nyata Bridge

```mermaid
flowchart LR
    A["HP A\n(Blank Spot Internet\n& Jauh dari HP C)"] -->|"Wi-Fi Direct / BLE\nhop=0 -> hop=1"| B["HP B\n(Perangkat Bridge)"]
    B -->|"Skenario 1: Online Gateway\n(Jika HP B punya 4G/5G)"| SRV["FastAPI Cloud\nPOST /api/v1/siaga/relay/upload"]
    SRV -->|"WS / FCM"| C1["HP C & Pengurus\n(Online di Mana Saja)"]
    B -->|"Skenario 2: Offline DTN Relay\n(Simpan di local_relay_buffer,\ntunggu ketemu HP C / Pos Ronda)"| C2["HP C\n(Dalam Cluster Baru)"]
```

### 5.2 Struktur Amplop Relay (`RelayEnvelope`)
Setiap paket yang dititipkan melalui bridge wajib memakai struktur amplop yang tidak dapat diubah isinya oleh perangkat perantara:

```json
{
  "envelope_id": "e9012345-abcd-4123-90ef-111122223333",
  "tenant_id": "11111111-2222-3333-4444-555555555555",
  "group_id": "22222222-aaaa-4444-bbbb-666666666666",
  "origin_device_id": "4444dddd-2222-4555-8666-7777eeee8888",
  "payload_type": "sos",
  "hop_count": 1,
  "max_hops": 2,
  "ttl_expires_at": "2026-12-11T12:00:00Z",
  "origin_created_at": "2026-12-11T10:18:00Z",
  "visited_device_hashes": ["a1b2c3d4"],
  "encrypted_payload": "base64:xchacha20_aead_ciphertext...",
  "origin_signature": "base64:ed25519_sig_over_immutable_fields..."
}
```

### 5.3 Aturan Anti-Loop, Hop Limit & Efisiensi Baterai Bridge
1. **Immutable Fields Protected by Signature:** `origin_signature` menandatangani `(envelope_id, tenant_id, group_id, origin_device_id, payload_type, max_hops, ttl_expires_at, origin_created_at, encrypted_payload)`. Field yang boleh berubah saat transit hanyalah `hop_count` (bertambah +1) dan `visited_device_hashes`.
2. **Pencegahan Duplikasi & Routing Loop:**
   - Jika `envelope_id` sudah tercatat di `local_seen_envelopes` -> **Jatuhkan segera**.
   - Jika `hash(my_device_id)` sudah ada dalam `visited_device_hashes` -> **Jatuhkan segera**.
   - Jika `hop_count >= max_hops` (batas keras sistem: `max_hops <= 3`) -> **Simpan/tampilkan hanya jika saya tujuan akhir, jangan teruskan lagi**.
   - Jika `now > ttl_expires_at` -> **Hapus dari buffer**.
3. **Pembatasan Ukuran & Masa Hidup:**
   - Ukuran maksimal 1 amplop relay chat/SOS adalah `32 KB` (voice note relay maks. `128 KB`).
   - TTL default: `120 menit` untuk SOS/Status darurat, `24 jam` untuk chat grup normal.
   - Kapasitas buffer relay per perangkat dibatasi (`max_queue_mb = 10 MB`); jika penuh, amplop prioritas rendah (`chat` lama) digusur lebih dulu agar `SOS` tidak pernah terbuang (*priority eviction*).
4. **Penanganan Putus di Tengah Jalan & Kontrol Baterai:**
   - Pengirim hanya menghapus/menandai amplop `"Diteruskan ke Bridge"` setelah menerima frame `RELAY_HANDOFF_ACK` dari bridge B setelah B sukses menulis ke SQLCipher `local_relay_buffer`. Jika B putus sebelum ACK, A tetap mempertahankan amplop di `local_outbox_queue` dan mencoba ulang ke bridge lain.
   - Jika baterai HP B turun di bawah ambang `battery_saver_policy` (`30%` / `50%`), B menghentikan iklan BLE flag `is_bridge` dan berhenti menerima amplop baru, tetapi tetap mempertahankan amplop `SOS` yang terlanjur diterima sampai tersinkronisasi atau TTL habis.

---

## 6. Rekoneksi, Konflik Data & Sinkronisasi

### 6.1 Tabel Strategi Resolusi Konflik

| Entitas | Skenario Konflik Offline/Hybrid | Aturan Resolusi Deterministik |
|---|---|---|
| **Pesan Chat (`siaga_messages`)** | Pesan sama dikirim via Wi-Fi Direct lalu dikirim ulang oleh HP A dan Bridge B saat online | Deduplikasi mutlak menggunakan unique key `(tenant_id, sender_device_id, client_message_id)` dan `siaga_relay_envelopes(tenant_id, envelope_id)`. |
| **SOS Alert (`siaga_sos_alerts`)** | Warga memicu SOS offline; lalu status diupdate `acknowledged`/`resolved` oleh koordinator online setelah diterima via bridge | State machine monotonic: `triggered` < `acknowledged` < `responding` < `resolved`/`false_alarm`/`cancelled`. Pengirim yang membatalkan (`cancelled`) tidak bisa menimpa catatan `resolved` oleh pengurus tanpa menciptakan audit log baru. |
| **Status Keselamatan (`siaga_member_status`)** | Pengguna mengganti status saat offline menjadi `need_help` lalu mengganti kembali ke `safe` setelah online | Bandingkan `client_updated_at` (dengan guard maksimal skew waktu client <= 5 menit saat online). Pembaruan dengan timestamp lebih baru menang (*Last-Write-Wins berbasis waktu kejadian*). |
| **Urutan Timeline Chat** | Perangkat offline memiliki jam selisih beberapa detik | Server menyimpan `origin_created_at` dan `server_received_at`; UI mengelompokkan pesan berdasarkan urutan sinkronisasi + `origin_created_at` yang dinormalisasi terhadap drift koneksi. |
