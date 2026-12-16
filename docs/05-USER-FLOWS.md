# 05 — User Flows

## 1. Alur Inti Rukunin Core (Dipertahankan)

### 1.1 Onboarding RT & Pendaftaran Warga
1. Pengurus membuka Rukunin Web/Android, mendaftarkan akun (`POST /api/v1/auth/register-admin`), mengisi profil RT, dan tenant terbentuk.
2. Pengurus mengatur kas dan jenis iuran, menambah data rumah tangga dan warga.
3. Pengurus membuat tautan/kode/QR undangan (`POST /api/v1/invitations`) — database hanya menyimpan `token_hash`.
4. Warga memindai QR / membuka tautan, mendaftarkan akun, mengirim `join_requests`, dan disetujui pengurus (`POST /api/v1/join-requests/{id}/approve`) tanpa pernah memilih `tenant_id` manual.
5. Setelah membership berstatus `active`, akun otomatis terikat ke RT yang sama baik untuk modul keuangan maupun Rukunin Siaga.

### 1.2 Tagihan, Pembayaran & Pengeluaran
- Bendahara membuat tagihan per periode (`POST /api/v1/invoices/generate`) dengan proteksi anti-duplikasi.
- Pembayaran manual dicatat (`pending` -> `verified`), lalu backend memperbarui `invoices.paid_amount` dan menulis `ledger_entries` dalam satu database transaction.
- Pengeluaran mengikuti alur `draft` -> `pending_approval` (jika melampaui `expense_approval_threshold`) -> `approved` -> `posted` ke ledger.
- Warga tanpa smartphone tetap dapat didata dan dicatat pembayarannya secara manual oleh pengurus.

---

## 2. Alur Pengguna Rukunin Siaga

### 2.1 Aktivasi Perangkat & Bergabung ke Grup Siaga
1. Warga/petugas membuka tab **Siaga** di aplikasi Android Rukunin (atau dashboard Web untuk manajemen).
2. Aplikasi membuat pasangan kunci X25519 + Ed25519 di **Android Keystore** dan mendaftarkan perangkat melalui `POST /api/v1/siaga/devices/register`.
3. Server memverifikasi tanda tangan challenge (`POST /api/v1/siaga/devices/verify`) dan menerbitkan *Offline Membership Ticket* ber-TTL (mis. 7 hari) + mengunduh kunci grup (`local_group_keys`) ke SQLCipher lokal.
4. Pengurus (`rt_chair` / `group_admin`) menambahkan warga ke grup khusus seperti *Tim Ronda Malam* atau mempertahankan keanggotaan di grup default RT.

---

### 2.2 Alur Push-to-Talk (PTT) Walkie-Talkie Hybrid

```mermaid
flowchart TD
    U[Pengguna Tekan & Tahan Tombol PTT] --> PERM{Cek Izin Mic & Hak Bicara Grup}
    PERM -->|Ditolak / Dimute| DENY[Tampilkan Alasan Penolakan]
    PERM -->|Diizinkan| PATH{Cek Jalur Aktif}
    PATH -->|Online Stabil| ON["Kirim WS ptt.request -> Redis Floor Lock\nTerima ptt.granted + SFU Audio Stream"]
    PATH -->|Offline + Peer Wi-Fi Direct| OFF["Klaim Local Floor Token (TCP Control)\nKirim Frame Opus via UDP Lokal"]
    PATH -->|Tidak Ada Jalur| NO[Tampilkan Indikator Offline Tanpa Peer]
    ON --> TX[Audio Mengalir + Timer Max Durasi]
    OFF --> TX
    TX -->|Tombol Dilepas / Timeout / Preempt SOS| STOP["Lepas Floor Lock -> Kirim ptt.stopped\nCatat Metadata ke siaga_ptt_sessions"]
```

---

### 2.3 Alur SOS Darurat (Online, Offline & Eskalasi)

```mermaid
sequenceDiagram
    actor W as Warga (Pelapor)
    participant APP as Android Rukunin Siaga
    participant PEER as Peer / Bridge Terdekat
    participant SRV as FastAPI Backend + Worker
    actor P as Pengurus / Koordinator / Warga

    W->>APP: Tahan Tombol SOS 2 Detik + Pilih Kategori (mis. Kebakaran)
    APP->>APP: Ambil GPS Terakhir + Simpan di local_sos_cache
    alt Online Tersedia
        APP->>SRV: POST /api/v1/siaga/sos + WS sos.created
        SRV-->>P: Push FCM High Priority + WS sos.created
        APP-->>W: Status: "SOS Terkirim ke Server & Grup"
    else Offline + Peer Wi-Fi Direct / BLE Tersedia
        APP->>PEER: Broadcast SOS Lokal + Relay Envelope (TTL, hop=0)
        PEER-->>APP: Local Relay Receipt
        APP-->>W: Status: "SOS Diteruskan ke Peer/Bridge Terdekat"
        opt Peer/Bridge Punya Seluler
            PEER->>SRV: POST /api/v1/siaga/relay/upload
            SRV-->>P: Broadcast SOS ke Anggota & Pengurus
        end
    else Tidak Ada Jalur Sama Sekali
        APP-->>W: Peringatan Jujur: "Tersimpan Lokal — Belum Ada Koneksi/Peer"
    end
    P->>SRV: POST /api/v1/siaga/sos/{id}/ack & /respond
    SRV-->>W: Tampilkan Responden + ETA
    Note over SRV,P: Jika belum ada ACK dalam sos_escalation_sec -> Worker kirim sos.escalated
```

---

### 2.4 Alur Chat & Sinkronisasi Store-and-Forward
1. Pengguna menulis pesan atau melampirkan pin lokasi di Chat Grup / DM berizin.
2. Aplikasi membungkus payload dengan `client_message_id` (UUID v4), mengenkripsi dengan kunci grup (E2EE), dan menyimpannya ke `local_messages_cache` + `local_outbox_queue` dengan status `queued`.
3. Jika online: kirim melalui WebSocket `chat.message` / REST `POST /api/v1/siaga/groups/{id}/messages` -> status berubah menjadi `sent` -> `delivered` -> `read`.
4. Jika offline: kirim ke peer Wi-Fi Direct terdekat bila ada (peer menyimpan dan meneruskan bila diizinkan sebagai bridge); jika tidak ada peer, pesan tetap bertahan di `local_outbox_queue`.
5. Saat internet kembali, **WorkManager** mengeksekusi `POST /api/v1/siaga/sync/push` dan `GET /api/v1/siaga/sync/pull`; server melakukan deduplikasi menggunakan `(tenant_id, sender_device_id, client_message_id)`.

---

### 2.5 Alur Berbagi Lokasi & Status Keselamatan Warga
1. **Location Sharing:**
   - Warga memilih durasi berbagi (`15 menit`, `1 jam`, `Shift Ronda 4 jam`, atau `Hanya saat SOS`).
   - Aplikasi memicu `POST /api/v1/siaga/location/share`, lalu mengirim update berkala (hemat baterai: setiap 15–30 detik atau perpindahan > 20 m) ke `POST /api/v1/siaga/location/updates`.
   - Pengguna dapat menekan **Berhenti Berbagi** kapan saja (`DELETE /api/v1/siaga/location/share/{id}`).
   - Peta selalu menampilkan badge teks kesegaran: `Real-time`, `Terakhir diketahui (X menit lalu)`, atau `Kedaluwarsa`.
2. **Status Keselamatan Warga:**
   - Warga menekan status di Dashboard Siaga (`Aman`, `Butuh Bantuan`, `Terluka`, atau reset dari status darurat kembali ke `Aman`).
   - Jika memilih `Butuh Bantuan` atau `Terluka`, aplikasi menampilkan konfirmasi apakah ingin sekalian memicu SOS, lalu mengirim `PUT /api/v1/siaga/status/me`.
   - Status memiliki `expires_at` (mis. 12–24 jam pada status kondisi darurat/latihan); setelah lewat, status ditandai kedaluwarsa agar pengurus tidak mengira status kemarin adalah kondisi saat ini.

---

### 2.6 Alur Pengurus Mengelola Rukunin Siaga
1. Ketua RT / admin grup masuk ke menu **Siaga -> Pengaturan & Tata Kelola** (di Web Dashboard atau Android).
2. Pengurus dapat membuat grup baru (mis. *Ronda Blok A–C*), menambahkan warga, mengubah `group_role`, membatasi hak bicara (`is_muted_by_admin`), mengatur durasi maksimal PTT (`ptt_max_duration_sec`), menyetujui node Bridge, serta melihat riwayat insiden SOS dan audit log Siaga.
3. Tidak ada laporan keuangan atau mutasi kas yang tercampur di halaman tata kelola Siaga.
