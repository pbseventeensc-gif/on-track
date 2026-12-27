# Panduan Deploy `produksi.wellen.id` ke VM Google Cloud

Arsitektur beta ini dirancang **Rp 0 biaya tambahan**, tanpa Neon/R2, dengan seluruh data di **1 folder (`/var/lib/wellen-produksi`)** dan seluruh rahasia di **1 file (`/etc/wellen-produksi/produksi.env`)** agar mudah pindah akun GCP kapan saja.

---

## 1. Setup VM Pertama Kali (1× Saja)

1. Login SSH ke VM Ubuntu/Debian (mis. `e2-micro` Always Free atau VM yang sudah ada).
2. Clone repository ke `/opt/wellen-produksi`:
   ```bash
   sudo git clone https://github.com/<ORG>/<REPO>.git /opt/wellen-produksi
   ```
3. Jalankan script setup:
   ```bash
   sudo bash /opt/wellen-produksi/deploy/produksi/setup-vm.sh
   ```
   Script ini otomatis:
   - Memasang **Node.js 22 LTS**, **Nginx**, dan **rclone** (serta swap 1 GB jika RAM kecil).
   - Membuat folder data terpisah `/var/lib/wellen-produksi` (berisi SQLite, `photos/`, `auth-users.json`, `sync-status.json`).
   - Membuat `/etc/wellen-produksi/produksi.env` dengan `SPK_AGENT_KEY` dan `SPK_SESSION_SECRET` acak baru.
   - Menjalankan service `wellen-produksi` via `systemd` dan reverse proxy Nginx.
   - Memasang cron backup harian setiap **02:00 WIB**.
4. Segera ganti password default `wellen2026`:
   ```bash
   sudo -u wellen SPK_DATA_DIR=/var/lib/wellen-produksi \
     node /opt/wellen-produksi/spk-local/server/standalone.cjs \
     --set-all-passwords "<PASSWORD_KUAT>"
   ```

---

## 2. Hubungkan Backup ke Google Drive 5TB

Jalankan sekali di VM:
```bash
sudo rclone config
```
- Pilih `n` (New remote), beri nama **`gdrive`**.
- Pilih storage **`drive`** (Google Drive), ikuti autentikasi OAuth akun Google pemilik 5TB.
- Uji backup manual:
  ```bash
  sudo /opt/wellen-produksi/deploy/produksi/backup-to-gdrive.sh
  ```

---

## 3. Arahkan Domain di Cloudflare

- Buat / ubah **A record** `produksi.wellen.id` → **IP Publik VM**.
- Nyalakan proxy Cloudflare (awan oranye) dan set SSL/TLS ke **Flexible** (atau pasang Certbot di VM untuk mode **Full Strict**).

---

## 4. Aktifkan Auto-Deploy dari GitHub (Termasuk dari HP)

Workflow sudah siap di [.github/workflows/deploy-produksi.yml](../../.github/workflows/deploy-produksi.yml).
Tambahkan secrets di **GitHub → Settings → Secrets and variables → Actions**:
- `VM_HOST` = IP Publik VM
- `VM_USER` = user SSH VM (yang punya izin `git` & `sudo systemctl restart wellen-produksi`)
- `VM_SSH_KEY` = private key SSH untuk deploy
- `VM_PORT` *(opsional)* = `22`
- `VM_APP_DIR` *(opsional)* = `/opt/wellen-produksi`

Setiap ada `push` / merge PR ke `main` pada folder produksi, GitHub Actions akan menjalankan tes otomatis lalu deploy & restart server di VM.

---

## 5. Update 1× PC Windows DM 2

Buka `config.json` di folder Watcher Windows (`spk-local/agent/`):
- `serverUrl`: `"https://produksi.wellen.id"`
- `apiKey`: salin `SPK_AGENT_KEY` baru dari `/etc/wellen-produksi/produksi.env` di VM.
- Restart `JALANKAN-WATCHER.bat`.

Status koneksi PC Windows akan tampil otomatis di header atas dashboard sebagai **`Sync Windows: <waktu relatif>`**.

---

## 6. Migrasi Foto Base64 Lama (Jika Ada Data Lama)

Jika Anda menyalin `workspace.sqlite` lama yang masih berisi foto base64:
```bash
sudo systemctl stop wellen-produksi
sudo -u wellen SPK_DATA_DIR=/var/lib/wellen-produksi \
  node /opt/wellen-produksi/spk-local/server/standalone.cjs --migrate-photos
sudo systemctl start wellen-produksi
```

---

## 7. Pindah ke Akun Google Cloud Baru (~15–30 Menit)

Karena semua data & secret terpisah dari repo:
1. Jalankan `setup-vm.sh` di VM akun baru.
2. Stop service di VM lama, salin `/var/lib/wellen-produksi` dan `/etc/wellen-produksi/produksi.env` ke VM baru (atau restore dari backup `gdrive:Wellen-Produksi-Backup`).
3. Start service di VM baru & pastikan `curl -fsS http://127.0.0.1:3100/healthz` OK.
4. Ganti **A record** `produksi.wellen.id` di Cloudflare dari IP VM lama → IP VM baru.
5. Update secret `VM_HOST` (dan `VM_SSH_KEY` bila berbeda) di GitHub.
6. **PC Windows DM 2 tidak perlu diubah sama sekali.**
