# 10 — Rukunin Siaga Android Native Design

Modul **Rukunin Siaga** adalah subsistem komunikasi darurat, keselamatan warga, dan koordinasi lingkungan RT/RW dengan arsitektur terpisah di `:feature-siaga:*` dan `:data:siaga` agar dapat dikembangkan, diuji secara perangkat keras (*real-device*), dan di-hardening secara independen dari modul keuangan Core.

---

## 1. Struktur Sub-Modul & Batas Tanggung Jawab

| Modul | Tanggung Jawab | Dependensi Utama |
|---|---|---|
| `:feature-siaga:dashboard` | Ringkasan status konektivitas (`Online`/`Lokal`/`Bridge`/`Offline`), kartu status pribadi, banner SOS aktif, tombol cepat PTT & SOS. | `:domain`, `:core:designsystem` |
| `:feature-siaga:ptt` | Layar Walkie-Talkie Hold-to-Talk, pilihan grup/kanal, audio focus & binding ke `SiagaForegroundService`. | `:domain`, `:core:designsystem` |
| `:feature-siaga:sos` | Pemicuan SOS (tahan 1,5 dtk), kategori darurat, ACK, `en_route`/`on_site`, eskalasi, resolusi & riwayat insiden. | `:domain`, `:core:location` |
| `:feature-siaga:chat` | Chat grup (+ indikator status pengiriman & asal mode), lampiran koordinat/SOS, serta layar DM `[PROPOSED]` *(schema DB sudah memiliki `recipientUserId`, endpoint DM privat belum ada di `siagaRoutes.ts`)*. | `:domain`, `:core:designsystem` |
| `:feature-siaga:location` | Berbagi lokasi berbatas waktu (`timed_live` / `patrol_shift`), tombol **Hentikan Berbagi** permanen, daftar/peta lokasi warga. | `:domain`, `:core:location` |
| `:feature-siaga:status` | Pembaruan cepat status `safe` / `need_help` / `injured` / `unknown` dan pemantauan status warga satu RT. | `:domain`, `:core:designsystem` |
| `:feature-siaga:bridge` | Kontrol node Bridge/Relay, daftar peer BLE/Wi-Fi Direct terdekat, kebijakan baterai, monitor antrean store-and-forward. | `:domain`, `:core:designsystem` |
| `:feature-siaga:group` | Administrasi grup Siaga, kanal PTT, izin anggota, dan manajemen perangkat terpercaya (`siagaDevices`). | `:domain`, `:core:designsystem` |

---

## 2. Alur Pengiriman SOS Darurat (Hybrid Online, Lokal & Offline)

### 2.1 Spesifikasi Fungsional SOS
1. **Pemicuan Aman:** Tombol SOS menuntut *hold* 1,5 detik atau konfirmasi cepat 1 ketukan setelah memilih kategori (`fire`, `accident`, `crime_security`, `medical`, `disaster`, `other`) agar tidak memicu alarm palsu dari saku.
2. **Pengayaan Lokasi Otomatis:** Meminta snapshot GPS segar maks. 3 detik dari `LocationTracker` (`:core:location`):
   - Jika fix didapat < 30 detik -> `locationFreshness = "realtime"`.
   - Jika timeout / GPS lambat -> pakai posisi terakhir tersimpan -> `locationFreshness = "last_known"`.
   - Jika izin ditolak / belum pernah fix -> kirim tanpa koordinat (`latitude = null, longitude = null`, `locationFreshness = "unavailable"`). **SOS tetap dikirim!**
3. **Siklus Penanganan:** `triggered` -> `acknowledged` (`POST /sos/:id/ack`) -> `responding` -> `resolved` / `false_alarm` / `cancelled` (`POST /sos/:id/resolve`), serta eskalasi otomatis server (`siagaEscalation.ts`) atau manual (`POST /sos/:id/escalate`).
4. **Kejujuran Jalur Pengiriman:**
   - **Online:** `POST /api/v1/siaga/sos` + broadcast WebSocket `sos.created` + FCM fallback.
   - **Offline + Peer Lokal / Bridge:** Simpan ke `CachedSOS` + `PendingSyncOperation(priority=0)` dan pancarkan via Wi-Fi Direct TCP + BLE Micro-SOS Beacon (bahkan sebelum link Wi-Fi Direct stabil).
   - **Offline Tanpa Jalur Sama Sekali:** Simpan di `PendingSyncOperation` dan tampilkan banner tegas kepada pelapor: *"Internet dan tetangga terdekat tidak terdeteksi — SOS tersimpan di HP dan akan terkirim otomatis begitu sinyal atau peer ditemukan."* **Jangan pernah memberi status "SOS Terkirim" bila belum ada jalur yang menerima!**

### 2.2 Diagram Mermaid — SOS Delivery Flow

```mermaid
sequenceDiagram
    actor Warga
    participant UI as SosScreen / ViewModel
    participant LOC as ":core:location (GPS)"
    participant DB as "Room (CachedSOS & Outbox)"
    participant ARB as ConnectionArbiter
    participant NET as "Express /api/v1/siaga/sos"
    participant RAD as "BLE / Wi-Fi Direct Peer"

    Warga->>UI: Tahan tombol SOS 1,5 detik + pilih kategori
    UI->>LOC: Ambil koordinat (timeout 3 dtk)
    LOC-->>UI: GeoSnapshot (realtime / last_known / unavailable)
    UI->>DB: Simpan CachedSOS + PendingSyncOperation(priority=0, clientSosId)
    UI->>ARB: Evaluasi jalur keluar terbaik

    alt ONLINE_FULL / ONLINE_DEGRADED
        ARB->>NET: POST /api/v1/siaga/sos (idempoten clientSosId)
        NET-->>DB: Update serverId, status=triggered, synced
        NET-->>UI: Broadcast WS sos.created + FCM ke grup
        UI-->>Warga: Tampilkan "SOS Terkirim ke Server & Grup"
    else OFFLINE_P2P_LOCAL / OFFLINE_BRIDGE_AVAILABLE
        ARB->>RAD: Pancarkan BLE Micro-SOS Beacon + kirim TCP Frame via Wi-Fi Direct
        RAD-->>DB: Tandai RELAYED_P2P (tetap antre sync ke server)
        UI-->>Warga: Tampilkan "SOS Diteruskan ke N Peer Terdekat (Menunggu Internet)"
    else OFFLINE_ISOLATED
        UI-->>Warga: Tampilkan Peringatan Jujur "Belum Ada Jalur Keluar — Tersimpan Menunggu Sinyal/Peer"
    end
```

---

## 3. Chat Grup & Offline Queue

- **Idempotensi Wajib:** Setiap pesan yang diketik warga langsung diberikan `clientMessageId = UUID.randomUUID()` sebelum menyentuh jaringan maupun Room.
- **Status Pengiriman UI:**
  - `QUEUED_LOCAL` (ikon jam): tersimpan di `PendingSyncOperation`, belum keluar dari HP.
  - `SENT_P2P` (ikon sinyal lokal): sudah diterima minimal 1 peer Wi-Fi Direct/Bridge saat offline.
  - `SYNCED_SERVER` (centang 1): sukses disimpan oleh `POST /siaga/groups/:id/messages` atau `POST /siaga/sync/push`.
  - `DELIVERED` / `READ` (centang 2): diperbarui oleh `POST /siaga/messages/receipts/batch` atau WS `chat.received`.
- **Sinkronisasi Otomatis & Deduplikasi:** Begitu `NetworkCallback` mendeteksi internet pulih, `OutboxSyncCoordinator` mengirim batch maks 50 item ke `/siaga/sync/push`. `CachedMessage` menolak duplikat dengan `OnConflictStrategy.IGNORE` pada `clientMessageId`.

---

## 4. Location Sharing & Status Keselamatan

### 4.1 Location Sharing (Berbasis Izin & Kadaluarsa Eksplisit)
- Memakai `FusedLocationProviderClient` (`PRIORITY_BALANCED_POWER_ACCURACY` untuk patroli 15–30 detik; `PRIORITY_HIGH_ACCURACY` saat SOS aktif).
- Setiap sesi berbagi lokasi (`POST /siaga/location/share`) memiliki `shareMode` (`timed_live` atau `patrol_shift`), opsi presisi (`exact` atau `approximate_100m`), dan waktu `expiresAt` wajib.
- **Kontrol Penghentian:** Tombol **Hentikan Berbagi Lokasi** selalu disematkan di `SiagaLocationScreen` maupun notifikasi `SiagaForegroundService` -> memanggil `DELETE /api/v1/siaga/location/share/:id` dan langsung mematikan permintaan update lokasi GPS.
- UI selalu menandai koordinat anggota lain dengan badge teks: `Real-time`, `Terakhir Diketahui (<menit> lalu)`, atau `Kedaluwarsa`.

### 4.2 Status Keselamatan Anggota
- Panggil `PUT /api/v1/siaga/status/me` dengan `{ safetyStatus, statusNote, clientUpdatedAt, ttlHours }`.
- Saat offline, perubahan status antre di `PendingSyncOperation(priority=1)` dan dapat dipancarkan ke peer Wi-Fi Direct cluster terdekat; jika berkonflik saat sync ke server, `clientUpdatedAt` menentukan pemenang (`Last-Write-Wins`).
