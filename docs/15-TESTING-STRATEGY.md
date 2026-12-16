# 15 — Testing Strategy & Field Verification Plan

## 1. Prinsip Pengujian Rukunin Siaga

> **Aturan Emas:** Fitur komunikasi lokal (**Wi-Fi Direct, BLE Discovery, PTT Offline, Bridge/Relay, dan Hybrid Path Switching**) **tidak boleh** ditandai selesai apabila baru lulus pada unit test atau emulator/mock transport. Wajib terdapat bukti pengujian pada **perangkat Android fisik nyata** dengan kondisi lapangan (halangan tembok, mode pesawat, pergantian jaringan, dan baterai terbatas).

---

## 2. Piramida & Kategori Pengujian

| Lapisan Pengujian | Alat / Framework | Cakupan Utama |
|---|---|---|
| **1. Unit Testing** | `pytest` (Backend), `JUnit5 + MockK + Turbine` (Android), `Vitest` (Web) | Floor control Redis logic, deduplikasi `client_message_id`, E2EE crypto & Ed25519 signature verifier, anti-loop relay (`visited_device_hashes`, `hop_count`), state machine SOS, freshness lokasi (`realtime`/`last_known`/`expired`). |
| **2. Integration Testing** | `pytest` + Testcontainers (`PostgreSQL` + `Redis`) + Android Instrumentation (`Room` SQLCipher) | Transaksi SQL + RLS tenant isolation, migrasi Alembic, batch `/sync/push` & `/sync/pull`, SQLCipher database encryption & recovery. |
| **3. API & WebSocket Testing** | `httpx` AsyncClient + `websockets` test harness | Validasi Pydantic semua endpoint `/api/v1/siaga/*`, rate limiting (login, trigger SOS, relay upload), handshake WS & event `ptt.*`, `sos.*`, `chat.*`, `bridge.*`. |
| **4. Android Device Testing (Fisik)** | Minimal 3–4 HP Android berbeda OEM & OS (mis. Android 10, 12, 14, 15; Samsung, Xiaomi/Redmi, Oppo/Vivo) | Perizinan runtime Android 13–15 (`NEARBY_WIFI_DEVICES`, `RECORD_AUDIO`, `FOREGROUND_SERVICE`), stability saat layar mati, koeksistensi Wi-Fi Direct + Seluler 4G. |
| **5. Network & Offline Testing** | Airplane Mode, Wi-Fi Router mati, Traffic Shaper (`tc` / Android Network Link Conditioner) | Packet loss 5–15% pada Opus PTT, latensi jaringan lambat 3G, putus-sambung koneksi saat transmisi PTT berjalan. |
| **6. Multi-Device & Bridge Testing** | Setup lapangan fisik 3+ perangkat (Jarak 15m, 40m, terhalang bangunan/tembok) | Pembentukan cluster Wi-Fi Direct tanpa internet, PTT bergantian, transfer relay `A -> B -> C` & `A -> B -> Cloud`. |
| **7. Battery Testing** | Android `BatteryHistorian` / `dumpsys batterystats` + uji lapangan 8 jam | Pengukuran konsumsi daya saat: (a) Siaga BLE idle, (b) Wi-Fi Direct cluster aktif, (c) Bridge Node aktif dengan threshold baterai 30%. |
| **8. Security Testing** | Automated IDOR/Cross-Tenant suite + `frida` / packet capture lokal (`tcpdump`/`Wireshark`) | Uji akses lintas RT, pemalsuan signature relay, replay envelope kedaluwarsa, sniffing UDP/TCP Wi-Fi Direct untuk memastikan payload terenkripsi. |
| **9. Load Testing** | `Locust` / `k6` untuk WS & REST + LiveKit Load Tester | Simulasi 1 RT (100 warga concurrent WS), 10 SOS serentak, 200 pesan/menit, dan 50 listener dalam 1 room SFU. |

---

## 3. Matriks 10 Skenario Uji Nyata Wajib (Acceptance Scenarios)

Setiap skenario di bawah ini wajib dieksekusi pada **perangkat Android fisik** sebelum rilis pilot RT/RW:

| No | Skenario Uji Nyata | Kondisi Lingkungan Uji | Langkah Pengujian | Hasil yang Diharapkan & Bukti Wajib |
|---|---|---|---|---|
| **TC-01** | **Dua HP terhubung melalui Wi-Fi Direct tanpa internet** | HP A & HP B dalam Mode Pesawat (Wi-Fi + Bluetooth ON, Data Seluler OFF) | Aktifkan Mode Siaga Offline -> Discovery BLE menemukan peer -> Bentuk Wi-Fi Direct Group -> Mutual Auth Ticket | Status kedua HP menunjukkan terhubung lokal (`1 peer lokal`); handshake selesai `< 8 dtk`; perangkat RT berbeda ditolak. |
| **TC-02** | **Dua HP melakukan PTT offline bergantian** | HP A & HP B terhubung Wi-Fi Direct (tanpa internet) | A tahan tombol PTT 5 dtk sambil bicara -> B coba menekan PTT saat A bicara -> A lepas -> B tahan PTT 5 dtk | Audio A terdengar jernih di B (`latensi < 250 ms`); permintaan B ditolak sementara dengan info *"A sedang berbicara"*; giliran B berhasil setelah A melepas. |
| **TC-03** | **Anggota mengirim SOS tanpa internet** | (a) HP A offline dengan peer B terdekat; (b) HP A offline total tanpa peer sama sekali | (a) Tahan SOS 2 dtk + pilih `Kebakaran`; (b) Matikan semua peer lalu tahan SOS 2 dtk | (a) HP B berbunyi alarm SOS lokal dalam `< 3 dtk` + tampil di `local_sos_cache`; (b) HP A menampilkan peringatan jujur **"Tersimpan Lokal — Belum Ada Jalur/Peer"**. |
| **TC-04** | **Pesan tersimpan saat perangkat tujuan offline** | HP A online/offline, HP C mati / Airplane Mode total | HP A kirim 3 pesan chat ke grup -> Matikan aplikasi A lalu buka kembali -> Cek database lokal & server | Pesan tetap ada di `local_messages_cache` & server (`siaga_sync_queue` untuk C berstatus `pending`); tidak hilang saat app restart. |
| **TC-05** | **Pesan terkirim setelah perangkat kembali terhubung** | Lanjutan TC-04; nyalakan kembali data seluler di HP C | Buka Rukunin di HP C atau tunggu FCM + `WorkManager` | HP C menerima seluruh 3 pesan tepat satu kali (tanpa duplikat), receipt berubah ke `delivered` / `read`. |
| **TC-06** | **Tiga perangkat berkomunikasi melalui Bridge** | HP A di ujung lorong (jauh dari C & tanpa internet), HP B di tengah (Bridge aktif), HP C di Pos Ronda (di luar jangkauan A) | A kirim SOS/Chat -> B menerima lewat Wi-Fi Direct/BLE (`hop=1`) -> B bergerak/terhubung ke C atau mengunggah via 4G B (`Online Gateway`) | C menerima SOS/Chat dari A dengan label *"Melalui Bridge"*, `hop_count = 1`, dan **HP B tidak dapat membaca plaintext** jika B berada di luar grup DM/kunci terkait. |
| **TC-07** | **Perangkat relay terputus saat meneruskan pesan** | Lanjutan TC-06; paksa matikan Wi-Fi / tutup paksa app HP B di tengah transmisi | A mulai mengirim amplop ke B, lalu Wi-Fi B dimatikan sebelum `RELAY_HANDOFF_ACK` selesai; ulangi dengan mematikan B *setelah* `RELAY_HANDOFF_ACK` | Jika putus sebelum ACK: amplop tetap ada di `local_outbox_queue` HP A untuk dicoba ulang. Jika putus setelah ACK: B menyimpannya di SQLCipher `local_relay_buffer` dan tetap meneruskannya saat B hidup/terhubung lagi. |
| **TC-08** | **Perpindahan dari Wi-Fi Direct ke Internet (Offline -> Online)** | HP A & B berinteraksi di Wi-Fi Direct (chat + 1 SOS lokal), lalu Data Seluler 4G HP A diaktifkan | Biarkan `ConnectionArbiter` mendeteksi internet baru | UI beralih mulus ke status `Online (Server + SFU)`; chat & SOS lokal otomatis tersinkronisasi ke `POST /sync/push`; deduplikasi mencegah entri kembar bila B juga ikut sync. |
| **TC-09** | **Perpindahan dari Internet ke Mode Offline (Online -> Offline)** | HP A sedang berada di layar Walkie-Talkie mode Online, lalu matikan Wi-Fi router & Data Seluler | Simulasikan saat idle maupun saat sedang menahan PTT selama 3 dtk | Saat PTT aktif lalu internet putus: transmisi berhenti bersih dengan notifikasi putus, lalu indikator jalur langsung beralih ke `Offline / Wi-Fi Direct` dalam `< 5 dtk` tanpa crash. |
| **TC-10** | **Pengguna tidak berwenang mencoba masuk ke grup RT lain** | User X (anggota aktif **RT 01**) mencoba mengakses grup **RT 02** secara online (REST/WS) dan secara offline (Wi-Fi Direct) | (a) Panggil `GET /api/v1/siaga/groups/{rt02_group_id}/messages` & join WS; (b) Coba handshake Wi-Fi Direct ke HP warga RT 02 | (a) Server mengembalikan `403 FORBIDDEN` & menolak langganan WS; (b) Handshake Wi-Fi Direct lokal menolak *Offline Membership Ticket* karena ketidakcocokan `tenant_id`. |

---

## 4. Kriteria Lulus (Release Gate)

- **Gate Phase 2 (Online):** 100% lulus unit/API/security tests + Load Test 100 pengguna concurrent tanpa error.
- **Gate Phase 3–5 (Offline & Bridge):** Wajib melampirkan log & rekaman hasil uji fisik **TC-01 s.d. TC-10** pada minimal 3 model HP Android berbeda (termasuk HP RAM 3–4 GB kelas menengah-bawah yang umum dipakai warga).
- **Gate Baterai:** Konsumsi baterai mode Siaga BLE standby selama 8 jam `<= 6%` pada perangkat uji standar sebelum rilis ke warga umum.
