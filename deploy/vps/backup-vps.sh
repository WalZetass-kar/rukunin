#!/usr/bin/env bash
set -euo pipefail

# ==============================================================================
# RuangRT — Backup Otomatis Harian (PostgreSQL 16 + Folder data/uploads & APK)
# Retensi default: 14 hari di /var/backups/ruangrt
# ==============================================================================

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "${SCRIPT_DIR}/../.." && pwd)"
ENV_FILE="${SCRIPT_DIR}/.env.vps"
COMPOSE_FILE="${SCRIPT_DIR}/docker-compose.vps.yml"
BACKUP_ROOT="/var/backups/ruangrt"
RETENTION_DAYS="${RETENTION_DAYS:-14}"
STAMP="$(date +%Y%m%d-%H%M%S)"

if [[ ! -f "${ENV_FILE}" ]]; then
  echo "[ERROR] ${ENV_FILE} tidak ditemukan."
  exit 1
fi

set -a
# shellcheck source=/dev/null
source "${ENV_FILE}"
set +a

mkdir -p "${BACKUP_ROOT}/db" "${BACKUP_ROOT}/files"
chmod 700 "${BACKUP_ROOT}"

DB_OUT="${BACKUP_ROOT}/db/ruangrt-db-${STAMP}.sql.gz"
FILES_OUT="${BACKUP_ROOT}/files/ruangrt-data-${STAMP}.tar.gz"

echo "[$(date '+%F %T')] Memulai backup PostgreSQL..."
docker compose --env-file "${ENV_FILE}" -f "${COMPOSE_FILE}" exec -T postgres \
  pg_dump -U "${POSTGRES_USER:-ruangrt}" -d "${POSTGRES_DB:-ruangrt}" --no-owner --no-acl \
  | gzip -9 > "${DB_OUT}"

echo "[$(date '+%F %T')] Memulai backup folder data/ (uploads, TTD, APK)..."
tar -czf "${FILES_OUT}" -C "${REPO_ROOT}" data

echo "[$(date '+%F %T')] Membersihkan backup lebih lama dari ${RETENTION_DAYS} hari..."
find "${BACKUP_ROOT}/db" -type f -name "*.sql.gz" -mtime +"${RETENTION_DAYS}" -delete
find "${BACKUP_ROOT}/files" -type f -name "*.tar.gz" -mtime +"${RETENTION_DAYS}" -delete

echo "[$(date '+%F %T')] Backup selesai:"
echo "  - DB   : ${DB_OUT} ($(du -h "${DB_OUT}" | cut -f1))"
echo "  - Files: ${FILES_OUT} ($(du -h "${FILES_OUT}" | cut -f1))"
