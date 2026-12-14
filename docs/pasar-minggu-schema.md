# Skema Akun & Data — Cabang Pasar Minggu (Wtrack)

Dokumen ini menjadi acuan saat membuat akun **Admin Kurir Cabang Pasar Minggu**, **Kurir Barang**, dan **Kurir Tukar Faktur** di Firebase Authentication, Firestore, dan Realtime Database.

> **Catatan Aplikasi Kurir:** Kurir Cabang Pasar Minggu menggunakan **PWA (`/kurir.html`)** agar pembaruan langsung aktif tanpa menunggu rilis Google Play Store. File APK Android (`app/`) tidak diubah.

---

## 1. Template Dokumen Firestore `users/{uid}`

### A. Admin Kurir Cabang Pasar Minggu
```json
{
  "email": "admin.pasarminggu@wellenprint.com",
  "name": "Admin Kurir Pasar Minggu",
  "role": "admin_pasar_minggu",
  "branchId": "pasar_minggu",
  "branchName": "Pasar Minggu"
}
```
- **Hak akses menu**: `Dashboard`, `Live Tracking`, `Manual Dispatch`, `Delivery Order (Pool)`, `PoD Photo Archive`, `Daily Courier Audit` (khusus Pasar Minggu), `Customers`, `Settings`.
- **Ditutup**: `Delivery Order Import (import-sj)`, `Drivers Chat`, `Fleet Inventory`, `Courier Performance (KPI)`, `Shipping Report`, dan modul produksi ERP.
- **Isolasi data**: Hanya melihat trip dan kurir milik `branchId: "pasar_minggu"`.

### B. Kurir Barang — Cabang Pasar Minggu
```json
{
  "email": "kurir1.pasarminggu@wellenprint.com",
  "name": "Nama Kurir Barang",
  "role": "kurir",
  "vehicleType": "motor",
  "courierType": "barang",
  "branchId": "pasar_minggu",
  "branchName": "Pasar Minggu"
}
```
*(Untuk driver mobil, isi `"role": "driver"` dan `"vehicleType": "mobil"`.)*

### C. Kurir Tukar Faktur — Cabang Pasar Minggu
```json
{
  "email": "faktur1.pasarminggu@wellenprint.com",
  "name": "Nama Kurir Tukar Faktur",
  "role": "kurir",
  "vehicleType": "motor",
  "courierType": "tukar_faktur",
  "branchId": "pasar_minggu",
  "branchName": "Pasar Minggu"
}
```

---

## 2. Skema Dokumen Tugas `trips/{tripId}`

| Field | Nilai Antar Barang | Nilai Tukar Faktur |
|---|---|---|
| `branchId` | `"pasar_minggu"` | `"pasar_minggu"` |
| `taskType` | `"barang"` | `"tukar_faktur"` |
| `fakturNote` | `""` | Catatan berkas (mis. `"Faktur Pajak, Kwitansi, SJ Balik"`) |
| `isEmergencyCrossAssignment` | `false` (atau `true` jika lintas tipe) | `false` (atau `true` jika lintas tipe) |

- **Bantuan Darurat**: Admin tetap dapat menugaskan Kurir Barang ke tugas `tukar_faktur` atau sebaliknya; sistem menampilkan badge info **Mode Bantuan Darurat** tanpa memblokir dispatch.

---

## 3. Checklist Aktivasi Akun Baru (Firebase)

1. Buat user Email/Password di **Firebase Authentication** dan salin `UID`.
2. Buat dokumen `users/{uid}` di **Firestore** sesuai template di atas.
3. Tambahkan `UID` tersebut ke allowlist `.read` dan `.write` di `database.rules.json`, lalu deploy RTDB rules (`firebase deploy --only database`).
4. Untuk kurir Pasar Minggu, buka URL **`/kurir.html`** di Chrome Android lalu pilih **Add to Home Screen / Install App**.
