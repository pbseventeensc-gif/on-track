# SPK Workspace Lokal

Dokumen kebutuhan: [PRD SPK Import dan Produksi Localhost](docs/PRD-SPK-Import-Produksi-Localhost.md).

Implementasi localhost untuk import SPK, SKU barang jadi/BOM, stok Warehouse,
penjadwalan per pekerjaan, Purchasing, print QR, dan Dashboard Wall.
Tidak menggunakan atau menulis ke Firebase maupun API produksi.

## Menjalankan

Memerlukan Node.js 24 (menggunakan `node:sqlite` bawaan), tanpa instalasi dependency baru.

```sh
npm run local:spk
```

Buka **http://localhost:3100/spk-local/**. Dashboard Wtrack pada
http://localhost:3100/ juga menyediakan tautan sidebar ke modul ini.
Port 3000 tidak diambil alih karena saat implementasi dipakai server lain.

Untuk uji HP/komputer lain pada jaringan yang sama:

```sh
npm run local:spk:lan
```

Buka alamat IP komputer yang dicetak server, kemudian `/spk-local/`.
Cetak QR dari alamat IP tersebut; QR mengikuti origin saat dicetak.
Server harus tetap hidup agar QR dapat membuka detail. Ini workspace uji lokal;
mode LAN tidak memiliki sistem akun/peran produksi.

## Memulai pengujian

Lima SPK berlabel SAMPEL disediakan pada workspace awal. Tombol **Buat 5 SPK
sampel** membuatnya hanya saat diminta, bukan setiap server/browser dibuka.
**Hapus semua sampel** membersihkan SPK, SKU, bahan, PO, dan mutasi sampel, termasuk
sampel yang sudah diproses. Data nyata tidak ikut dihapus. Jika data nyata sudah
menggunakan SKU/bahan sampel, penghapusan diblokir sampai pemetaannya dipisahkan.

Tersedia pula lima file `samples/contoh-spk-001.xlsx` sampai `005.xlsx` untuk uji
import file/folder. File ini menghasilkan nomor CONTOH-EXCEL, terpisah dari data
SAMPEL tombol. Hapus dokumennya melalui tombol Hapus pada SPK Pool. File Excel
contoh tidak membawa BOM: pemetaan bahan dilakukan setelah import, seperti file nyata.
Generator sumbernya `samples/generate.cjs`.

Alur latihan:

1. SPK Pool: buka Item dan centang untuk merangkum baris ke panel atas.
2. SKU Barang Jadi: periksa SKU, satuan output, dan BOM. Qty bahan = qty pekerjaan
   × kebutuhan per satuan output. Gunakan satuan stok yang benar; konversi
   luas/panjang/roll dan allowance ditentukan pengguna, tidak ditebak dari teks ukuran.
3. Warehouse: isi saldo awal bahan yang belum diketahui. Stok maksimum master
   tidak pernah dianggap sebagai saldo fisik. Tombol salin master membaca master
   browser **sandbox Wtrack di origin yang sama**, tanpa membaca cloud. Browser
   pada port/origin lain memiliki penyimpanan terpisah.
4. Scheduling: drag kartu ke mesin atau klik Jadwalkan. Pilih operator master,
   tanggal, jam WIB, dan durasi. Reservasi opsional; Mulai mengeluarkan bahan.
5. Purchasing: daftar kekurangan muncul otomatis. Buat draft PO per supplier,
   isi harga/alamat/tanggal, lalu simpan dan konfirmasi. Terima sebagian atau seluruhnya.
   Print/Save as PDF untuk lampiran; Draft email membuka aplikasi email. Tidak ada
   email yang dikirim oleh server.
6. Update qty selesai, tambah tahap berikutnya bila diperlukan, lalu lihat Dashboard Wall.

## Aturan data

Dashboard Wall tersedia dari **Warehouse → Dashboard Wall** pada sidebar Wtrack,
atau langsung di `/spk-local/#wall`. Papan memakai warna Wellen (putih/arang,
merah, kuning), filter cabang berdasarkan mesin yang ditugaskan, serta tab
pekerjaan berjalan dan antrean. Pekerjaan tanpa mesin tampil pada Semua cabang.
Tombol **Atur tampilan** menyimpan judul, warna terang/gelap, jumlah baris,
interval pergantian halaman, dan aktivitas terbaru di perangkat/browser ini.
**Jeda** menghentikan pergantian halaman; pembaruan data tetap berjalan 5 detik.
Tombol **Layar penuh** atau F membuka fullscreen; P menjeda pergantian.
Tenggat dihitung per SPK, kendala bahan per pekerjaan, dan selesai hari ini
berdasarkan riwayat penyelesaian pekerjaan pada tanggal WIB. Papan menampilkan
peringatan bila pembaruan server terhenti. Data QC/reject dan shift yang belum
tersedia tidak dibuat menjadi angka rekaan.

- Nilai mesin Excel disimpan sebagai `machineRaw`; mesin penjadwalan terpisah.
- Baris kosong/subtotal/footer tidak menjadi item pengganti. Baris tidak valid
  dilaporkan. Nomor SPK yang tidak terbaca harus diisi dalam pratinjau.
- Preview mendukung centang dokumen; SPK yang sudah ada dilewati otomatis.
  Backend tetap menolak nomor duplikat, dan seluruh batch disimpan atomik.
- SKU barang jadi baru otomatis dibuat dari spesifikasi nama, ukuran, finishing,
  bahan sumber, dan satuan. SKU eksplisit dengan spesifikasi berbeda ditolak.
- Pemetaan ke bahan Warehouse harus disimpan sebagai BOM eksplisit per SKU barang
  jadi. Tidak memilih bahan otomatis berdasarkan kemiripan nama.
- Saldo belum diketahui berbeda dengan saldo nol dan kekurangan terukur.
- Reservasi mengurangi stok tersedia; Mulai mengurangi stok fisik sekali dan
  melepas reservasinya. Pembatalan tidak membuat retur fisik secara otomatis.
- Split menjaga total qty dan referensi baris induk, sebelum reservasi/pemakaian.
- Tahap lanjutan memiliki ketergantungan pada pekerjaan sebelumnya. BOM utama
  seluruh item dikeluarkan pada tahap pertama; tahap lanjutan tidak memotongnya ulang.
  Bahan tambahan yang diperlukan finishing perlu dicantumkan dalam BOM item.
- Operator harus aktif dan terdaftar untuk mesin/cabangnya. Jadwal mesin/operator
  yang bertabrakan ditolak. Operator berasal dari master Wtrack, bukan nama bebas.
- Draft/PO terbuka diperhitungkan terhadap kekurangan agar usulan tidak berulang.
  Saldo hanya bertambah saat penerimaan, bukan saat membuat PO.
- Progres SPK diringkas per item/tahap, dengan qty bagian split dihitung bersama.
  Centang ringkas tidak mengubah progres.
- Setiap perubahan mencatat riwayat waktu. Konflik versi antar tab/perangkat
  memuat ulang data dan meminta tindakan diulang.

## Penyimpanan dan batas lokal

Database: `.local-data/spk-local/workspace.sqlite` (WAL SQLite). Data bertahan
setelah restart server dan dibaca bersama pada mode LAN. Folder ini diabaikan Git
serta deployment Vercel. Modul tidak disalin ke `public/` atau aset APK.

Unduh backup JSON melalui sidebar untuk inspeksi/arsip. Belum tersedia pemulihan
backup melalui UI. Untuk backup database biner, hentikan server sebelum menyalin
folder `.local-data/spk-local/` lengkap; jangan hanya menyalin file utama saat WAL aktif.

Import diuji dengan template dan file latihan. Format Excel asli perusahaan yang
belum diberikan perlu dibandingkan dengan preview; parser tidak menjamin semua
layout bebas Excel. Salah sheet/header dilaporkan, bukan diterjemahkan dengan tebakan.
Data SPK legacy di localStorage lama tidak dimigrasikan/dihapus otomatis.

## Peta file

| Lokasi | Tanggung jawab |
| --- | --- |
| `server/http.cjs` | Route lokal, token perubahan, pembatasan file/body, backup |
| `server/store.cjs` | Transaksi SQLite, operasi SPK/SKU/stok/PO, validasi domain |
| `shared/import-parser.js` | Parser baris Excel murni, dipakai browser dan tes |
| `web/app.js` | State React, API, navigasi, helper UI |
| `web/pages/import.js` | Import file/folder, laporan, pratinjau |
| `web/pages/pool.js` | Daftar dokumen SPK dan detail item |
| `web/pages/products.js` | SKU barang jadi dan BOM |
| `web/pages/warehouse.js` | Saldo, reservasi, mutasi stok |
| `web/pages/schedule.js` | Drag pekerjaan ke lajur mesin dan daftar pekerjaan |
| `web/pages/purchasing.js` | Kekurangan bahan dan daftar PO |
| `web/pages/wall.js` | Production Dashboard / Floor Monitor |
| `web/pages/history.js` | Riwayat tindakan |
| `web/dialogs.js` | Form SKU/BOM, scheduling, split, progres, PO, email |
| `web/print.js` | Dokumen A4 SPK/pekerjaan/PO dan QR |
| `web/app.css` | Layout responsif dan media print |
| `vendor/` | React, SheetJS, QR, font, dan style ERP lokal |
| `samples/` | Lima Excel latihan dan generatornya |
| `reference/erp-source.md` | Jejak sumber desain/teknologi ERP |
| `../tests/spk-local.test.cjs` | Uji integritas parser dan seluruh alur domain/API |

## Verifikasi

```sh
node --test tests/spk-local.test.cjs tests/local-sandbox.test.cjs tests/local-lan.test.cjs
npm test
```

QA browser dilakukan pada Chrome headless dengan database terpisah di memori:
import XLSX, cek sumber mesin/footer, ringkas item, print QR/PDF, draft-konfirmasi PO,
penerimaan sebagian, drag mesin/operator, reservasi, pengeluaran, progres, QR deep link,
seluruh menu, mobile, dan penghapusan sampel yang mempertahankan import nyata.
Artefak lokal QA berada di `.artifacts/spk-local/` dan tidak masuk deployment.

Uji browser dapat diulang dari root repo bila Playwright Core dan Chrome tersedia:

```sh
SPK_PLAYWRIGHT_MODULE=/path/to/playwright-core \
SPK_CHROME_PATH='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' \
node spk-local/qa/browser-smoke.cjs
```

Tes ini membuat server/database sementara terpisah; tidak memakai database workspace
pada port 3100. Halaman diuji desktop 1440 px dan mobile 390 px. Folder import berisi
lima file XLSX diuji termasuk melewati nomor SPK yang sudah masuk.
