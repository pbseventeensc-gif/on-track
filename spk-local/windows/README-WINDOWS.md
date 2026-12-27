# Panduan Pemasangan Wellen Production di PC Windows

Paket ini **hanya berisi modul Produksi** (SPK, PPIC, Scheduling, Warehouse, Purchasing, QC, Dashboard Wall) — tanpa modul pengiriman, kurir, maupun Surat Jalan.

---

## 1. Persiapan
1. Install **Node.js 24 LTS** (Windows 64-bit) dari https://nodejs.org/.
2. Ekstrak file `wellen-produksi-windows.zip` ke folder tetap, misalnya:
   ```
   C:\WellenProduksi\
   ```
3. Pastikan PC Windows diatur **Never Sleep** di *Power & Sleep Settings*.

---

## 2. Jalankan Pertama Kali & Ganti Password
1. Klik dua kali **`START-PRODUKSI.bat`**.
2. Buka browser ke: `http://127.0.0.1:3100`
3. Login awal:
   - **Username**: `admin`
   - **Password**: `wellen2026`
4. **WAJIB segera ganti password** dengan menjalankan **`GANTI-PASSWORD.bat`** (bisa juga dipakai untuk menambah user baru).

Data otomatis disimpan di `C:\WellenProduksi\data\`:
- `workspace.sqlite` — database SPK & produksi
- `ocr-uploads\` — arsip foto/scan inbound
- `auth-users.json` — daftar user (password ter-hash `scrypt`)
- `agent-key.txt` — API key untuk `spk-watcher.ps1`
- `session-secret.txt` — secret cookie login

---

## 3. Pasang Auto-Start & Backup Harian
Klik kanan **`INSTALL-AUTOSTART.bat`** → **Run as Administrator**.
Dua jadwal otomatis dibuat di Task Scheduler:
- **`WellenProduksiServer`** — menjalankan server otomatis saat PC menyala.
- **`WellenProduksiBackup`** — backup `workspace.sqlite` + `ocr-uploads` setiap hari jam **23:00** ke `data\backups\YYYY-MM-DD\` (simpan 14 hari terakhir).

---

## 4. Sambungkan ke Cloudflare Tunnel (`https://produksi.wellen.id`)
1. Download & install `cloudflared-windows-amd64.msi` dari halaman Tunnel **`wellen-produksi`** di Cloudflare Zero Trust (`Networking → Tunnels → wellen-produksi → Overview → Windows 64-bit`).
2. Buka **Command Prompt / PowerShell (Run as Administrator)**, lalu jalankan perintah `cloudflared.exe service install <token>` dari halaman tersebut.
3. Setelah status tunnel menjadi **Healthy**, buka **`https://produksi.wellen.id`** dari HP atau cabang lain.

---

## 5. Hubungkan `spk-watcher.ps1` (di PC yang sama)
1. Salin `spk-local\windows\config.watcher-local.example.json` menjadi `spk-local\agent\config.json`.
2. Buka `C:\WellenProduksi\data\agent-key.txt`, salin isinya ke field `"apiKey"` pada `config.json`.
3. Biarkan `"serverUrl": "http://127.0.0.1:3100"` — karena server & watcher ada di PC yang sama, upload Excel berjalan lokal tanpa lewat internet dan tetap melewati login browser.
4. Sesuaikan `"watchFolder"` ke folder SPK Excel / NAS kantor.

---

## 6. (Opsional) Pindah Data Lama dari Mac
Jika ingin memindahkan database lama:
1. Hentikan server terlebih dahulu.
2. Salin `workspace.sqlite` (beserta `-wal`/`-shm` jika ada) dan folder `ocr-uploads\` ke `C:\WellenProduksi\data\`.
3. Jalankan kembali server.
