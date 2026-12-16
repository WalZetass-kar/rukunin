# 06 — UI/UX Guidelines (Rukunin Core + Rukunin Siaga)

## 1. Arah Visual & Identitas Brand

**Modern Civic Technology — Bersih, Tegas, Tepercaya, Siap Darurat.**

Rukunin mempertahankan karakter visual yang sama antara modul administrasi keuangan dan modul komunikasi darurat **Rukunin Siaga**:
- **Hindari AI slop:** Tidak ada gradient dekoratif dominan, glassmorphism berlebihan, shadow berat di setiap kartu, animasi berkedip yang mengganggu keterbacaan, atau ilustrasi generik.
- **Kejelasan dalam situasi panik:** Pada layar Rukunin Siaga (terutama PTT dan SOS), kontras tinggi, tombol fisik/sentuh besar, ikon bermakna, dan label status teks eksplisit jauh lebih penting daripada estetika dekoratif.
- **Jangan mengandalkan warna saja:** Setiap status koneksi (`Online`, `Wi-Fi Direct`, `Bridge`, `Offline`), status warga, dan tingkat darurat harus menyertakan **teks eksplisit + ikon**.

---

## 2. Palet Warna Resmi (Core & Siaga)

| Token | Hex | Penggunaan Utama |
|---|---|---|
| `Forest Green` | `#173C35` | Warna utama merek, sidebar desktop, top bar, tombol sekunder gelap |
| `Green` | `#2E765D` | Aksi utama (kirim, aktifkan PTT/online), status `Aman` / terkoneksi |
| `Off White / Surface` | `#F5F7F4` | Latar belakang halaman |
| `White` | `#FFFFFF` | Permukaan kartu, panel daftar, dialog |
| `Dark Charcoal` | `#202925` | Teks utama kontras tinggi & mode panel kontrol PTT/fokus malam ronda |
| `Muted Slate` | `#64748B` | Label sekunder, timestamp, metadata |
| `Border` | `#E2E8F0` | Garis pemisah tipis (`1px solid`) |
| `Emergency Red` | `#DC2626` | Tombol & status **SOS Darurat**, status `Terluka`, peringatan putus kritis |
| `Emergency Red Dark` | `#991B1B` | State aktif/ditekan pada tombol SOS & banner prioritas darurat |
| `Warning Amber` | `#D97706` | Status `Butuh Bantuan`, mode `Wi-Fi Direct Lokal / Offline`, status `Terakhir Diketahui` |
| `Info Blue` | `#2563EB` | Indikator mode `Bridge / Relay` aktif & penerimaan audio RX |

---

## 3. Tipografi

- **Font Utama:** `Plus Jakarta Sans` (fallback: `system-ui, -apple-system, sans-serif`).
- **Font Monospace:** `JetBrains Mono` untuk nominal uang (`tabular-nums`), kode rumah, ID insiden SOS, frekuensi/channel code, hop count, dan timestamp presisi.
- **Ukuran Minimal:** Body `14–16 px`; label status darurat dan tombol utama minimal `16–18 px` bold agar mudah dibaca warga lanjut usia atau dalam kondisi minim cahaya.

---

## 4. Navigasi Platform

### 4.1 Navigasi Web Dashboard Pengurus (Desktop)
Sidebar terstruktur dengan pengelompokan rapi (Core + Siaga):
- **Dashboard**
- **Warga & Rumah**
- **Tagihan**
- **Pembayaran**
- **Kas & Transaksi** *(submenu dropdown: Akun Kas, Pemasukan Lain, Catat Pengeluaran, Pengeluaran, Buku Kas)*
- **Laporan**
- **Pengumuman**
- **Rukunin Siaga** *(submenu dropdown: Dashboard Siaga, Peta & Status Warga, Riwayat SOS, Grup & Perangkat, Pengaturan Bridge)*
- **Pengaturan** *(submenu dropdown: Profil RT, Jenis Iuran, Undangan, Pengurus, Audit Log)*

### 4.2 Navigasi Aplikasi Android (Klien Utama Rukunin Siaga)
Bottom Navigation Ringkas (maksimal 5 tab):
1. **Beranda** (Ringkasan tagihan/pengumuman Core + Banner Status Siaga)
2. **Walkie-Talkie** (PTT utama + pemilih grup/channel)
3. **Chat & Peta** (Percakapan grup/DM + tab Peta Anggota)
4. **SOS & Riwayat** (Akses cepat SOS, status keselamatan warga, & riwayat kejadian)
5. **Pengaturan** (Perangkat, Bridge/Relay, Izin Lokasi, & Akun)

---

## 5. Rancangan 10 Halaman Utama Rukunin Siaga

### 5.1 Dashboard Siaga
- **Tujuan:** Pusat ringkas kondisi lingkungan saat ini.
- **Komponen:**
  - Status Bar Konektivitas: `Online (Server + SFU)` / `Offline (Wi-Fi Direct: 4 Peer)` / `Offline Tanpa Peer`.
  - Kartu Status Keselamatan Saya (tombol cepat ubah: `Aman`, `Butuh Bantuan`, `Terluka`).
  - Banner Peringatan SOS Aktif (merah `#DC2626` hanya muncul bila ada insiden aktif).
  - Akses cepat ke channel PTT terakhir, jumlah anggota aktif/butuh bantuan, dan pintasan `Tahan untuk SOS`.

### 5.2 Walkie-Talkie (PTT)
- **Tujuan:** Komunikasi suara instan satu tangan saat darurat atau ronda.
- **Layout & Wireframe Konseptual:**

```text
+----------------------------------------------------+
| [<] Siaga RT 04  [v]     [Online: SFU | Kuat 92%]  |
| Channel: Kanal Ronda Utama   (12 Anggota Siaga)    |
+----------------------------------------------------+
|  STATUS AUDIO:                                     |
|  [●] Pak Slamet (Koordinator) sedang berbicara...  |
|  Level Suara: [|||||||||.....]  Sisa: 18 dtk       |
+----------------------------------------------------+
|                                                    |
|              +----------------------+              |
|              |      [ MIC ICON ]    |              |
|              |   TAHAN UNTUK BICARA |              |
|              |   (Push-to-Talk)     |              |
|              +----------------------+              |
|        Lepas tombol untuk selesai berbicara        |
+----------------------------------------------------+
| [Mute Speaker]  [Volume: 80%]  [Riwayat Sesi]      |
| Mode Jalur: (*) Hybrid Auto  ( ) Wi-Fi Direct Only |
+----------------------------------------------------+
```

- **Aturan UX Kritis:**
  - Tombol PTT berukuran minimal `160x160 dp`, memberikan *haptic feedback* dan bunyi *chirp/roger beep* halus (dapat dimute) saat mulai dan selesai bicara.
  - Indikator warna & teks jelas: Hijau (`#2E765D`) saat RX menerima suara, Charcoal/Forest aktif saat TX, Merah (`#DC2626`) saat transmisi prioritas darurat.
  - Menampilkan batas waktu sisa (*countdown* misal `25 dtk`) agar warga tahu durasi transmisi dibatasi.

### 5.3 Daftar Anggota
- Menampilkan anggota grup beserta peran (`Admin Grup`, `Koordinator`, `Warga`, `Pendengar`), status koneksi (`Online`, `Lokal Wi-Fi Direct`, `Offline`), status keselamatan (`Aman`, `Butuh Bantuan`, `Terluka`, `Kedaluwarsa`), serta tombol kontrol pengurus (mute PTT / atur peran / hapus dari grup).

### 5.4 Grup Komunikasi
- Daftar grup RT/RW yang diikuti pengguna (`Siaga RT 04`, `Tim Ronda Malam`, `Satgas Banjir`), jumlah anggota aktif, indikator pesan belum dibaca, kebijakan grup (`Max PTT 30 dtk`, `Bridge Aktif`), dan tombol tambah grup untuk pengurus.

### 5.5 Chat
- Percakapan grup dan DM antaranggota yang diizinkan, dengan header status enkripsi E2EE & mode koneksi.
- Setiap balon pesan menampilkan: nama pengirim, isi pesan atau kartu pin lokasi, timestamp, jalur asal (`Online` / `Lokal` / `Via Bridge`), dan status (`Antre Lokal`, `Terkirim`, `Diterima`, `Dibaca`).

### 5.6 Peta Anggota
- Peta terintegrasi yang membedakan marker secara visual + label:
  - Pin **Merah + Pulse Statis**: Lokasi kejadian SOS aktif.
  - Pin **Hijau Solid**: Lokasi `Real-time` (umur <= 2 menit).
  - Pin **Amber / Putus-putus**: Lokasi `Terakhir Diketahui` (2–30 menit) — tertulis jelas menit terakhir diperbarui.
  - Pin **Abu-abu / Tersembunyi**: `Kedaluwarsa` (> 30 menit).
- Header kontrol permanen: status apakah pengguna sedang berbagi lokasi beserta tombol satu-ketuk **Hentikan Berbagi Lokasi**.

### 5.7 SOS Darurat
- **Mekanisme anti-salah-tekan:** Tombol utama SOS merah `#DC2626` memerlukan **tekan & tahan selama 2 detik** (dengan lingkaran progres konfirmasi) atau memilih kategori terlebih dahulu lalu menggeser konfirmasi (*slide to send*), kecuali fitur darurat cepat diaktifkan khusus.
- Pilihan 6 kategori jelas berikon: `Kebakaran`, `Kecelakaan`, `Kejahatan / Keamanan`, `Kondisi Medis`, `Bencana`, `Lainnya`.
- Setelah terkirim, layar berubah menjadi **Mode Penanganan SOS**: status pengiriman jujur (`Terkirim ke Server`, `Diteruskan ke Peer/Bridge Lokal`, atau `Tersimpan Lokal — Menunggu Jalur`), daftar warga/pengurus yang sudah `ACK` dan sedang menuju lokasi, serta tombol `Batalkan / Kasus Selesai`.

### 5.8 Riwayat Kejadian
- Daftar kronologis insiden SOS & perubahan status darurat, dapat difilter melalui modal filter ringkas (status penanganan, kategori darurat, rentang tanggal).
- Menampilkan detail timeline: `Triggered` -> `Acknowledged` -> `Responding` -> `Resolved` + catatan penyelesaian oleh pengurus.

### 5.9 Pengaturan Perangkat
- Menampilkan identitas perangkat terdaftar (`device_name`, `device_uuid` terpotong), status verifikasi (`Trusted`), status izin Android (*Mikrofon*, *Lokasi Presisi*, *Perangkat Terdekat / Wi-Fi Direct*, *Bluetooth*, *Pengecualian Optimasi Baterai*), dan tombol `Cabut Perangkat` bila HP akan diganti/hilang.

### 5.10 Pengaturan Bridge
- Penjelasan transparan dampak baterai dan batas privasi (bridge hanya meneruskan paket terenkripsi dan tidak bisa membaca pesan).
- Toggle partisipasi Bridge (aktif hanya jika diizinkan grup/pengurus), pilihan mode (`Online Gateway saja` vs `Dual Online + Offline Store-and-Forward`), aturan baterai (`Hanya saat mengisi daya`, `Baterai > 50%`, `Baterai > 30%`), indikator status bridge (`Aktif`, `Siaga`, `Dijeda Baterai Lemah`), dan statistik paket diteruskan tanpa isi pesan.
