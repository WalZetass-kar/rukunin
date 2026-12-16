# 15 — Testing Strategy (Unit, Integration, Compose UI & Real-Device Matrix)

Strategi pengujian Rukunin Android Native berpegang pada prinsip bahwa **keberhasilan fitur akuntansi menuntut akurasi data absolut**, sedangkan **keberhasilan Rukunin Siaga hanya dapat dibuktikan di perangkat fisik nyata** (*emulator tidak menyimulasikan radio `WifiP2pManager`, BLE advertising/GATT, maupun pembunuhan proses oleh OEM Android*).

---

## 1. Piramida Pengujian & Tooling Resmi

| Lapisan Test | Library & Runner | Lokasi | Target Cakupan Minimum |
|---|---|---|---|
| **Unit Test (JVM)** | `junit`, `mockk`, `turbine`, `kotlinx-coroutines-test` | `src/test/` di `:domain`, `:data:*`, `:feature*`, `:core:common` | `:domain` & aturan keuangan >= 90%; ViewModel & Repository >= 80% |
| **Integration Test** | OkHttp `MockWebServer`, `room-testing`, `work-testing`, `androidx.junit` | `src/test/` & `src/androidTest/` | Kontrak serializer DTO, migrasi Room/SQLCipher, outbox sync |
| **Compose UI Test** | `androidx.compose.ui:ui-test-junit4`, Hilt Testing | `src/androidTest/` di `:app` / `:feature*` | Seluruh alur inti Core & Siaga (berbasis Semantics/TestTag) |
| **Real Device Field Test** | Perangkat Fisik Multi-OEM (Android 8–15) | Lab & Uji Lapangan Lingkungan RT | **Wajib 100% lulus** sebelum Fase 5, 6, dan rilis Produksi |

---

## 2. Cakupan Detail Unit Test (`src/test/`)

1. **Use Case & Business Validation (`:domain`):**
   - Konversi string desimal Rupiah (`"50000.00"`) dan penjagaan total alokasi pembayaran == nominal pembayaran (*tanpa floating-point error*).
   - Validasi ukuran & tipe bukti pembayaran QRIS/Transfer (`<= 750 KB` sebelum submit).
   - Penegakan hak akses role (`resident` dilarang memicu `verifyPayment`, `listener_only` atau `isMutedByAdmin = true` dilarang memanggil `requestFloor`).
2. **Repository & Synchronization (`:data:*`, `:data:repository`):**
   - Kebijakan konflik: `Server-Wins` untuk tagihan/pembayaran/kas vs `LWW clientUpdatedAt` untuk `CachedMemberStatus` vs deduplikasi idempoten `clientMessageId` & `clientSosId`.
   - Prioritas antrean `PendingSyncOperation`: SOS (`priority = 0`) selalu disinkronkan sebelum chat (`priority = 2`) dan relay (`priority = 3`).
   - Transisi `ConnectionArbiter` di berbagai kombinasi internet valid, WebSocket putus, dan ketersediaan peer lokal.
3. **ViewModel & UDF (`:feature:*`, `:feature-siaga:*`):**
   - Uji `StateFlow<UiState>` dan `Channel<UiEffect>` menggunakan **Turbine** (`awaitItem()`) pada skenario sukses, HTTP 401/403, validasi lokal gagal, dan timeout.

---

## 3. Cakupan Integration Test

| Area Uji | Mekanisme Pengujian | Kriteria Lulus |
|---|---|---|
| **Kontrak API REST & WS** | `MockWebServer` memutar ulang payload JSON **nyata** (`camelCase` dari `routes.ts`/`siagaRoutes.ts` & `snake_case` dari `siagaWs.ts`). | Zero serialization exception, mapping header `Authorization`, `X-Tenant-Id`, dan `Idempotency-Key` akurat. |
| **Room & Migrasi DB** | `MigrationTestHelper` (`room-testing`) + uji inisialisasi SQLCipher dengan kunci Android Keystore/mock wrapper. | Seluruh migrasi versi skema mempertahankan `PendingSyncOperation` yang belum terkirim tanpa kehilangan data; isolasi `WHERE tenantId = ...` terverifikasi. |
| **Authentication & Multi-Tenant** | Simulasi login lokal -> `/auth/me` multi-tenant -> switch tenant `X-Tenant-Id`. | Cache RT sebelumnya tidak tercampur saat berpindah RT aktif. |
| **Payment & Idempotency** | Simulasi jaringan timeout saat `POST /resident/payments` diikuti retry menggunakan `Idempotency-Key` yang sama. | Server menerima 1 entri saja (`deduplicated = true` tidak menimbulkan error di UI). |
| **Offline Queue & Reconnection** | `WorkManagerTestInitHelper` + transisi `ConnectivityManager` palsu -> `/siaga/sync/push` batch <= 50 item. | Seluruh antrean `PENDING` berubah ke `SYNCED` secara berurutan sesuai prioritas setelah online kembali. |

---

## 4. Cakupan Compose UI Test (`ui-test-junit4`)

Setiap layar kritis diuji pada konfigurasi portrait standar dan layar kecil (`360dp`) dengan font scale `1.3x` (aksesibilitas warga lansia):
1. **Login & Demo Auth:** Validasi input kosong, error `INVALID_CREDENTIALS`, transisi ke dashboard sesuai role.
2. **Dashboard (Warga vs Pengurus vs Bendahara):** Kartu sesuai hak akses tampil tanpa duplikasi tombol navigasi.
3. **Tagihan & Pembayaran:** Pilih tagihan -> tampil gambar QRIS RT -> lampirkan bukti mock -> tombol Kirim menampilkan status *"Menunggu Verifikasi Bendahara"* (bukan *"Lunas"*!).
4. **Siaga Dashboard & SOS:** Tahan kontrol SOS 1,5 detik -> dialog konfirmasi/pengiriman -> verifikasi badge kejujuran jalur saat mode offline terisolasi.
5. **PTT Walkie-Talkie:** Tekan-dan-tahan tombol bulat PTT -> tampil timer bicara -> simulasi `ptt.denied (CHANNEL_BUSY)` menampilkan nama pembicara yang sedang aktif -> simulasi `isMutedByAdmin` mengunci tombol.

---

## 5. Real Device Test Matrix (Wajib Lulus di Perangkat Nyata)

> **Larangan Keras:** Simulator/Emulator **tidak pernah cukup** untuk menyatakan modul PTT Offline, Wi-Fi Direct, maupun Bridge Relay siap pakai.

| No | Skenario Uji Perangkat Fisik | Konfigurasi Hardware Minimal | Kriteria Penerimaan Nyata |
|---|---|---|---|
| **RD-01** | **PTT Offline 2 HP via Wi-Fi Direct** | 2 HP Android fisik berbeda OEM, Mode Pesawat ON + Wi-Fi & Bluetooth ON (tanpa internet). | Discovery <= 10 detik, handshake `OfflineMembershipTicket` sukses, suara Opus dua arah half-duplex jernih jarak 15–30 m dengan latensi < 350 ms. |
| **RD-02** | **Bridge Relay Prototipe 3 HP** | 3 HP (`A -> B -> C`) dipisah jarak/ruangan sehingga `A` tidak melihat `C`; `A` dan `C` offline total. | `A` memicu SOS offline -> diterima `B` (`hop=1`) -> `B` berpindah mendekati `C` -> `C` menerima SOS terverifikasi beserta `hop=2`; saat `A` & `B` bertemu ulang tidak muncul duplikasi. |
| **RD-03** | **Online Gateway Bridge** | 2 HP (`A` offline total, `B` punya data seluler & Wi-Fi Direct ON). | SOS dari `A` masuk ke `B` via radio lokal lalu terunggah oleh `B` ke backend Rukunin dan memicu notifikasi FCM di HP `D` yang berada di tempat jauh. |
| **RD-04** | **Putus Sinyal Mendadak Saat Sesi Aktif** | 1 HP sedang menahan tombol PTT online lalu Wi-Fi/Data dimatikan di tengah bicara. | Mikrofon segera dilepas tanpa crash, `ConnectionArbiter` turun ke `OFFLINE_P2P_LOCAL` atau `OFFLINE_ISOLATED` dalam < 3 detik. |
| **RD-05** | **Background & Doze Mode** | HP dikunci layar 15 menit (Doze) pada mode standar vs mode Ronda FGS. | Mode standar tetap bangun & berbunyi saat menerima FCM SOS; mode Ronda FGS menjaga sesi lokasi/PTT tanpa dihentikan OS sebelum batas wajar. |
| **RD-06** | **OS Kill Process Recovery** | Paksa tutup dari *Recents* / simulasi low-memory kill oleh Android saat ada 5 pesan & 1 SOS di outbox. | Setelah dibuka ulang (atau WorkManager terpicu), seluruh item di SQLCipher `PendingSyncOperation` utuh dan terkirim saat internet tersedia. |
| **RD-07** | **Perangkat Low-Spec & Multi-OS** | Minimal Android 8.1/10 (RAM 2–3 GB) + Android 13 + Android 14/15 (Xiaomi/OPPO/Samsung). | UI bebas lag/OOM, dialog permission kontekstual API 33/34/35 tidak melempar `SecurityException`, kompresi gambar bukti QRIS tidak menyebabkan OOM. |
