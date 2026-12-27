#!/usr/bin/env bash
set -euo pipefail

# Bootstrap VM Ubuntu/Debian untuk produksi.wellen.id
# Pemakaian: sudo bash /opt/wellen-produksi/deploy/produksi/setup-vm.sh

APP_DIR="${APP_DIR:-/opt/wellen-produksi}"
DATA_DIR="${DATA_DIR:-/var/lib/wellen-produksi}"
ENV_DIR="/etc/wellen-produksi"
ENV_FILE="$ENV_DIR/produksi.env"
SERVICE_USER="${SERVICE_USER:-wellen}"

if [ "$(id -u)" -ne 0 ]; then
  echo "Jalankan script ini dengan sudo."
  exit 1
fi

echo "==> 1. Install paket dasar (curl, git, nginx, rclone)"
apt-get update -y
apt-get install -y curl git nginx rclone ca-certificates

# Pastikan Node.js 22+ terpasang (dibutuhkan untuk node:sqlite)
NEED_NODE=1
if command -v node >/dev/null 2>&1; then
  MAJOR="$(node -v | sed 's/^v//' | cut -d. -f1)"
  if [ "$MAJOR" -ge 22 ]; then
    NEED_NODE=0
    echo "Node.js $(node -v) sudah terpasang."
  fi
fi
if [ "$NEED_NODE" -eq 1 ]; then
  echo "==> Install Node.js 22 LTS"
  curl -fsSL https://deb.nodesource.com/setup_22.x | bash -
  apt-get install -y nodejs
fi

# Opsional: tambah swap 1 GB jika RAM VM <= 1.2 GB (mis. e2-micro Always Free)
TOTAL_MEM_MB="$(awk '/MemTotal/ {print int($2/1024)}' /proc/meminfo)"
if [ "$TOTAL_MEM_MB" -le 1200 ] && [ ! -f /swapfile ]; then
  echo "==> RAM ${TOTAL_MEM_MB} MB terdeteksi; membuat swapfile 1 GB"
  fallocate -l 1G /swapfile || dd if=/dev/zero of=/swapfile bs=1M count=1024
  chmod 600 /swapfile
  mkswap /swapfile
  swapon /swapfile
  echo '/swapfile none swap sw 0 0' >> /etc/fstab
fi

echo "==> 2. Siapkan user & folder data terpisah"
id -u "$SERVICE_USER" >/dev/null 2>&1 || useradd --system --home "$DATA_DIR" --shell /usr/sbin/nologin "$SERVICE_USER"
mkdir -p "$DATA_DIR/photos" "$ENV_DIR" /var/backups/wellen-produksi
chown -R "$SERVICE_USER:$SERVICE_USER" "$DATA_DIR" "$APP_DIR"
chmod 750 "$ENV_DIR"

if [ ! -f "$ENV_FILE" ]; then
  AGENT_KEY="spk_$(openssl rand -hex 20)"
  SESSION_SECRET="$(openssl rand -hex 32)"
  cat > "$ENV_FILE" <<EOF
HOST=127.0.0.1
PORT=3100
NODE_ENV=production
SPK_DATA_DIR=$DATA_DIR
SPK_DISABLE_WATCHER_AUTOGEN=1
SPK_AGENT_KEY=$AGENT_KEY
SPK_SESSION_SECRET=$SESSION_SECRET
SPK_ADMIN_USER=admin
SPK_ADMIN_PASS=wellen2026
EOF
  chmod 640 "$ENV_FILE"
  chown root:"$SERVICE_USER" "$ENV_FILE"
  echo "==> File env baru dibuat di $ENV_FILE"
  echo "    SPK_AGENT_KEY baru: $AGENT_KEY"
  echo "    (Simpan key ini untuk config.json Watcher Windows DM 2!)"
else
  echo "==> $ENV_FILE sudah ada, tidak ditimpa."
fi

echo "==> 3. Pasang systemd service"
cp "$APP_DIR/deploy/produksi/wellen-produksi.service" /etc/systemd/system/wellen-produksi.service
systemctl daemon-reload
systemctl enable --now wellen-produksi

echo "==> 4. Pasang Nginx reverse proxy"
cp "$APP_DIR/deploy/produksi/nginx-produksi.wellen.id.conf" /etc/nginx/sites-available/produksi.wellen.id
ln -sf /etc/nginx/sites-available/produksi.wellen.id /etc/nginx/sites-enabled/produksi.wellen.id
rm -f /etc/nginx/sites-enabled/default
nginx -t
systemctl reload nginx

echo "==> 5. Pasang cron backup malam (02:00 WIB / 19:00 UTC)"
chmod +x "$APP_DIR/deploy/produksi/backup-to-gdrive.sh"
CRON_LINE="0 19 * * * SPK_DATA_DIR=$DATA_DIR $APP_DIR/deploy/produksi/backup-to-gdrive.sh >> /var/log/wellen-backup.log 2>&1"
(crontab -l 2>/dev/null | grep -v "backup-to-gdrive.sh"; echo "$CRON_LINE") | crontab -

echo ""
echo "========================================"
echo " Setup VM produksi.wellen.id SELESAI!   "
echo "========================================"
echo "1. Cek healthz  : curl -fsS http://127.0.0.1:3100/healthz"
echo "2. Setup Drive  : rclone config (beri nama remote: gdrive)"
echo "3. Ganti pass   : sudo -u $SERVICE_USER SPK_DATA_DIR=$DATA_DIR node $APP_DIR/spk-local/server/standalone.cjs --set-all-passwords <PASSWORD_KUAT>"
echo "4. Cloudflare   : arahkan A record produksi.wellen.id -> IP Publik VM (mode Proxied/SSL Full)"
