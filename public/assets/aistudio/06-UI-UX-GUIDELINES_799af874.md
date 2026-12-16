# 06 — UI/UX Guidelines

## 1. Arah visual

**Modern Civic SaaS — Clean, Trustworthy, Minimalist.**

Rukunin harus terasa seperti perangkat administrasi yang dapat dipercaya: rapi, mudah dipahami, tidak ramai, dan nyaman digunakan oleh pengurus dengan tingkat literasi digital yang beragam.

Hindari:
- Gradient dekoratif yang dominan.
- Glassmorphism berlebihan.
- Shadow tebal pada setiap kartu.
- Terlalu banyak badge dan pill.
- Dashboard penuh grafik yang tidak membantu keputusan.
- Teks terlalu kecil dan kontras rendah.
- Ilustrasi generik yang tidak punya fungsi.

## 2. Brand

Nama: **Rukunin**  
Tagline: **Lingkungan Tertata, Warga Sejahtera.**

Logo:
- Simbol rumah dan warga sebagai identitas inti.
- Sediakan versi simbol saja, horizontal, monochrome, dan dark background.
- Logo produksi sebaiknya berupa SVG yang bersih dan konsisten.
- Jangan memakai gambar mockup sebagai file logo final.

## 3. Warna

| Token | Hex | Penggunaan |
|---|---|---|
| Forest | `#173C35` | Warna utama, sidebar, header |
| Green | `#2E765D` | Aksi utama, status positif |
| Lime | `#4CAF50` | Aksen terbatas |
| Surface | `#F5F7F4` | Latar halaman |
| White | `#FFFFFF` | Permukaan kartu |
| Text | `#1F2937` | Teks utama |
| Muted | `#64748B` | Teks sekunder |
| Border | `#E2E8F0` | Garis pemisah |
| Danger | `#DC2626` | Error/pengeluaran |
| Warning | `#D97706` | Peringatan |

Jangan menggunakan warna saja untuk menyampaikan status; sertakan teks atau ikon yang jelas.

## 4. Tipografi

- Font utama: Plus Jakarta Sans.
- Fallback: system sans-serif.
- Heading jelas dengan skala konsisten.
- Body minimal 14–16 px pada desktop dan mobile.
- Angka keuangan gunakan tabular numerals bila tersedia.

## 5. Navigasi desktop pengurus

Sidebar:
- Dashboard
- Warga & Rumah
- Tagihan
- Pembayaran
- Kas & Transaksi
- Laporan
- Pengumuman
- Pengaturan

Menu SaaS platform admin terpisah dari dashboard tenant.

## 6. Dashboard pengurus

Prioritaskan informasi:
1. Saldo total dan saldo per akun kas.
2. Pemasukan periode berjalan.
3. Pengeluaran periode berjalan.
4. Tagihan lunas dan tunggakan.
5. Transaksi terbaru.
6. Grafik arus kas jika membantu membaca tren.

Hindari menampilkan data palsu di dashboard. Empty state harus memberi tindakan berikutnya, misalnya “Tambahkan rumah pertama”.

## 7. Navigasi mobile warga

Bottom navigation yang disarankan:
- Beranda
- Tagihan
- Riwayat
- Pengumuman
- Profil

Untuk petugas/bendahara, tampilkan navigasi sesuai permission dan prioritaskan aksi pencatatan cepat.

## 8. Form dan tabel

- Label form selalu terlihat; jangan hanya mengandalkan placeholder.
- Tampilkan validasi dekat field yang bermasalah.
- Konfirmasi untuk aksi berisiko.
- Gunakan tabel dengan pagination, pencarian, dan filter.
- Pada mobile, ubah tabel menjadi list/card ringkas.
- Tampilkan status dengan teks yang eksplisit.

## 9. Responsivitas dan aksesibilitas

- Mobile-first.
- Target area sentuh sekitar 44x44 px.
- Kontras teks memenuhi WCAG AA sebagai baseline.
- Form dapat digunakan dengan keyboard.
- Jangan mengandalkan hover untuk fungsi penting.
- Uji pada layar Android kecil dan desktop umum.

## 10. Komponen utama

- `AppShell`
- `Sidebar`
- `MobileBottomNav`
- `PageHeader`
- `StatCard`
- `DataTable`
- `FilterBar`
- `StatusLabel`
- `MoneyDisplay`
- `EmptyState`
- `ConfirmDialog`
- `FormField`
- `DateRangePicker`
- `FileUpload`
