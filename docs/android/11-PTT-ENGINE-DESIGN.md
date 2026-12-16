# 11 — Push-to-Talk (PTT) Audio Engine & Floor Control Design

Modul Walkie-Talkie (**PTT**) Rukunin dirancang untuk komunikasi suara half-duplex berlatensi rendah di Android dengan pemisahan tegas antara **mesin audio perangkat keras (`AudioEngine`)** dan **lapisan transport jaringan (`AudioTransportLayer`)**.

---

## 1. Abstraksi Arsitektur Audio (`AudioEngine` vs `AudioTransportLayer`)

Pemisahan ini memastikan logika tangkap/putar suara, *echo cancellation*, penahanan audio focus, dan batas durasi tidak terikat pada satu jenis koneksi:

```kotlin
interface AudioEngine {
    val audioLevelFlow: StateFlow<Float>
    suspend fun startCapture(config: AudioProfile, onEncodedFrame: suspend (ByteArray, Long) -> Unit)
    suspend fun stopCapture()
    suspend fun startPlayback(config: AudioProfile)
    suspend fun enqueueIncomingFrame(frame: ByteArray, seq: Long, speakerId: String)
    suspend fun stopPlayback()
}

interface AudioTransportLayer {
    val floorState: StateFlow<FloorState>
    val incomingFrames: Flow<PttAudioPacket>
    suspend fun requestFloor(groupId: String, channelId: String, priority: PttPriority): FloorGrantResult
    suspend fun sendAudioPacket(packet: PttAudioPacket)
    suspend fun releaseFloor(channelId: String, reason: String)
}
```

### 1.1 Implementasi `AudioTransportLayer` (Mode Hybrid)
1. **`WsRelayAudioTransport` (Online MVP — Kompatibel Server Saat Ini):**
   - Memakai koneksi aktif `WSS /api/v1/siaga/ws` ([src/server/siagaWs.ts](../../src/server/siagaWs.ts)).
   - Mengirim `ptt.request`, menunggu `ptt.granted`, mengalirkan frame terenkode via `ptt.audio_chunk` (batas payload frame aman di bawah 350 KB, tipikal 2–4 KB per 100–200 ms), dan melepas dengan `ptt.stopped`.
2. **`LiveKitSfuAudioTransport` (Online Target Skala Besar — `PROPOSED API`):**
   - Meminta token room ke `PROPOSED POST /api/v1/siaga/ptt/sfu-token`, menerbitkan 1 track audio Opus via WebRTC SFU + TURN (`coturn`), tetap menjaga signaling *floor control* lewat WebSocket agar hanya 1 pembicara yang diizinkan membuka mikrofon dalam satu waktu.
3. **`WifiDirectUdpAudioTransport` (Offline Lokal Single-Hop):**
   - Berjalan di atas subnet lokal Wi-Fi Direct (`192.168.49.x`), mengirim datagram **Opus terenkripsi ChaCha20-Poly1305** ke **UDP Port `49152`** sementara hak bicara (*floor token*) dinegosiasikan melalui **TCP Port `49153`** pada Group Owner (`192.168.49.1`).

---

## 2. Spesifikasi Capture, Codec & Playback

| Parameter | Nilai Baseline | Catatan Implementasi Android |
|---|---|---|
| **Capture API** | `android.media.AudioRecord` | `MediaRecorder.AudioSource.VOICE_COMMUNICATION` (mengaktifkan hardware `AcousticEchoCanceler` & `NoiseSuppressor` bawaan OEM bila tersedia). |
| **Playback API** | `android.media.AudioTrack` | `AudioAttributes.USAGE_VOICE_COMMUNICATION` atau `USAGE_MEDIA` (dapat diganti user ke Speakerphone/Earpiece via tombol toggle). |
| **Sample Rate & Channel** | `16.000 Hz`, Mono (`CHANNEL_IN_MONO`), PCM 16-bit | Optimal untuk suara manusia dan hemat bandwidth seluler/Wi-Fi Direct (`~16–24 kbps` setelah kompresi Opus). |
| **Frame Size & Codec** | **Opus 20 ms** (`320 samples/frame`) pada offline UDP; atau Opus/AAC packetized pada WS | Codec `libopus` (NDK JNI atau wrapper LiveKit WebRTC `AudioEncoderFactory`) dengan bitrate target `20 kbps` VBR dan DTX aktif. |
| **Jitter Buffer** | Adaptive `40–120 ms` (2–6 frame) | Meredam jitter paket UDP Wi-Fi Direct atau jaringan seluler 3G/4G tanpa memutus ucapan. |
| **Audio Focus** | `AudioManager.AUDIOFOCUS_GAIN_TRANSIENT_MAY_DUCK` | Meminta penghentian/pengecilan musik pengguna saat ada transmisi PTT masuk/keluar dan mengembalikan fokus saat selesai. |

---

## 3. Aturan Floor Control, Konflik & Prioritas Darurat

1. **Tekan-dan-Tahan (*Hold-to-Talk*):**
   - `ACTION_DOWN` pada tombol PTT memanggil `requestFloor()` -> menampilkan indikator *"Meminta saluran..."* -> begitu `ptt.granted` diterima (umumnya < 200 ms), HP bergetar ringan + bunyi *chirp* izin bicara dan `AudioRecord` aktif (`TX`).
   - `ACTION_UP` / `ACTION_CANCEL` (atau layar mati / aplikasi kehilangan izin mikrofon) segera menghentikan `AudioRecord` dan mengirim `ptt.stopped`.
2. **Penanganan Konflik (*Double-Talk*):**
   - Bila 2 warga menekan tombol bersamaan:
     - **Online:** `requestPttFloor` di `siagaWs.ts` memakai `floorByChannelId.get(channelId)` secara atomik; pemohon kedua langsung menerima `ptt.denied (reason = "CHANNEL_BUSY", current_speaker_name = "...")` disertai getar penolakan pendek.
     - **Offline Wi-Fi Direct:** Group Owner (`192.168.49.1`) memegang lock floor tunggal di memori cluster dan menolak permintaan kedua lewat TCP `49153`.
3. **Batas Durasi Transmisi:**
   - Membaca `siagaGroups.pttMaxDurationSec` (default `30 detik`, server mengapit `10–60 detik`).
   - UI menampilkan hitung mundur melingkar di tombol PTT; 5 detik terakhir memberi bip lembut, dan pada detik ke-0 transmisi otomatis ditutup (`max_duration`).
4. **Prioritas Komunikasi Darurat (`emergency` Preemption):**
   - Jika pengguna memiliki izin (`rt_chair`, `group_admin`, `coordinator`, `canOverridePtt = true`) atau sedang ada insiden SOS aktif dan menekan PTT pada mode **Darurat**, `ptt.request(priority = "emergency")` memotong pembicara `normal` yang sedang TX (`termination_reason = "preempted_sos"`) dan langsung memberikan floor kepada koordinator darurat.
5. **Mute & Kontrol Volume:**
   - Pengguna dapat menekan **Mute Speaker** lokal tanpa keluar grup; bila admin mengaktifkan `isMutedByAdmin = true` atau role grup `listener_only`, tombol PTT terkunci dengan label *"Mode Dengar Saja / Dibisukan Pengurus"*.

---

## 4. Diagram Mermaid — PTT Communication Flow (Online & Offline)

```mermaid
sequenceDiagram
    actor Pembicara
    actor Pendengar
    participant PTT as "PttScreen + AudioEngine"
    participant FGS as "SiagaForegroundService (Mic)"
    participant TR as "AudioTransportLayer\n(WS / SFU / WFD)"
    participant ARB as "Server siagaWs / GO Lokal"

    Pembicara->>PTT: Tahan tombol PTT (ACTION_DOWN)
    PTT->>FGS: Pastikan FGS tipe microphone aktif
    PTT->>TR: requestFloor(groupId, channelId, priority)
    TR->>ARB: ptt.request

    alt Saluran Kosong atau Preempt Emergency Valid
        ARB-->>TR: ptt.granted (maxDurationSec, expiresAt)
        ARB-->>Pendengar: ptt.started (speakerName, priority)
        PTT-->>Pembicara: Haptic TX + Bunyi Chirp + Timer jalan
        loop Selama tombol ditahan & waktu < maxDurationSec
            PTT->>TR: Kirim Opus frames (UDP / WS / SFU)
            TR->>Pendengar: Teruskan frame audio ke AudioTrack + JitterBuffer
        end
        Pembicara->>PTT: Lepas tombol (ACTION_UP)
        PTT->>FGS: Hentikan AudioRecord
        PTT->>TR: releaseFloor (ptt.stopped)
        ARB-->>Pendengar: ptt.stopped (reason=released)
    else Saluran Sedang Dipakai (Normal)
        ARB-->>TR: ptt.denied (CHANNEL_BUSY, currentSpeakerName)
        PTT-->>Pembicara: Getar ditolak + Banner "Sedang digunakan oleh ..."
    end
```
