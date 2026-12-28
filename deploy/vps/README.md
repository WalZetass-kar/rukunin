# Panduan Migrasi & Deploy RuangRT ke VPS (Docker Compose + PostgreSQL 16 + Nginx HTTPS)

Paket ini memindahkan seluruh stack **RuangRT** (Website React, Express API, WebSocket RuangRT Siaga PTT/SOS, PostgreSQL 16 lokal, penyimpanan `/uploads` & rilis APK Android) dari Altare/Cloud DB ke VPS Ubuntu mandiri.

---

## Arsitektur di VPS

```text
Internet (HTTPS 443)
   └─ Nginx Reverse Proxy (SSL Certbot + WebSocket Upgrade + Max Upload 150MB)
        └─ 127.0.0.1:3000 -> Container `ruangrt-app` (Node 20 Alpine + Express + WebSocket)
                               ├─ Volume `./data:/app/data` (foto, TTD digital, berita, APK Android)
                               └─ Internal Bridge -> Container `ruangrt-postgres` (PostgreSQL 16)
```

> Port PostgreSQL (`5432`) dan port aplikasi (`3000`) **tidak pernah diekspos ke internet publik**—hanya `Nginx` (port `80`/`443`) dan `SSH` (`22`) yang terbuka lewat UFW.

---

## Langkah 1 — Arahkan Domain di Cloudflare / DNS

Di dashboard DNS Cloudflare untuk domain `ruangrt.walworks.my.id`:
1. Buat atau ubah record tipe **A**:
   - **Name:** `ruangrt`
   - **IPv4 Address:** `<IP_PUBLIC_VPS_ANDA>`
   - **Proxy status:** Mulai dengan **DNS Only (awan abu-abu)** dulu saat pemasangan Certbot SSL (setelah SSL terbit boleh tetap DNS Only atau dipindah ke Proxied mode SSL **Full (Strict)**).

---

## Langkah 2 — Clone Repo & Jalankan Setup Otomatis di VPS

Masuk ke VPS Ubuntu (22.04 / 24.04) lewat SSH:

```bash
ssh root@IP_VPS_ANDA
mkdir -p /opt && cd /opt
git clone <URL_REPO_GITHUB_PRIVAT_RUANGRT> ruangrt
cd /opt/ruangrt
sudo bash deploy/vps/setup-vps.sh
```

Skrip `setup-vps.sh` otomatis melakukan:
- Instalasi Docker Engine + Docker Compose, Nginx, Certbot, dan UFW Firewall (`22, 80, 443`).
- Membuat `deploy/vps/.env.vps` dengan `AUTH_SECRET` dan `POSTGRES_PASSWORD` acak yang aman.
- Mem-build image produksi multi-stage (`Dockerfile`), menyalakan `PostgreSQL 16` + `RuangRT`, dan menjalankan `drizzle-kit push`.
- Memasang konfigurasi Nginx dengan dukungan penuh **WebSocket Walkie-Talkie/SOS** dan **upload APK hingga 150 MB**.

---

## Langkah 3 — Aktifkan HTTPS Gratis (Let's Encrypt)

Setelah DNS sudah mengarah ke IP VPS:

```bash
sudo certbot --nginx -d ruangrt.walworks.my.id --redirect
```

Cek hasil di browser: `https://ruangrt.walworks.my.id/api/v1/health`.

---

## Langkah 4 — Migrasi Data dari Server Lama (Altare / Supabase / Neon)

### A. Migrasi Database PostgreSQL
1. Edit file `deploy/vps/.env.vps` dan isi `OLD_DATABASE_URL` dengan URL PostgreSQL lama Anda.
2. Jalankan:
   ```bash
   sudo bash deploy/vps/migrate-db.sh
   ```
3. Setelah data terverifikasi, hapus kembali baris `OLD_DATABASE_URL` di `deploy/vps/.env.vps`.

### B. Pindahkan File Upload & Rilis Android (`data/`)
Salin folder `data/` dari server lama (berisi `data/uploads/`, `data/android-releases/`, `data/android-app-config.json`) ke `/opt/ruangrt/data/`, lalu pastikan kepemilikan foldernya sesuai user container (`1000:1000`):

```bash
# Contoh dari komputer lokal / server lama via rsync:
rsync -avz ./data/ root@IP_VPS_ANDA:/opt/ruangrt/data/

# Jalankan di VPS setelah rsync selesai:
sudo chown -R 1000:1000 /opt/ruangrt/data
docker compose --env-file deploy/vps/.env.vps -f deploy/vps/docker-compose.vps.yml restart app
```

---

## Langkah 5 — Aktifkan Backup Otomatis Harian (Retensi 14 Hari)

```bash
(crontab -l 2>/dev/null; echo "0 2 * * * bash /opt/ruangrt/deploy/vps/backup-vps.sh >> /var/log/ruangrt-backup.log 2>&1") | crontab -
```

Backup tersimpan rapi di `/var/backups/ruangrt/db/` (`.sql.gz`) dan `/var/backups/ruangrt/files/` (`.tar.gz`).

---

## Perintah Operasional Sehari-hari

| Kebutuhan | Perintah |
| --- | --- |
| Update kode terbaru dari GitHub | `sudo bash deploy/vps/update-vps.sh` |
| Lihat log aplikasi real-time | `docker compose --env-file deploy/vps/.env.vps -f deploy/vps/docker-compose.vps.yml logs -f app` |
| Cek status container | `docker compose --env-file deploy/vps/.env.vps -f deploy/vps/docker-compose.vps.yml ps` |
| Backup manual sekarang | `sudo bash deploy/vps/backup-vps.sh` |
| Masuk konsol PostgreSQL | `docker exec -it ruangrt-postgres psql -U ruangrt -d ruangrt` |
