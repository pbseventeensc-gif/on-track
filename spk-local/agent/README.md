# SPK Watcher v2 — folder sumber tetap utuh

Watcher Windows membaca Excel SPK dari NAS lalu mengirim isinya melalui HTTPS ke server Wtrack. File asli **tidak dipindahkan, diubah, atau dihapus**. Folder `Terkirim`, `Duplikat`, dan `Gagal` dari watcher lama tidak dibaca ulang.

Ini tahap pembenahan watcher. Database server masih memakai implementasi lokal yang ada; paket ini **belum** memigrasikan database ke PostgreSQL, menguji kapasitas server 1.000 SPK, atau menerapkan login produksi.

## Upgrade dari watcher lama

1. Hentikan watcher lama dengan **Ctrl+C**. Jalankan satu watcher saja untuk folder sumber ini.
2. Simpan paket v2 di PC Windows, misalnya `C:\SPK-Agent\`. State dan log harus tersimpan di disk PC tersebut; jangan menjalankan agent dari folder NAS.
3. Salin `config.spk-dm.example.json` menjadi `config.json`. Isi `serverUrl` HTTPS dan `apiKey` yang masih berlaku. Jangan menimpa konfigurasi lama sebelum menyalin nilainya.
4. Isi `watchFolder` dengan **alamat yang benar-benar bisa dibuka lewat Windows Explorer**. Contoh berdasarkan folder pada tangkapan layar:
   ```json
   "watchFolder": "\\\\NasWellenDM\\Data_Spk\\SPK DM"
   ```
   Nama host/share tersebut masih perlu dicocokkan di PC Anda. Jangan menambahkan `spk-local` bila file Excel sebenarnya berada langsung di `SPK DM`.
5. Jalankan `JALANKAN-WATCHER.bat`. Pada awal pertama, semua Excel yang sudah ada dicatat sebagai **baseline** dan **tidak dikirim**. Setelah itu file baru dan revisi akan dikirim otomatis. Tunggu baseline selesai sebelum mulai menyimpan pekerjaan baru.
6. Jalankan `LIHAT-STATUS.bat` untuk melihat jumlah baseline, pending, sent, unchanged, dan rejected.

Default baseline meliputi semua file yang ada, termasuk SPK aktif yang sudah berada di folder. Bila ada pekerjaan lama yang memang harus masuk, lakukan import manual file terpilih atau import awal terpisah seperti di bawah. Tidak ada daftar pengecualian khusus untuk dua SPK yang pernah dihapus.

**Penting:** data v1 di `Terkirim` tidak dipindahkan kembali secara otomatis. File yang sudah ada sebelum v2 dimulai tidak dikirim tanpa sengaja. Bila file baseline kemudian benar-benar direvisi, isinya dianggap pekerjaan baru untuk dikirim.

## Pengaturan yang dianjurkan

```json
{
  "serverUrl": "https://GANTI-DENGAN-SERVER-WTRACK",
  "apiKey": "GANTI-DENGAN-API-KEY-AGENT",
  "watchFolder": "\\\\NasWellenDM\\Data_Spk\\SPK DM",
  "designerName": "",
  "pollIntervalSeconds": 5,
  "stabilitySeconds": 5,
  "firstRunMode": "ignoreExisting",
  "includeSubfolders": false,
  "maxFilesPerCycle": 10,
  "retryBaseSeconds": 10,
  "requestTimeoutSeconds": 30
}
```

- `ignoreExisting`: baseline sekali pada startup pertama, bukan setiap restart.
- `includeSubfolders`: `false` membaca Excel langsung di folder. Gunakan `true` hanya bila SPK memang tersimpan di subfolder. Folder arsip watcher lama tetap dikecualikan.
- `maxFilesPerCycle`: maksimum percobaan upload per siklus, berurutan (default 10). Tidak ada upload paralel yang membanjiri server.
- `stabilitySeconds`: tunggu ukuran/waktu modifikasi berhenti berubah dan file bisa dibaca eksklusif; Excel yang masih mengunci file akan ditunggu.
- `designerName`: opsional; jika kosong, memakai nama PC seperti sebelumnya. Server tetap mengutamakan designer yang terbaca dari Excel.
- `stateDirectory`: opsional, lokasi absolut **disk lokal PC** untuk state. Default `.watcher-state` di sebelah `config.json`.

Tidak perlu memasang Node atau Python pada PC watcher. `JALANKAN-WATCHER.bat` menggunakan Windows PowerShell bawaan. Versi skrip ditulis untuk PowerShell 5.1; uji otomatis dapat dijalankan dengan PowerShell lintas platform. Validasi akses SMB dan file lock Excel tetap perlu dilakukan di Windows kantor.

## Restart, revisi, dan internet putus

State disimpan sebelum upload dan setelah server mengonfirmasi berhasil. State mencatat identitas file, SHA-256, status, waktu retry, serta nomor SPK dari respons server.

- Restart melanjutkan antrean; file yang telah berhasil tidak dikirim lagi.
- Perubahan metadata saja tidak menyebabkan upload bila isi file tetap sama.
- Revisi dikirim sebagai update; server menentukan perubahan berdasarkan nomor SPK dan aturan produksinya.
- Koneksi terputus/5xx: antrean berhenti sementara lalu retry dengan jeda yang bertambah, maksimum 5 menit. File tetap ada di sumber.
- 429: menghormati `Retry-After` berbentuk detik (maksimum 1 jam).
- 401/403: jeda 5 menit agar API key salah tidak membanjiri server. Perbaiki `apiKey` lalu restart watcher bila ingin segera lanjut.
- 400/413/415/422: status `rejected`, disertai alasan; tidak diulang terus-menerus. Perbaiki/simpan file untuk mencoba lagi.
- Respons 200 berupa halaman HTML tunnel/login tidak dihitung sebagai pengiriman berhasil.
- Maksimum ukuran file 10 MB, sesuai batas API.

Antrean mencatat file di folder sumber; jangan menghapus file yang masih pending. Jika file direvisi sebelum berhasil dikirim, watcher akan mengirim versi terakhir setelah stabil.

URL tunnel boleh diperbarui di `config.json` dan watcher direstart: antrean tetap mengikuti folder sumber. Pastikan alamat baru menunjuk **workspace Wtrack yang sama**. Jika pindah ke database baru, migrasikan database beserta riwayatnya; file yang sudah sent tidak diunggah ulang otomatis hanya karena URL berubah.

Jangan hapus `.watcher-state`, jangan ganti penulisan alamat folder dari hostname ke IP tanpa memindahkan state dengan benar, dan jangan menjalankan dua watcher dari PC/folder agent berbeda untuk sumber yang sama. Lock otomatis mencegah proses ganda yang memakai lokasi state yang sama, bukan seluruh jaringan.

## Import awal file arsip yang memang dibutuhkan

Tidak perlu memuat semua arsip agar watcher harian berjalan. Untuk riwayat lama, pilih rentang/pekerjaan aktif lebih dulu. Jika seluruh 1.000 file benar-benar diperlukan:

1. Lakukan uji kapasitas server pada salinan database terlebih dahulu. Batasi akses tulis saat import awal.
2. Buat `config.import-awal.json` dengan folder sumber dan server yang sama, tetapi:
   ```json
   "firstRunMode": "importExisting",
   "stateDirectory": "C:\\SPK-Agent\\state-import-awal",
   "maxFilesPerCycle": 10
   ```
3. Hentikan watcher harian. Jalankan:
   ```powershell
   powershell -NoProfile -ExecutionPolicy Bypass -File .\spk-watcher.ps1 -ConfigPath .\config.import-awal.json
   ```
4. Pantau status sampai tidak ada pending. Periksa rejected dan peringatan server. Ini mode yang sengaja mengirim file lama, termasuk SPK yang ada lagi di sumber setelah pernah dihapus dari database.
5. Hentikan import awal, lalu jalankan watcher harian. Jangan menghapus state import awal bila proses belum selesai.

Mode import awal mempunyai antrean sendiri dan bisa dilanjutkan setelah restart. Mengubah `firstRunMode` pada konfigurasi harian yang sudah memiliki baseline tidak memaksa semua baseline diunggah ulang.

## Lokasi catatan

Di `.watcher-state/<identitas-folder>/`:

- `state.json`: antrean dan hasil; disimpan dengan penggantian file atomik.
- `state.json.bak`: salinan state sebelumnya untuk pemulihan otomatis bila state utama rusak.
- `status.json`: ringkasan siklus terakhir; cocok untuk pengecekan operasional.
- `watcher.log`: aktivitas tanpa mencetak API key.
- `watcher.lock`: pengunci satu proses pada state tersebut; dilepas ketika watcher berhenti.

Jika kedua state rusak, watcher berhenti dan meminta pemulihan; tidak diam-diam menginisialisasi ulang. Backup folder agent/state secara rutin pada media lain. API key tetap hanya berada dalam config lokal; jangan membagikan config yang sudah diisi.

## Pengujian pengembang

```sh
SPK_PWSH_PATH=/path/to/pwsh node --test tests/spk-watcher.test.cjs
node --test tests/spk-auto-import.test.cjs
```

Tes watcher menggunakan folder sementara dan server khusus pengujian. Tidak mengirim file ke server operasional.

## Watcher gabungan SPK + Surat Jalan

Gunakan `config.gabungan.example.json` untuk dua sumber sekaligus, lalu jalankan `JALANKAN-WATCHER.bat` seperti biasa. File peluncur kini memakai `wellen-watcher.ps1`; konfigurasi v2 satu folder tetap didukung. Core `spk-watcher.ps1` harus ikut disalin, tetapi tidak perlu dijalankan di jendela kedua.

Dokumentasi server, perilaku Admin SJ, dan pemakaian paket gabungan: `sj-local/README.md` pada proyek, atau `PANDUAN-GABUNGAN.md` pada ZIP paket Windows. Jalankan server dengan `npm run local:imports` agar penerima SJ dan SPK sama-sama aktif.
