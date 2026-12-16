# 08 — PWA and Offline Strategy

## 1. Tujuan PWA

Rukunin dapat dipasang dari browser ke layar utama ponsel tanpa membuat aplikasi Android/iOS native terpisah pada tahap awal.

PWA memberikan:
- ikon dan nama aplikasi di home screen;
- tampilan standalone pada browser/perangkat yang mendukung;
- cache untuk aset dan halaman yang aman;
- pengalaman responsif;
- dukungan notifikasi pada browser/platform yang kompatibel.

Kemampuan instalasi dan push notification berbeda antar browser dan sistem operasi. Jangan menjanjikan semua fitur identik dengan aplikasi native.

## 2. Implementasi

- Web App Manifest.
- Ikon minimal 192x192 dan 512x512.
- Service worker.
- HTTPS wajib untuk service worker.
- Cache static assets dan halaman shell.
- Strategi cache API harus selektif.
- Update service worker dengan mekanisme yang tidak membuat pengguna terjebak versi lama.

## 3. Strategi cache

| Jenis data | Strategi |
|---|---|
| JS/CSS/font/icon | Cache-first dengan versioning |
| Halaman shell | Network-first atau precache |
| Pengumuman publik | Network-first dengan cache fallback |
| Tagihan pribadi | Network-first; cache lokal harus diperlakukan sensitif |
| Data keuangan | Jangan cache secara luas di perangkat bersama |
| Mutasi pembayaran | Jangan dianggap berhasil saat offline |

## 4. Offline behavior

MVP sebaiknya hanya menyediakan offline read terbatas untuk aset aplikasi dan informasi non-sensitif yang memang aman.

Jangan menyimpan pembayaran offline lalu menganggapnya final. Jika kelak ada antrean input offline:
- tampilkan status “menunggu sinkronisasi”;
- gunakan idempotency key;
- tampilkan konflik sinkronisasi;
- jangan mengubah saldo sampai server mengonfirmasi;
- sediakan cara membatalkan draft lokal.

## 5. Push notification

Tahap berikutnya:
- Web Push API;
- permission diminta setelah pengguna memahami manfaatnya;
- notifikasi tagihan jatuh tempo, pembayaran terverifikasi, dan pengumuman;
- jangan kirim detail finansial sensitif pada preview notifikasi layar kunci.

## 6. Kriteria uji

- PWA dapat dipasang pada browser yang didukung.
- Ikon dan nama benar.
- Navigasi dasar tetap terbuka saat koneksi terputus.
- Data sensitif tidak bocor melalui cache.
- Pembayaran tidak dapat ditandai lunas hanya karena aksi lokal.
- Update aplikasi dapat diterapkan dengan aman.
