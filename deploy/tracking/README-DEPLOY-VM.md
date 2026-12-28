# Panduan Deploy `tracking.wellen.id` ke VM Google Cloud (Always Free)

Satu VM `e2-micro` melayani ketiga cabang (**Pusat, Pasar Minggu, Cikokol**), file statis dashboard & kurir, serta 5 API Node.js (`/api/*`). Database tetap di **Firebase (`ontrack-fccb8`)** dan upload foto tetap ke **Google Drive 5TB (`pbseventensc@gmail.com`)**.

---

## 1. Setup VM (1 Perintah Sekali Jalan)

Login SSH ke VM `e2-micro` (akun `wellen.development@gmail.com`, region Always Free: `us-west1` / `us-central1` / `us-east1`, boot disk 30 GB `pd-standard`), lalu jalankan:

```bash
sudo git clone https://github.com/pbseventeensc-gif/on-track.git /opt/wellen-tracking && sudo bash /opt/wellen-tracking/deploy/tracking/setup-vm.sh
```

---

## 2. Isi Environment Variables (Salin dari Vercel)

Edit file env di VM:
```bash
sudo nano /etc/wellen-tracking/tracking.env
```
Isi nilai dari **Vercel → Project Settings → Environment Variables**:
- `FIREBASE_SERVICE_ACCOUNT_JSON` (1 baris JSON penuh)
- `FIREBASE_ACCOUNT_ADMIN_UIDS`
- `FIREBASE_SERVICE_ADMIN_UIDS`
- `RESEND_API_KEY` *(opsional, untuk laporan email harian)*
- `FONNTE_TOKEN` *(opsional, untuk laporan WhatsApp harian)*

Simpan, lalu restart:
```bash
sudo systemctl restart wellen-tracking && curl -fsS http://127.0.0.1:3200/healthz
```

---

## 3. Arahkan DNS Hostinger / Cloudflare

- Buat **A Record**:
  - **Host / Name:** `tracking`
  - **Value / Points to:** `<IP_PUBLIK_VM>`
- **Saran:** Gunakan **Cloudflare Free** di depan domain untuk HTTPS otomatis & cache asset statis di Indonesia.

---

## 4. Checklist Sebelum Matikan Vercel

1. **Firebase Console → Authentication → Settings → Authorized domains:** tambahkan `tracking.wellen.id`.
2. **Google Cloud Console → APIs & Services → Credentials (Maps API Key):** jika memakai HTTP referrer restriction, tambahkan `https://tracking.wellen.id/*`.
3. **Uji paralel** `https://tracking.wellen.id` untuk login 3 cabang, live GPS, Maps & Search, upload foto PoD, dan pengajuan servis armada.
4. Setelah web lancar, update URL `https://on-track-indol.vercel.app` di `app/src/main/java/com/kurirkita/MainActivity.kt`, `js/fleet_service.js`, dan `kurir.html`, rilis APK baru ke kurir, baru matikan Vercel.
