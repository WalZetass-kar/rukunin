#!/usr/bin/env bash
set -euo pipefail

# ==============================================================================
# RuangRT — Skrip Migrasi Database PostgreSQL (DB Lama -> VPS PostgreSQL 16)
# Memindahkan seluruh tabel & data dari OLD_DATABASE_URL ke container lokal VPS.
# Jalankan: sudo bash deploy/vps/migrate-db.sh
# ==============================================================================

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ENV_FILE="${SCRIPT_DIR}/.env.vps"
COMPOSE_FILE="${SCRIPT_DIR}/docker-compose.vps.yml"
STAMP="$(date +%Y%m%d-%H%M%S)"
DUMP_DIR="/var/backups/ruangrt/migrations"
DUMP_FILE="${DUMP_DIR}/old-db-${STAMP}.sql"

if [[ ! -f "${ENV_FILE}" ]]; then
  echo "[ERROR] File ${ENV_FILE} tidak ditemukan. Jalankan setup-vps.sh terlebih dahulu."
  exit 1
fi

set -a
# shellcheck source=/dev/null
source "${ENV_FILE}"
set +a

SOURCE_URL="${1:-${OLD_DATABASE_URL:-}}"
if [[ -z "${SOURCE_URL}" ]]; then
  echo "[ERROR] OLD_DATABASE_URL kosong."
  echo "Cara pakai:"
  echo "  1) Isi OLD_DATABASE_URL di deploy/vps/.env.vps, ATAU"
  echo "  2) Jalankan: sudo bash deploy/vps/migrate-db.sh 'postgresql://user:pass@host:5432/dbname'"
  exit 1
fi

mkdir -p "${DUMP_DIR}"
chmod 700 "${DUMP_DIR}"

echo "[1/5] Mengambil dump SQL dari database lama (hanya skema public, aman untuk Supabase/Neon/PostgreSQL)..."
docker run --rm --network host postgres:16-alpine \
  pg_dump "${SOURCE_URL}" \
    --schema=public \
    --no-owner \
    --no-acl \
    --clean \
    --if-exists \
    > "${DUMP_FILE}"

echo "    -> Dump tersimpan di: ${DUMP_FILE} ($(du -h "${DUMP_FILE}" | cut -f1))"

echo "[2/5] Menghentikan sementara container app agar tidak ada transaksi selama restore..."
docker compose --env-file "${ENV_FILE}" -f "${COMPOSE_FILE}" stop app

echo "[3/5] Melakukan restore data ke PostgreSQL 16 lokal (container ruangrt-postgres)..."
docker compose --env-file "${ENV_FILE}" -f "${COMPOSE_FILE}" exec -T postgres \
  psql -v ON_ERROR_STOP=0 -U "${POSTGRES_USER:-ruangrt}" -d "${POSTGRES_DB:-ruangrt}" < "${DUMP_FILE}"

echo "[4/5] Menyalakan kembali container RuangRT & menyinkronkan skema terbaru..."
docker compose --env-file "${ENV_FILE}" -f "${COMPOSE_FILE}" start app
sleep 4
docker compose --env-file "${ENV_FILE}" -f "${COMPOSE_FILE}" exec -T app npm run db:push

echo "[5/5] Memverifikasi jumlah tabel di PostgreSQL VPS..."
docker compose --env-file "${ENV_FILE}" -f "${COMPOSE_FILE}" exec -T postgres \
  psql -U "${POSTGRES_USER:-ruangrt}" -d "${POSTGRES_DB:-ruangrt}" -c "\dt public.*"

echo ""
echo "============================================================"
echo "  MIGRASI DATABASE SELESAI!"
echo "============================================================"
echo "  Jangan lupa pindahkan folder 'data/' (uploads, foto, TTD, APK)"
echo "  dari server lama ke '${SCRIPT_DIR}/../../data/' lalu jalankan:"
echo "    sudo chown -R 1000:1000 ${SCRIPT_DIR}/../../data"
echo "  Setelah beres, hapus OLD_DATABASE_URL dari deploy/vps/.env.vps."
echo "============================================================"
