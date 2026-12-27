#!/usr/bin/env bash
set -euo pipefail

# Backup harian database SQLite + config auth + sync foto QC ke Google Drive 5TB via rclone.
# Jalankan via cron malam, contoh:
#   0 19 * * * /opt/wellen-produksi/deploy/produksi/backup-to-gdrive.sh >> /var/log/wellen-backup.log 2>&1
#   (19:00 UTC = 02:00 WIB)

DATA_DIR="${SPK_DATA_DIR:-/var/lib/wellen-produksi}"
BACKUP_ROOT="${BACKUP_ROOT:-/var/backups/wellen-produksi}"
RCLONE_REMOTE="${RCLONE_REMOTE:-gdrive:Wellen-Produksi-Backup}"
RETENTION_DAYS="${RETENTION_DAYS:-7}"

TIMESTAMP="$(date -u +%Y%m%d_%H%M%S)"
STAGE_DIR="$BACKUP_ROOT/stage_$TIMESTAMP"
ARCHIVE="$BACKUP_ROOT/wellen-db_$TIMESTAMP.tar.gz"

mkdir -p "$STAGE_DIR" "$BACKUP_ROOT"
trap 'rm -rf "$STAGE_DIR"' EXIT

echo "[$(date -Is)] Mulai backup data dari $DATA_DIR"

# 1. Online backup SQLite memakai built-in node:sqlite (tanpa perlu install sqlite3 CLI)
node - "$DATA_DIR" "$STAGE_DIR" <<'NODE_EOF'
const fs = require("node:fs");
const path = require("node:path");
const { DatabaseSync } = require("node:sqlite");
const dataDir = process.argv[2];
const stageDir = process.argv[3];
for (const name of ["workspace.sqlite", "sj-workspace.sqlite"]) {
  const src = path.join(dataDir, name);
  if (!fs.existsSync(src)) continue;
  const dst = path.join(stageDir, name);
  const db = new DatabaseSync(src);
  try {
    const escapedDst = dst.replace(/'/g, "''");
    db.exec(`VACUUM INTO '${escapedDst}'`);
  } finally {
    db.close();
  }
  console.log("Backed up:", name);
}
NODE_EOF

# 2. Salin metadata penting (users & sync status)
for f in auth-users.json sync-status.json; do
  if [ -f "$DATA_DIR/$f" ]; then
    cp "$DATA_DIR/$f" "$STAGE_DIR/$f"
  fi
done

tar -czf "$ARCHIVE" -C "$STAGE_DIR" .
echo "[$(date -Is)] Arsip DB dibuat: $ARCHIVE ($(du -h "$ARCHIVE" | cut -f1))"

# 3. Upload ke Google Drive 5TB jika rclone sudah dikonfigurasi
if command -v rclone >/dev/null 2>&1; then
  REMOTE_NAME="${RCLONE_REMOTE%%:*}"
  if rclone listremotes | grep -qx "${REMOTE_NAME}:"; then
    rclone copy "$ARCHIVE" "${RCLONE_REMOTE}/db/"
    if [ -d "$DATA_DIR/photos" ]; then
      rclone copy "$DATA_DIR/photos" "${RCLONE_REMOTE}/photos/"
    fi
    echo "[$(date -Is)] Upload ke $RCLONE_REMOTE selesai."
  else
    echo "[$(date -Is)] WARN: remote rclone '${REMOTE_NAME}:' belum dikonfigurasi; backup lokal tetap tersimpan."
  fi
else
  echo "[$(date -Is)] WARN: rclone tidak ditemukan; backup lokal tetap tersimpan."
fi

# 4. Hapus arsip lokal yang lebih lama dari RETENTION_DAYS
find "$BACKUP_ROOT" -maxdepth 1 -name 'wellen-db_*.tar.gz' -mtime "+$RETENTION_DAYS" -delete
echo "[$(date -Is)] Backup selesai."
