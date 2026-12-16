# 12 — Wi-Fi Direct, Local Radio Evaluation & Bridge Relay Architecture

Dokumen ini menetapkan rancangan komunikasi lokal **tanpa internet** dan modul **Bridge / Relay** pada Rukunin Android Native dengan pendekatan rekayasa yang realistis terhadap keterbatasan hardware Android komersial.

---

## 1. Pernyataan Kejujuran Teknis & Batasan Android

> **PENTING — Wi-Fi Direct Bukan Jaringan Mesh Multi-Hop Otomatis:**
> API `WifiP2pManager` pada Android bekerja pada topologi **1 Group Owner (GO) + N Client dalam satu hop (star cluster)**. Sebagian besar ponsel komersial warga hanya memiliki **1 chipset radio Wi-Fi fisik**. Artinya, satu ponsel **tidak dapat** terhubung stabil secara simultan ke router Wi-Fi rumah, bertindak sebagai Client di Cluster A, dan menjadi GO di Cluster B untuk meneruskan audio *live streaming* multi-hop tanpa jeda switching/packet loss tinggi.
>
> Oleh karena itu, Rukunin Siaga membatasi klaim teknis secara jujur:
> 1. **Audio PTT Offline & Chat Instan:** berjalan **single-hop** dalam jangkauan langsung cluster Wi-Fi Direct (±15–60 meter antar warga / pos ronda).
> 2. **Perluasan Jangkauan (`Bridge / Relay`):** bekerja sebagai **Store-and-Forward DTN (*Delay-Tolerant Networking*)** dan **Online Gateway** untuk paket asinkron berukuran kecil (SOS, ACK, Status Keselamatan, Chat Teks), **bukan live multi-hop audio streaming**.
> 3. **Wajib Uji Prototipe 3 Perangkat Fisik:** Implementasi penuh modul Bridge di Fase 6 **dilarang** dianggap selesai sebelum lolos uji lapangan pada **minimal 3 HP Android fisik berbeda OEM**.

---

## 2. Evaluasi Teknologi Radio Lokal Android

| Teknologi | Android Min / Hardware | Jangkauan Lingkungan Padat | Kelebihan untuk Rukunin | Kekurangan & Risiko OEM | Keputusan Penggunaan |
|---|---|---|---|---|---|
| **Wi-Fi Direct (`WifiP2pManager`)** | Android 5+ (universal) | 25–80 m terbuka; 10–25 m terhalang tembok rumah | Bandwidth tinggi (10–150 Mbps); mendukung socket UDP (`AudioTrack`/Opus) & TCP langsung (`192.168.49.x`). | Dialog konfirmasi koneksi OEM saat pairing pertama (dapat dimitigasi dengan GO persisten + Android 10+ `WifiP2pConfig.Builder`); tidak multi-hop. | **Transport Utama Lokal Single-Hop** (Audio PTT + Chat + Transfer SOS). |
| **Bluetooth Low Energy (`BLE Adv + GATT`)** | Android 6+ (universal) | 10–35 m | Konsumsi daya sangat rendah untuk discovery terus-menerus; bekerja meski layar redup; dapat menyisipkan **Micro-SOS Beacon** langsung di Service Data iklan BLE. | Bandwidth amat kecil; iklan standar terbatas 31 byte (Extended Advertising baru ada di Android 8+ & tak selalu aktif di HP murah). | **Mesin Discovery Utama + Emergency Micro-SOS Beacon**. |
| **Wi-Fi Aware (`NAN`)** | Android 8+, **butuh dukungan chipset khusus** | 20–60 m | Discovery & komunikasi peer tanpa membuat AP/GO formal terlebih dahulu. | Sebagian besar ponsel entry-level/mid-range yang populer di warga Indonesia **tidak memiliki `FEATURE_WIFI_AWARE`**. | **Hanya Opsional / Bonus**, dilarang menjadi jalur wajib MVP. |
| **Google Nearby Connections API** | Android 6+ + **Wajib Google Play Services (GMS)** | 15–70 m (auto-switch BLE -> Wi-Fi) | Otomatis mengabstraksi handshake BLE + Wi-Fi Direct/Hotspot tanpa sering memunculkan dialog PIN sistem di beberapa OEM. | Mengabstraksi raw UDP socket sehingga kurang ideal untuk framing PTT Opus ultra-rendah latensi & tidak berjalan di HP non-GMS; batas bandwidth bergantung strategi `P2P_CLUSTER`/`P2P_STAR`. | **Kandidat Pembanding Fase 5/6:** dievaluasi side-by-side dengan `WifiP2pManager` saat uji prototipe 3 HP sebelum memilih transport DTN final. |

---

## 3. Arsitektur Protokol Lokal 4 Lapisan

1. **Layer 1 — Low-Power Discovery (BLE Advertising + NSD):**
   - Perangkat memancarkan BLE Service Data ringkas berisikan `version`, `tenantHintHash` (6 byte `HMAC-SHA256(tenantId, dailySalt)` agar pihak luar RT tidak bisa melacak warga), `ephemeralDeviceId`, `capabilityFlags` (`wifiDirectReady`, `isGroupOwner`, `isBridge`, `hasInternetUplink`, `sosActive`), dan `emergencyCode` jika `sosActive = 1`.
2. **Layer 2 — Link Formation (Wi-Fi Direct Star Cluster):**
   - Pos Ronda atau perangkat Bridge dengan daya memadai diprioritaskan menjadi **Group Owner (`groupOwnerIntent = 15`)** membentuk subnet `192.168.49.0/24` (GO di `.49.1`).
   - Fallback apabila Wi-Fi Direct gagal terbentuk atau diblokir kebijakan OEM: **BLE GATT Micro-Transfer** mengirim payload SOS ringkas (< 1 KB).
3. **Layer 3 — Mutual Authentication & Transport:**
   - **TCP Port `49153`:** Handshake **TLS 1.3 / Noise_XX** dengan pertukaran **Offline Membership Ticket** bertanda tangan Ed25519 server Rukunin (verifikasi bahwa kedua HP benar-benar warga sah RT yang sama dan tiket belum melewati `expiresAt` / tidak ada dalam CRL lokal).
   - **UDP Port `49152`:** Paket frame audio Opus PTT terenkripsi `AEAD ChaCha20-Poly1305` dengan nomor urut anti-replay.
4. **Layer 4 — Bridge / Relay Application Envelope (`Store-and-Forward DTN`):**
   - Mengemas SOS, ACK, Status, atau Chat offline dalam struktur amplop idempoten.

---

## 4. Desain Modul Bridge / Relay (`BridgeRelayEngine`)

Komponen wajib di `:data:siaga` + `:feature-siaga:bridge`:

| Mekanisme | Spesifikasi Teknis |
|---|---|
| **Peer Discovery & Auth** | Memverifikasi `OfflineMembershipTicket` peer + tanda tangan `originSignature` perangkat pembuat pesan sebelum menerima amplop untuk dititipkan (mencegah *flooding attack* dari pihak luar RT). |
| **Relay Envelope Fields** | `envelopeId` (UUID), `tenantId`, `groupId`, `originDeviceId`, `originUserId`, `payloadType` (`sos` / `chat` / `location` / `status`), `hopCount` (mulai `0`), `maxHops` (konfigurabel dari `siaga_bridge_nodes.maxHopLimit`, default `2`), `ttlExpiresAt`, `encryptedPayload`, `originSignature`. |
| **Relay Routing** | Dua mode nyata: (1) **Online Gateway Bridge:** Bridge memiliki internet seluler/Wi-Fi router -> menerima dari cluster lokal lalu mengunggah ke server (`POST /siaga/sync/push` / `PROPOSED POST /siaga/relay/upload`). (2) **Offline Mule (Store-and-Forward):** warga berjalan/patroli membawa amplop dari Cluster A ke Cluster B (`hopCount + 1 <= maxHops`). |
| **Deduplication** | Tabel/cache `seenEnvelopeIds` di SQLCipher menjamin amplop yang sama tidak pernah diproses atau diteruskan ulang dua kali (*anti-routing-loop*). |
| **TTL & Buffer Guard** | Membuang amplop jika `hopCount >= maxHops` atau `now > ttlExpiresAt`, serta membatasi ukuran antrean relay lokal maksimal `siaga_bridge_nodes.maxQueueMb` (default `10 MB`) dengan prioritas mempertahankan **SOS** sebelum Chat. |
| **Connection Loss Recovery** | Saat koneksi TCP ke peer putus di tengah pengiriman batch, Bridge hanya menandai `ACKed` per `envelopeId` yang menerima konfirmasi hash; item sisanya tetap berada di antrean untuk pengiriman ulang pada pertemuan berikutnya. |
| **Battery Policy Enforcement** | Mengecek `BatteryManager` secara periodik sesuai `batterySaverPolicy` (`always_on_charging`, `above_30_pct`, `above_50_pct`, `manual_only`) dan otomatis mengubah status ke `paused` / `low_battery` bila baterai di bawah ambang. |

---

## 5. Diagram Mermaid — Bridge / Relay Flow (3 Perangkat)

```mermaid
flowchart LR
    subgraph C1["Zona A (Blank Spot Internet)"]
        P1["HP Warga A\n(Kirim SOS / Chat)\nOffline Total"]
    end

    subgraph BR["HP Petugas B (Bridge Node)\n(Mode: dual / maxHop=2)"]
        B_IN["Validasi Ticket & OriginSig\nCek Dedup(envelopeId) & TTL"]
        B_Q[("Buffer DTN Lokal\nMax 10 MB, Priority SOS")]
        B_BAT{"Cek Battery Policy\n(>30% / Charging?)"}
    end

    subgraph TARGET["Penerima / Uplink"]
        P3["HP Warga C (Zona B)\nCluster Wi-Fi Direct Baru\n(Hop = 2 -> Stop Relay)"]
        SRV["Backend Express + PG\n(/siaga/sync/push atau /relay/upload)"]
    end

    P1 -- "1. BLE Discovery + Wi-Fi Direct\nhop=0 -> hop=1" --> B_IN
    B_IN --> B_BAT
    B_BAT -- "Memenuhi Syarat" --> B_Q
    B_Q -- "2a. Jika Bridge Online (Gateway)" --> SRV
    B_Q -- "2b. Jika Bridge Jalan ke Zona B (DTN)" --> P3
    SRV -. "Broadcast WS / FCM ke RT" .-> P3
```

---

## 6. Protokol Uji Wajib Prototipe 3 Perangkat (Gate Sebelum Fase 7)

Sebelum fitur Bridge dibuka ke produksi umum warga:
1. **Topologi Uji:** 3 HP Android fisik nyata (berbeda merek bila memungkinkan, misal Samsung, Xiaomi, OPPO/Vivo) ditempatkan sehingga **HP A tidak dapat menjangkau HP C langsung** dan **HP A tidak punya internet**.
2. **Skenario 1 (Store-and-Forward 2-Hop):** HP A membuat SOS offline -> HP B menerima via Wi-Fi Direct -> HP A dimatikan Wi-Fi-nya -> HP B bergerak mendekati HP C -> HP C wajib menerima SOS terverifikasi beserta `hopCount = 1..2`, lalu menolak duplikat jika dipertemukan lagi dengan HP A.
3. **Skenario 2 (Online Gateway Bridge):** HP B mengaktifkan data seluler tanpa terhubung langsung dengan HP A setelah pindah zona -> HP B wajib mengunggah SOS ke backend Rukunin lokal/staging tanpa duplikasi bila HP A nantinya online sendiri.
