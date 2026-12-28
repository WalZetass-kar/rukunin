#!/usr/bin/env bash
set -euo pipefail

# ==============================================================================
# RuangRT — One-Shot Ubuntu VPS Bootstrap & Deploy Script
# Menyiapkan Docker, Nginx, Certbot, UFW, .env.vps, PostgreSQL 16, & RuangRT App
# Jalankan dari root repo: sudo bash deploy/vps/setup-vps.sh
# ==============================================================================

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "${SCRIPT_DIR}/../.." && pwd)"
ENV_FILE="${SCRIPT_DIR}/.env.vps"
COMPOSE_FILE="${SCRIPT_DIR}/docker-compose.vps.yml"
NGINX_SRC="${SCRIPT_DIR}/nginx/ruangrt.conf"

if [[ "${EUID}" -ne 0 ]]; then
  echo "[ERROR] Jalankan skrip ini dengan sudo: sudo bash deploy/vps/setup-vps.sh"
  exit 1
fi

echo "============================================================"
echo "  RuangRT VPS Setup (Docker Compose + PostgreSQL 16 + Nginx)"
echo "============================================================"

# 1. Install Docker Engine & Docker Compose plugin jika belum ada
if ! command -v docker >/dev/null 2>&1; then
  echo "[1/7] Memasang Docker Engine & Compose Plugin..."
  apt-get update -y
  apt-get install -y ca-certificates curl gnupg lsb-release
  curl -fsSL https://get.docker.com | sh
  systemctl enable --now docker
else
  echo "[1/7] Docker sudah terpasang ($(docker --version))."
fi

# 2. Install Nginx, Certbot & UFW
echo "[2/7] Memastikan Nginx, Certbot, dan UFW terpasang..."
apt-get update -y
apt-get install -y nginx certbot python3-certbot-nginx ufw openssl
systemctl enable --now nginx

# 3. Konfigurasi Firewall UFW (hanya buka SSH 22, HTTP 80, HTTPS 443)
echo "[3/7] Mengatur Firewall UFW (22, 80, 443)..."
ufw allow OpenSSH >/dev/null 2>&1 || ufw allow 22/tcp
ufw allow 'Nginx Full' >/dev/null 2>&1 || { ufw allow 80/tcp; ufw allow 443/tcp; }
ufw --force enable

# 4. Siapkan file deploy/vps/.env.vps dengan secret acak kuat jika belum ada
if [[ ! -f "${ENV_FILE}" ]]; then
  echo "[4/7] Membuat ${ENV_FILE} dengan AUTH_SECRET & POSTGRES_PASSWORD acak..."
  cp "${SCRIPT_DIR}/.env.vps.example" "${ENV_FILE}"
  GEN_AUTH="$(openssl rand -hex 32)"
  GEN_PGPASS="$(openssl rand -hex 20)"
  sed -i "s|^AUTH_SECRET=.*|AUTH_SECRET=\"${GEN_AUTH}\"|" "${ENV_FILE}"
  sed -i "s|^POSTGRES_PASSWORD=.*|POSTGRES_PASSWORD=\"${GEN_PGPASS}\"|" "${ENV_FILE}"
  chmod 600 "${ENV_FILE}"
  echo "    -> File .env.vps berhasil dibuat. Silakan cek/ubah DOMAIN atau SUPER_ADMIN_EMAILS jika perlu."
else
  echo "[4/7] Menggunakan ${ENV_FILE} yang sudah ada."
  chmod 600 "${ENV_FILE}"
fi

# Muat variabel dari .env.vps
set -a
# shellcheck source=/dev/null
source "${ENV_FILE}"
set +a

DOMAIN="${DOMAIN:-ruangrt.walworks.my.id}"
APP_BIND_PORT="${APP_BIND_PORT:-3000}"

# Pastikan folder data persisten memiliki izin untuk user node (UID 1000) di container
mkdir -p "${REPO_ROOT}/data/uploads" "${REPO_ROOT}/data/android-releases"
chown -R 1000:1000 "${REPO_ROOT}/data"

# 5. Build & jalankan Docker Compose (PostgreSQL 16 + RuangRT)
echo "[5/7] Membangun image & menjalankan container PostgreSQL 16 + RuangRT..."
docker compose --env-file "${ENV_FILE}" -f "${COMPOSE_FILE}" up -d --build

echo "    -> Menunggu RuangRT siap di http://127.0.0.1:${APP_BIND_PORT}/api/v1/health ..."
for i in $(seq 1 30); do
  if curl -fsS "http://127.0.0.1:${APP_BIND_PORT}/api/v1/health" >/dev/null 2>&1; then
    echo "    -> RuangRT server AKTIF!"
    break
  fi
  sleep 2
done

# Dorong skema Drizzle ke PostgreSQL 16 lokal
echo "[6/7] Menyinkronkan skema tabel PostgreSQL (drizzle-kit push)..."
docker compose --env-file "${ENV_FILE}" -f "${COMPOSE_FILE}" exec -T app npm run db:push

# 7. Pasang konfigurasi Nginx untuk domain target
echo "[7/7] Memasang konfigurasi Nginx untuk ${DOMAIN}..."
sed \
  -e "s|ruangrt\.walworks\.my\.id|${DOMAIN}|g" \
  -e "s|127\.0\.0\.1:3000|127.0.0.1:${APP_BIND_PORT}|g" \
  "${NGINX_SRC}" > "/etc/nginx/sites-available/ruangrt"

ln -sf /etc/nginx/sites-available/ruangrt /etc/nginx/sites-enabled/ruangrt
rm -f /etc/nginx/sites-enabled/default
nginx -t
systemctl reload nginx

echo ""
echo "============================================================"
echo "  SETUP VPS SELESAI!"
echo "============================================================"
echo "  1. Pastikan DNS A Record '${DOMAIN}' mengarah ke IP VPS ini."
echo "  2. Aktifkan HTTPS SSL gratis (Let's Encrypt) dengan perintah:"
echo "       sudo certbot --nginx -d ${DOMAIN} --redirect"
echo "  3. Jika ingin memindahkan data dari DB lama (Supabase/Altare):"
echo "       Isi OLD_DATABASE_URL di deploy/vps/.env.vps lalu jalankan:"
echo "       sudo bash deploy/vps/migrate-db.sh"
echo "  4. Jadwalkan backup otomatis harian (jam 02:00 WIB):"
echo "       (crontab -l 2>/dev/null; echo '0 2 * * * bash ${SCRIPT_DIR}/backup-vps.sh >> /var/log/ruangrt-backup.log 2>&1') | crontab -"
echo "============================================================"
