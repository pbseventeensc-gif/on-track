#!/usr/bin/env bash
set -euo pipefail

# Bootstrap VM Ubuntu/Debian untuk tracking.wellen.id (Pusat, Pasar Minggu, Cikokol)
# Pemakaian: sudo bash /opt/wellen-tracking/deploy/tracking/setup-vm.sh

APP_DIR="${APP_DIR:-/opt/wellen-tracking}"
ENV_DIR="/etc/wellen-tracking"
ENV_FILE="$ENV_DIR/tracking.env"
SERVICE_USER="${SERVICE_USER:-wellen}"

if [ "$(id -u)" -ne 0 ]; then
  echo "Jalankan script ini dengan sudo."
  exit 1
fi

echo "==> 1. Install paket dasar (curl, git, nginx, ca-certificates)"
apt-get update -y
apt-get install -y curl git nginx ca-certificates

# Pastikan Node.js 22+ terpasang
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

# Tambah swap 1 GB jika RAM VM <= 1.2 GB (mis. e2-micro Always Free)
TOTAL_MEM_MB="$(awk '/MemTotal/ {print int($2/1024)}' /proc/meminfo)"
if [ "$TOTAL_MEM_MB" -le 1200 ] && [ ! -f /swapfile ]; then
  echo "==> RAM ${TOTAL_MEM_MB} MB terdeteksi; membuat swapfile 1 GB"
  fallocate -l 1G /swapfile || dd if=/dev/zero of=/swapfile bs=1M count=1024
  chmod 600 /swapfile
  mkswap /swapfile
  swapon /swapfile
  echo '/swapfile none swap sw 0 0' >> /etc/fstab
fi

echo "==> 2. Siapkan user & install dependencies"
id -u "$SERVICE_USER" >/dev/null 2>&1 || useradd --system --home "$APP_DIR" --shell /usr/sbin/nologin "$SERVICE_USER"
mkdir -p "$ENV_DIR"
chown -R "$SERVICE_USER:$SERVICE_USER" "$APP_DIR"
chmod 750 "$ENV_DIR"

if [ -f "$APP_DIR/package-lock.json" ]; then
  sudo -u "$SERVICE_USER" npm --prefix "$APP_DIR" ci --omit=dev || sudo -u "$SERVICE_USER" npm --prefix "$APP_DIR" install --omit=dev
else
  sudo -u "$SERVICE_USER" npm --prefix "$APP_DIR" install --omit=dev
fi

if [ ! -f "$ENV_FILE" ]; then
  cp "$APP_DIR/deploy/tracking/.env.example" "$ENV_FILE"
  chmod 640 "$ENV_FILE"
  chown root:"$SERVICE_USER" "$ENV_FILE"
  echo "==> File env baru dibuat di $ENV_FILE (silakan isi secret dari Vercel lalu restart service)."
else
  echo "==> $ENV_FILE sudah ada, tidak ditimpa."
fi

echo "==> 3. Pasang systemd service"
cp "$APP_DIR/deploy/tracking/wellen-tracking.service" /etc/systemd/system/wellen-tracking.service
systemctl daemon-reload
systemctl enable --now wellen-tracking

echo "==> 4. Pasang Nginx reverse proxy"
cp "$APP_DIR/deploy/tracking/nginx-tracking.wellen.id.conf" /etc/nginx/sites-available/tracking.wellen.id
ln -sf /etc/nginx/sites-available/tracking.wellen.id /etc/nginx/sites-enabled/tracking.wellen.id
rm -f /etc/nginx/sites-enabled/default
nginx -t
systemctl reload nginx

sleep 2
echo "==> 5. Cek healthz"
curl -fsS http://127.0.0.1:3200/healthz
echo ""
echo "========================================"
echo " Setup VM tracking.wellen.id SELESAI!   "
echo "========================================"
echo "1. Isi env      : sudo nano $ENV_FILE"
echo "2. Restart      : sudo systemctl restart wellen-tracking"
echo "3. Cek log      : sudo journalctl -u wellen-tracking -n 50 --no-pager"
echo "4. DNS Hostinger/Cloudflare : A record tracking.wellen.id -> IP Publik VM"
