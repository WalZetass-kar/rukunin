#!/usr/bin/env bash
set -euo pipefail

# ==============================================================================
# RuangRT — Skrip Update Produksi VPS (Zero-Drama 1-Command Deploy)
# Jalankan: sudo bash deploy/vps/update-vps.sh
# ==============================================================================

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "${SCRIPT_DIR}/../.." && pwd)"
ENV_FILE="${SCRIPT_DIR}/.env.vps"
COMPOSE_FILE="${SCRIPT_DIR}/docker-compose.vps.yml"

if [[ ! -f "${ENV_FILE}" ]]; then
  echo "[ERROR] ${ENV_FILE} tidak ditemukan. Jalankan setup-vps.sh terlebih dahulu."
  exit 1
fi

set -a
# shellcheck source=/dev/null
source "${ENV_FILE}"
set +a

APP_BIND_PORT="${APP_BIND_PORT:-3000}"

echo "[1/5] Membuat backup aman sebelum update..."
bash "${SCRIPT_DIR}/backup-vps.sh"

echo "[2/5] Menarik kode terbaru dari Git..."
cd "${REPO_ROOT}"
git pull --ff-only

echo "[3/5] Membangun ulang image & restart container RuangRT..."
docker compose --env-file "${ENV_FILE}" -f "${COMPOSE_FILE}" up -d --build app

echo "[4/5] Menyinkronkan perubahan skema database..."
sleep 4
docker compose --env-file "${ENV_FILE}" -f "${COMPOSE_FILE}" exec -T app npm run db:push

echo "[5/5] Mengecek kesehatan layanan..."
curl -fsS "http://127.0.0.1:${APP_BIND_PORT}/api/v1/health" && echo ""
echo "[OK] Update RuangRT di VPS berhasil!"
