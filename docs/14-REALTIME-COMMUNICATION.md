# 14 — Realtime Communication Architecture (Online & Hybrid)

## 1. Pemisahan Jalur Control/Data vs Media Audio

Pada komunikasi real-time online maupun hybrid, Rukunin Siaga memisahkan **jalur signaling/teks** dari **jalur media suara PTT**:

1. **Control, Chat, SOS & Presence Plane:** `WSS /api/v1/siaga/ws` (FastAPI WebSocket Gateway + Redis Pub/Sub).
2. **Online Audio Media Plane:** **WebRTC SFU (LiveKit Server / mediasoup)** + **STUN/TURN (`coturn`)** menggunakan UDP/DTLS-SRTP + Opus.

---

## 2. Evaluasi Teknologi Audio Online (P2P vs SFU vs WebSocket + STUN/TURN)

| Pendekatan | Cara Kerja | Kelebihan | Kekurangan & Risiko | Rekomendasi untuk Rukunin Siaga |
|---|---|---|---|---|
| **Raw WebSocket Audio** | Client mengirim potongan PCM/Opus via pesan binary/base64 WebSocket ke FastAPI lalu di-broadcast | Hanya perlu 1 port HTTPS/WSS (mudah tembus firewall) | TCP *Head-of-Line Blocking* merusak kualitas suara saat packet loss seluler 3G/4G; membebani worker Python FastAPI untuk fanout media | **DITOLAK** sebagai media utama PTT. |
| **WebRTC P2P Mesh** | Setiap HP membuka koneksi PeerConnection langsung ke setiap anggota lain | Tanpa server media SFU; latensi rendah untuk 2 orang | Untuk grup RT berisi 20–50 anggota, HP pembicara harus mengunggah N-1 stream audio simultan -> kuota & CPU/baterai habis serta gagal di NAT simetris | **TIDAK COCOK** untuk PTT grup RT; hanya relevan untuk panggilan 1-on-1 terpisah. |
| **WebRTC SFU (`LiveKit` / `mediasoup`)** | Pembicara mengunggah **1 stream Opus** ke SFU; SFU meneruskan ke seluruh subscriber grup yang berhak | Skala mudah hingga 100+ pendengar per grup; mendukung server-side mute/kick & floor control; adaptif terhadap jaringan seluler | Membutuhkan node server media SFU terpisah + STUN/TURN | **DIREKOMENDASIKAN** sebagai standar PTT Online Rukunin Siaga. |

### Peran & Konsekuensi Biaya Infrastruktur STUN / TURN
- **STUN Server:** Ringan, tanpa biaya bandwidth media besar; membantu HP menemukan IP/port publik pada NAT standar (`~80–85%` jaringan rumah/seluler).
- **TURN Server (`coturn`):** Menjadi **media relay fallback** ketika warga berada di belakang Symmetric NAT operator seluler atau firewall kantor/kampus (`~15–20%` koneksi).
  - **Konsekuensi Biaya:** Seluruh traffic suara pengguna yang masuk jalur TURN melewati bandwidth server `coturn`.
  - **Mitigasi Biaya:** Karena Rukunin PTT menggunakan **Opus 16–20 kbps mono half-duplex** (hanya 1 orang bicara dalam satu waktu, bukan video call terus-menerus!), kebutuhan bandwidth per grup aktif 50 orang hanya sekitar `20 kbps uplink + (50 * 20 kbps) = ~1 Mbps` saat ada yang bicara (`0 kbps` saat hening!). Ini sangat terjangkau bahkan pada 1 VPS `coturn + LiveKit` berkapasitas 2–4 vCPU untuk puluhan RT aktif secara bersamaan.

---

## 3. Protokol Floor Control PTT Online (Berbasis Redis)

Untuk mencegah tabrakan suara (*double-talk*) saat beberapa warga menekan PTT bersamaan:

```mermaid
sequenceDiagram
    participant U1 as Warga A
    participant U2 as Warga B
    participant WS as FastAPI WebSocket
    participant R as Redis Lock

    U1->>WS: ptt.request (channel_id, priority="normal")
    WS->>R: SET ptt:floor:{channel_id} "devA:normal" NX PX 30000
    R-->>WS: OK (Acquired)
    WS-->>U1: ptt.granted (expires_at=+30s)
    WS-->>U2: ptt.started (speaker=Warga A)

    U2->>WS: ptt.request (channel_id, priority="normal")
    WS->>R: Cek Lock -> Dipegang devA
    WS-->>U2: ptt.denied (reason="CHANNEL_BUSY", current_speaker="Warga A")

    Note over U2,WS: Skenario Preemption Darurat oleh Koordinator / SOS
    U2->>WS: ptt.request (channel_id, priority="emergency")
    WS->>WS: Verifikasi can_override_ptt / SOS aktif
    WS->>R: Overwrite Lock -> "devB:emergency" PX 45000
    WS-->>U1: ptt.stopped (termination_reason="preempted_sos")
    WS-->>U2: ptt.granted
```

### Aturan Tambahan Floor Control:
- **Heartbeat Keep-Alive:** Selama tombol ditahan > 10 detik, client mengirim `ptt.keepalive` tiap 5 detik (atau SFU track activity check) agar bila HP pembicara mendadak mati/kehabisan baterai tanpa sempat mengirim `ptt.stopped`, lock otomatis terlepas oleh Redis TTL.
- **Anti-Spam Cooldown:** Pembicara yang baru menyelesaikan transmisi diberi jeda wajib `1000 ms` sebelum boleh mengklaim floor lagi (kecuali `priority = 'emergency'`).

---

## 4. Desain Skalabilitas WebSocket Gateway & Redis

1. **Stateless FastAPI WS Workers:** Setiap worker FastAPI menjaga map koneksi lokal `tenant_id -> group_id -> Set[WebSocket]`.
2. **Redis Pub/Sub Channel Scoping:**
   - Topik per grup terisolasi tenant: `siaga:tenant:{tenant_id}:group:{group_id}`
   - Topik global pengurus tenant: `siaga:tenant:{tenant_id}:admins`
   - Event lintas worker disiarkan via Redis sehingga pengguna A di Worker-1 tetap langsung terhubung ke pengguna B di Worker-2.
3. **Presence & Deteksi Offline:**
   - WebSocket menggunakan ping/pong aplikasi setiap `25 detik`.
   - Jika ping tidak dibalas dalam `60 detik`, koneksi ditutup, baris `siaga_sessions` ditandai `is_active = false`, dan event `device.disconnected` dikirim ke daftar anggota grup (atau menandai status perangkat `offline` di peta/daftar bila tidak memiliki sesi aktif lain).
4. **Fallback Wake-up saat Aplikasi Idle (FCM):**
   - Jika penerima tidak memiliki koneksi WebSocket aktif saat event `sos.created` atau `sos.escalated` muncul, server langsung mengirim **FCM High-Priority Data Message** ke `fcm_token_encrypted` perangkat terkait agar aplikasi Android terbangun dan membunyikan notifikasi/alarm darurat.

---

## 5. Sinkronisasi Perpindahan Jalur (*Hybrid Path Switching*)

1. **Online -> Offline (Sinyal Hilang Mendadak):**
   - WS putus -> `ConnectionArbiter` beralih ke status `Reconnecting` selama `3 detik`, sambil langsung mengaktifkan **BLE Discovery & Wi-Fi Direct peer check**.
   - Jika pengguna sedang menahan tombol PTT SFU saat internet putus -> UI menampilkan bunyi putus pendek + pesan *"Koneksi internet terputus. Beralih ke mode lokal..."*, lalu sesi `siaga_ptt_sessions` ditutup di sisi lokal.
2. **Offline -> Online (Internet Pulih):**
   - `ConnectionArbiter` mendeteksi koneksi internet tervalidasi -> membuka WS `WSS /api/v1/siaga/ws` dan men-trigger `WorkManager` `sync/push` & `sync/pull`.
   - Jika sedang ada cluster Wi-Fi Direct lokal aktif, aplikasi Android tetap menjaga grup Wi-Fi Direct tersebut selama masih ada tetangga tanpa internet dan dapat otomatis berperan sebagai **Online Gateway Bridge** (jika diizinkan oleh user & pengurus).
