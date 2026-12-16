# 05 — UI/UX Design System (Jetpack Compose + Material 3)

Desain antarmuka Rukunin Android Native mengadopsi karakter **Modern Civic Technology**: bersih, terstruktur, kontras tinggi, human-centered untuk seluruh rentang usia warga hingga pengurus RT, serta siap kondisi darurat pada modul **Rukunin Siaga**.

---

## 1. Prinsip Anti-Slop & Aksesibilitas Darurat

- **Dilarang:** gradient dekoratif dominan, *glassmorphism*, blur/translucent card berlebihan, shadow tebal/berat di setiap komponen, kartu berulang yang seragam tanpa hierarki, animasi berdenyut yang mengganggu pembacaan, dan **penggunaan ikon emoji** pada UI resmi.
- **Wajib:**
  - Gunakan garis batas tipis (`1.dp` border `#E2E8F0`) di atas permukaan putih bersih (`#FFFFFF`) di atas latar belakang `#F5F7F4`.
  - **Jangan bergantung pada warna saja:** Setiap status konektivitas (`Online`, `Wi-Fi Direct`, `Bridge`, `Offline`), status pembayaran (`Lunas`, `Menunggu Verifikasi`, `Tertunggak`), dan status darurat (`Aman`, `Butuh Bantuan`, `Terluka`) wajib menampilkan **ikon konsisten + label teks eksplisit**.
  - **Target sentuh aman:** Minimal `48.dp x 48.dp` untuk seluruh kontrol standar; tombol **Push-to-Talk (PTT)** minimal diameter `120.dp` dan tombol **SOS** minimal tinggi `64.dp` agar mudah ditekan satu tangan dalam situasi panik atau ronda malam.
  - **Tipografi uang presisi:** Semua nominal Rupiah, ID rumah, kode transaksi, dan timer durasi menggunakan `fontFeatureSettings = "tnum"` (*tabular numbers*).

---

## 2. Design Tokens — Warna (`RukuninColors`)

Seluruh warna mempertahankan identitas resmi aplikasi web Rukunin:

| Token | Hex | `Color` Kotlin | Peran Visual |
|---|---|---|---|
| `PrimaryForest` | `#173C35` | `Color(0xFF173C35)` | AppBar gelap opsional, tombol aksi primer gelap, aksen identitas utama |
| `SecondaryGreen` | `#2E765D` | `Color(0xFF2E765D)` | CTA utama (`Bayar`, `Verifikasi`, `Aktifkan PTT`), status `Aman` / `Online` |
| `SurfaceBackground` | `#F5F7F4` | `Color(0xFFF5F7F4)` | Latar belakang utama seluruh layar (`Scaffold containerColor`) |
| `SurfaceWhite` | `#FFFFFF` | `Color(0xFFFFFFFF)` | Permukaan kartu, bottom sheet, dialog, input field |
| `TextPrimary` | `#202925` | `Color(0xFF202925)` | Teks isi utama kontras tinggi & panel malam kontrol PTT |
| `TextMuted` | `#52605A` | `Color(0xFF52605A)` | Subjudul, metadata, timestamp (kontras >= 4.5:1 terhadap `#FFFFFF` & `#F5F7F4`) |
| `BorderSubtle` | `#E2E8F0` | `Color(0xFFE2E8F0)` | Border kartu `1.dp` dan divider tipis |
| `PrimaryTint` | `#E8F1EE` | `Color(0xFFE8F1EE)` | Container badge informasi / highlight status positif lembut |
| `EmergencyRed` | `#DC2626` | `Color(0xFFDC2626)` | Khusus modul **Rukunin Siaga**: Tombol SOS, banner insiden aktif, status `Terluka` |
| `EmergencyRedDark` | `#991B1B` | `Color(0xFF991B1B)` | State tekan (*pressed*) tombol SOS & status darurat tereskalasi |
| `EmergencyTint` | `#FEF2F2` | `Color(0xFFFEF2F2)` | Latar banner peringatan SOS lembut |
| `WarningAmber` | `#B45309` | `Color(0xFFB45309)` | Status pembayaran `Pending`, status `Butuh Bantuan`, mode `Wi-Fi Direct Lokal` |
| `InfoBlue` | `#1D4ED8` | `Color(0xFF1D4ED8)` | Indikator jalur `Bridge / Relay` aktif & penerimaan audio RX |

```kotlin
object RukuninColorTokens {
    val ForestGreen = Color(0xFF173C35)
    val SecondaryGreen = Color(0xFF2E765D)
    val OffWhiteBg = Color(0xFFF5F7F4)
    val PureWhite = Color(0xFFFFFFFF)
    val CharcoalText = Color(0xFF202925)
    val MutedSlate = Color(0xFF52605A)
    val HairlineBorder = Color(0xFFE2E8F0)
    val EmergencyRed = Color(0xFFDC2626)
    val EmergencyRedDark = Color(0xFF991B1B)
    val WarningAmber = Color(0xFFB45309)
    val InfoBlue = Color(0xFF1D4ED8)
}
```

---

## 3. Tipografi (`RukuninTypography`)

- **Font Utama (`Display`, `Title`, `Body`, `Label`):** `Plus Jakarta Sans` (bundled lokal di `core/designsystem/src/main/res/font/` dalam bobot `Regular 400`, `Medium 500`, `SemiBold 600`, `Bold 700` dengan lisensi **SIL Open Font License 1.1**).
- **Font Angka & Kode (`MonoNumeric`):** `JetBrains Mono` (SIL OFL 1.1) atau fitur `tnum` untuk nominal Rupiah, timer PTT, kode rumah (`Blok B-02`), serta ID insiden SOS.

| Style Token | Size / LineHeight | Weight | Penggunaan |
|---|---|---|---|
| `headlineLarge` | `24.sp` / `32.sp` | Bold (`700`) | Saldo kas utama, total tagihan, judul utama halaman |
| `titleLarge` | `20.sp` / `28.sp` | Bold (`700`) | TopAppBar, judul ringkasan dashboard |
| `titleMedium` | `16.sp` / `24.sp` | SemiBold (`600`) | Judul kartu, label kanal PTT, nama warga utama |
| `bodyLarge` | `15.sp` / `22.sp` | Regular (`400`) | Teks isi utama, pengumuman, deskripsi SOS |
| `bodyMedium` | `14.sp` / `20.sp` | Regular (`400`) | Teks daftar, detail form, chat pesan |
| `labelLarge` | `14.sp` / `20.sp` | SemiBold (`600`) | Label tombol primer/sekunder |
| `labelSmall` | `12.sp` / `16.sp` | Medium (`500`) | Timestamp, badge status, metadata koneksi |

---

## 4. Token Spasial, Radius, Stroke, Elevasi & Ukuran

| Kategori | Token | Nilai | Penggunaan |
|---|---|---|---|
| **Spacing** | `xs / sm / md / lg / xl / xxl` | `4 / 8 / 12 / 16 / 24 / 32 .dp` | Padding internal kartu `16.dp`, jarak antar seksi `16–24.dp`, margin layar horizontal `16.dp` |
| **Radius** | `xs / sm / md / lg / pill` | `6 / 8 / 12 / 16 / 999 .dp` | Input & tombol `10–12.dp`, kartu `12.dp` (bukan rounded berlebihan `28.dp`), badge `999.dp`, tombol PTT bulat penuh `CircleShape` |
| **Border** | `hairline / focus / emergency` | `1 / 2 / 2 .dp` | Menggantikan shadow pada kartu reguler |
| **Elevation** | `flat / sheet / criticalOverlay` | `0 / 2 / 6 .dp` | Kartu reguler `0.dp` + `1.dp` border; modal bottom sheet `2.dp`; banner/tombol darurat `6.dp` |
| **Icon Size** | `sm / md / lg / ptt` | `16 / 20 / 24 / 40 .dp` | Konsisten memakai **Material Symbols Rounded** (atau set vektor Lucide Compose) tanpa mencampur gaya garis tebal & tipis |
| **Component** | `ButtonHeight / TouchMin / PttOrb / SosBar` | `48 / 48 / 136 / 64 .dp` | Kepatuhan aksesibilitas sentuh & ergonomi satu tangan |

---

## 5. Komponen Standar Desain (`:core:designsystem`)

1. **`RukuninCard`:** `SurfaceWhite` dengan `RoundedCornerShape(12.dp)`, border `1.dp` `#E2E8F0`, elevasi `0.dp`.
2. **`RukuninStatusChip`:** Pil dengan kombinasi ikon vektor + label teks eksplisit + warna lembut terkontras (tidak mengandalkan warna saja).
3. **`RukuninMoneyText`:** Menampilkan nominal `"50000.00"` menjadi `Rp 50.000` dengan `tabular-nums` tanpa pembulatan float.
4. **`RukuninSkeletonBlock`:** Placeholder muatan bernuansa `#E8ECE8`–`#F1F4F0` dengan animasi halus `alpha/shimmer` ringan yang berhenti saat data siap.
5. **`SiagaConnectivityBar`:** Bar persisten di atas modul Siaga menampilkan mode nyata:
   - `Online (Server + WebSocket)` (`#2E765D`)
   - `Lokal Wi-Fi Direct (N Peer)` (`#B45309`)
   - `Bridge / Relay Aktif` (`#1D4ED8`)
   - `Terputus — Antrean Lokal (N Menunggu)` (`#DC2626`)
6. **`SiagaPttOrbButton`:** Tombol bulat `>= 136.dp` dengan feedback taktil (*haptic* getar ringan saat floor didapat/dilepas), progress ring sisa durasi bicara (`pttMaxDurationSec`), dan penguncian visual bila `CAN_NOT_PTT` atau saluran sibuk.
7. **`SiagaSosTriggerControl`:** Kontrol dua langkah atau *hold 1.5 detik* (`Tahan 1,5 detik untuk kirim SOS`) untuk mencegah pemicuan tidak sengaja di saku warga.
