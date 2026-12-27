# PRD — SPK Import dan Alur Produksi Lokal

| Informasi | Nilai |
| --- | --- |
| Produk | Wtrack — SPK Workspace Lokal |
| Versi dokumen | 1.0 |
| Tanggal | 18 November 2026 — Asia/Jakarta |
| Status | Acuan kebutuhan yang disetujui dan baseline implementasi awal |
| Lingkungan tahap pertama | Localhost; LAN untuk uji perangkat dalam jaringan yang sama |
| Alamat pengujian | http://localhost:3100/spk-local/ |
| Folder implementasi | `spk-local/` dalam repository Wtrack |
| Referensi tampilan | ERP/Dashboard — Production Scheduling dan Dashboard Wall |

## 1. Ringkasan produk

SPK Workspace menghubungkan dokumen Surat Perintah Kerja dari Excel dengan item
barang jadi, kebutuhan bahan Warehouse, penjadwalan mesin/operator, Purchasing,
serta pemantauan progres. Satu SPK dapat mempunyai banyak item; setiap item dapat
mempunyai pembagian kuantitas dan beberapa tahap produksi.

Tahap pertama dipakai untuk pengujian lokal dengan lima SPK sampel yang dapat
dihapus dan dibuat kembali melalui tindakan pengguna. Data, stok, dan transaksi
uji terpisah dari Firebase serta API produksi Wtrack.

Dokumen ini membedakan kebutuhan produk, kemampuan implementasi awal, dan pekerjaan
lanjutan. Persetujuan skema tidak berarti seluruh fitur lanjutan ERP sudah selesai
atau sistem sudah siap untuk operasi produksi.

## 2. Masalah yang diselesaikan

1. Mesin hasil import dapat tergantikan pilihan mesin master, sehingga sumber
   Excel dan penempatan produksi menjadi sulit dibedakan.
2. Baris catatan, footer, atau data contoh dapat terlihat sebagai item pekerjaan.
3. Daftar per item tidak cukup untuk mengelola import massal berdasarkan dokumen SPK.
4. Nama barang jadi belum cukup untuk menentukan SKU bahan yang benar per baris.
5. Kebutuhan beberapa SPK dapat menggunakan stok yang sama tanpa pencadangan.
6. Kekurangan bahan belum terhubung ke daftar pembelian dan dokumen PO.
7. Penempatan multi mesin, operator, pembagian qty, serta progres perlu satu sumber data.
8. Pengguna memerlukan dokumen cetak ber-QR dan tampilan pemantauan seperti ERP.

## 3. Tujuan dan indikator keberhasilan

| Tujuan | Indikator penerimaan |
| --- | --- |
| Import sesuai sumber | Item valid, mesin sumber, qty, dan satuan sesuai Excel; tidak ada item pengganti otomatis |
| Pengelolaan per SPK | Satu nomor SPK menjadi satu dokumen dengan banyak baris detail |
| Ketepatan bahan | Setiap item memiliki SKU barang jadi dan BOM eksplisit menuju SKU bahan Warehouse |
| Integritas stok | Import tidak mengurangi stok; pengeluaran pekerjaan yang sama tidak tercatat dua kali |
| Integritas split | Jumlah qty seluruh bagian sama dengan qty pekerjaan asal |
| Integritas jadwal | Benturan waktu mesin/operator dan pelanggaran urutan tahap ditolak |
| Tindak lanjut kekurangan | Kebutuhan terukur muncul di Purchasing dan dapat menjadi draft PO per supplier |
| Keterlacakan | Pekerjaan, pengeluaran bahan, dan PO terhubung ke SPK/item terkait |
| Pemantauan | Progres dan hambatan terlihat di Pool, Scheduling, serta Dashboard Wall |
| Kemudahan latihan | Lima sampel bisa dibuat, dihapus, dan dibuat ulang tanpa menghapus data lain |
| Ketahanan data lokal | Restart server tidak menghilangkan dokumen dan transaksi yang tersimpan |

Target volume, waktu respons maksimum, serta hasil uji penerimaan pengguna akan
ditetapkan setelah contoh Excel dan beban operasional nyata tersedia. Dokumen ini
tidak menetapkan angka performa yang belum diuji.

## 4. Pengguna dan tanggung jawab

| Pengguna | Tanggung jawab |
| --- | --- |
| Admin SPK | Import dokumen, memeriksa preview, memastikan identitas dan item SPK |
| PPIC / penjadwal | Memetakan pekerjaan, membagi qty/tahap, memilih mesin/operator dan waktu |
| Warehouse | Memelihara SKU bahan, saldo awal, pengeluaran, penerimaan, serta retur fisik |
| Purchasing | Memeriksa kekurangan, supplier, harga, PO, dan tindak lanjut pengiriman |
| Operator produksi | Menjalankan pekerjaan dan mencatat qty selesai |
| Supervisor / manajemen | Memantau progres, keterlambatan, mesin, dan hambatan bahan |

Pembagian di atas adalah tanggung jawab bisnis. Implementasi localhost saat ini
belum membatasi akses berdasarkan akun/peran dan belum mencatat identitas pengguna
terautentikasi pada setiap tindakan. Pengaturan akses menjadi kebutuhan sebelum
pemakaian produksi.

## 5. Cakupan tahap pertama

### Termasuk

- Import satu/banyak file serta folder Excel, dengan preview sebelum simpan.
- SPK Pool berbasis dokumen dan detail item yang dapat diringkas.
- SKU barang jadi, satuan output, serta BOM bahan per SKU.
- Master bahan lokal, saldo fisik, reservasi, pengeluaran, penyesuaian, dan retur.
- Penjadwalan pekerjaan per item/bagian/tahap ke mesin dan operator master.
- Daftar kekurangan, draft PO, konfirmasi, penerimaan sebagian/penuh, dan pembatalan PO.
- Print/PDF SPK, pekerjaan, dan PO; QR SPK/pekerjaan; draft isi email PO.
- Progres, riwayat tindakan, Production Dashboard, dan Floor Monitor.
- Data SQLite lokal, ekspor backup JSON, serta lima SPK sampel yang dapat dihapus.
- Font, warna, dan pola tabel mengikuti design system ERP.

### Di luar cakupan implementasi awal

- Deployment cloud, sinkronisasi stok produksi, atau perubahan APK.
- Pengiriman email otomatis dan pelampiran PDF otomatis ke email.
- Login serta pembatasan hak akses produksi.
- Seluruh fitur lanjutan ERP: grid timeline berskala menit, roster shift, kapasitas
  mesin paralel, ramalan beban, serta pengelolaan artwork.
- Perhitungan otomatis semua konversi ukuran bebas, roll, lembar, dan waste.
- Pembukuan biaya produksi, invoice supplier, hutang, dan pembayaran.
- Migrasi/penghapusan otomatis SPK lama di localStorage browser lain.
- Pemulihan backup melalui antarmuka.

## 6. Susunan menu

| Menu | Fungsi utama |
| --- | --- |
| SPK Import | Memilih sumber, membaca Excel, meninjau laporan, memilih dokumen, menyimpan |
| SPK Pool | Menampung dokumen SPK; membuka detail item, ringkas, print, dan hapus |
| SKU Barang Jadi | Memastikan SKU item, satuan output, serta pemetaan BOM |
| Production Scheduling | Antrean pekerjaan, lajur mesin, operator, waktu, split, dan progres |
| Warehouse | Master bahan, saldo, kebutuhan, reservasi, PO terbuka, dan mutasi |
| Purchasing | Kekurangan bahan, dokumen PO, penerimaan, print, serta draft email |
| Dashboard Wall | Ringkasan produksi dan keadaan mesin/pekerjaan |
| Riwayat Proses | Daftar perubahan menurut waktu dan referensi |

Preview import adalah tahap pemeriksaan. Daftar operasional dan detail pekerjaan
sesudah disimpan berada di SPK Pool dan menu turunannya.

## 7. Alur utama

```text
Folder / file Excel
        ↓
Preview + laporan baris + pemeriksaan nomor SPK
        ↓
SPK Pool → detail item → SKU barang jadi → BOM bahan Warehouse
        ↓                                      ↓
Antrean pekerjaan                     Pemeriksaan kebutuhan bahan
        ↓                              ├─ Belum dipetakan / saldo belum diketahui
Split qty / tambah tahap               ├─ Cukup → dapat direservasi
        ↓                              └─ Kurang → Purchasing → draft PO
Mesin + operator + tanggal/jam                            ↓
        ↓                                  Konfirmasi PO → penerimaan Warehouse
Terjadwal ←──────────────────────────── kesiapan bahan diperbarui
        ↓
Mulai → pengeluaran bahan → update qty → tahap berikutnya → selesai
        ↓
SPK Pool + Dashboard Wall + riwayat + print/QR
```

Penyusunan jadwal boleh dilakukan ketika bahan belum siap. Mulai produksi harus
memenuhi kesiapan bahan dan penyelesaian tahap pendahulunya.

## 8. Kebutuhan fungsional

### FR-01 — Import sesuai sumber

- Mendukung `.xlsx`, `.xls`, dan `.csv`; satu file, banyak file, atau folder.
- Memeriksa sheet yang tidak kosong dan mengenali tabel dari kolom item dan qty.
- Menyimpan mesin Excel sebagai nilai sumber terpisah dari mesin penjadwalan.
- Tidak mengisi mesin, customer, item, qty, atau satuan dengan data rekaan.
- Baris kosong, subtotal, dan footer yang dikenali tidak menjadi item.
- Baris/sheet tidak valid ditampilkan dalam laporan; simpan parsial item valid
  memerlukan tindakan eksplisit pengguna pada preview.
- Nomor SPK yang tidak terbaca harus diisi sebelum simpan.
- Qty sel numerik Excel dibaca dari angka asli agar format tampilan tidak
  mengubah nilai desimal menjadi ribuan atau sebaliknya.
- Menyimpan referensi file, sheet, baris Excel, dan data baris sumber.
- Layout Excel yang belum dikenali harus dilaporkan, bukan diterka.

**Penerimaan:** file dengan dua item dan footer menghasilkan dua item; mesin kosong
 tetap kosong; qty numerik `1.234` tetap `1.234` meskipun tampilan sel berbeda.

### FR-02 — Dokumen SPK dan duplikasi

- Mengelompokkan item berdasarkan nomor SPK yang terbaca.
- Mendukung pemilihan dokumen pada preview import massal.
- Nomor yang sudah tersimpan dilewati otomatis pada preview.
- Backend tetap menolak nomor duplikat; batch gagal tidak meninggalkan simpanan sebagian.
- Import ulang tidak menambah pekerjaan, kebutuhan bahan, atau pengeluaran untuk SPK yang sama.

**Penerimaan:** folder berisi lima SPK baru menghasilkan lima dokumen; import ulang
 tidak menambah dokumen/pekerjaan dan tidak mengubah stok.

### FR-03 — SPK Pool dan ringkasan item

- Baris utama menampilkan nomor SPK, customer/deadline, sumber, jumlah item, progres, dan aksi.
- Detail item dibuka per SPK.
- Item yang dicentang berpindah ke panel ringkasan yang dapat dibuka kembali di atas detail.
- Centang hanya mengatur tampilan, tidak berarti pekerjaan selesai, dihapus, atau dikeluarkan stoknya.
- Mendukung pencarian, print, serta penghapusan SPK sesuai aturan transaksi.

**Penerimaan:** item yang diringkas tetap ada setelah refresh dan dapat ditampilkan kembali.

### FR-04 — SKU barang jadi dan BOM

- Setiap baris SPK terhubung ke SKU barang jadi.
- SKU baru boleh dibuat otomatis bila sumber belum memiliki SKU.
- Pembentukan SKU memperhatikan nama, ukuran, finishing, bahan sumber, dan satuan;
  kesamaan nama saja tidak cukup untuk menyamakan barang.
- SKU eksplisit dengan spesifikasi berbeda harus ditolak untuk diperiksa pengguna.
- SKU barang jadi terpisah dari SKU bahan baku Warehouse.
- BOM memuat satu atau lebih SKU bahan dan kebutuhan per satuan output.
- Pengguna harus memastikan satuan output, satuan stok, konversi, dan allowance.
- Bahan tidak boleh dipilih otomatis hanya berdasarkan kemiripan nama.
- Perubahan BOM/satuan yang memengaruhi reservasi/pemakaian dibatasi agar transaksi lama tetap konsisten.

**Penerimaan:** Banner A dan Stiker B dapat mengambil SKU bahan yang berbeda pada
 masing-masing baris; split pekerjaan tetap menggunakan pemetaan item asal.

### FR-05 — Warehouse dan integritas stok

- Memiliki SKU bahan unik, nama, satuan stok, supplier, dan email supplier.
- Membedakan saldo belum diketahui dengan saldo nol.
- Stok maksimum bukan saldo fisik.
- Menampilkan saldo, reservasi, stok tersedia, kebutuhan aktif, PO terbuka, dan kekurangan.
- Mendukung saldo awal, penerimaan PO, pengeluaran pekerjaan, retur, dan penyesuaian beralasan.
- Import hanya menambah kebutuhan; tidak langsung mengurangi saldo fisik.
- Reservasi mencadangkan stok; Mulai mengeluarkan bahan satu kali dan melepas reservasi terkait.
- Pembatalan melepas reservasi, tetapi tidak membuat retur fisik secara otomatis.
- Detail pekerjaan dan cetaknya menampilkan SKU serta qty bahan yang perlu diambil.

**Penerimaan:** stok 30, kebutuhan pekerjaan 20; reservasi menghasilkan stok tersedia
 10 tanpa mengubah saldo. Mulai menghasilkan saldo 10 dan reservasi 0. Mulai ulang ditolak.

### FR-06 — Kekurangan dan Purchasing

- Kebutuhan beberapa SPK untuk SKU bahan yang sama dijumlahkan.
- Daftar kekurangan menampilkan bahan, qty, satuan, supplier, dan SPK terkait.
- Pemetaan atau saldo yang belum lengkap ditandai untuk dilengkapi; tidak dianggap nol secara diam-diam.
- Sistem menyiapkan draft PO per supplier dari kebutuhan yang belum tertutup.
- Draft dan PO terbuka diperhitungkan agar tidak membuat pesanan berulang.
- Harga, alamat, tanggal kebutuhan, dan informasi supplier diperiksa sebelum konfirmasi.
- Penerimaan dapat sebagian/penuh; hanya penerimaan yang menambah saldo.
- PO yang telah diterima sebagian tidak boleh dibatalkan seolah tidak pernah diterima.

**Penerimaan:** kebutuhan 20, saldo 5 menghasilkan draft qty 15. Draft tersebut
 menutup usulan kekurangan; menerima 5 menambah saldo menjadi 10 dan menyisakan pesanan 10.

### FR-07 — Form PO dan email

Form/hasil cetak memuat nomor dan tanggal PO, supplier/email, alamat kirim,
tanggal kebutuhan, SKU/nama bahan, qty, satuan, harga, subtotal, diskon, pajak,
total, ketentuan pembayaran, catatan, dan area pemeriksaan/paraf.

- Mendukung cetak A4 dan penyimpanan PDF melalui dialog print browser.
- Menyediakan subjek dan isi email yang bisa disalin atau dibuka melalui aplikasi email.
- Pengiriman serta penambahan lampiran dilakukan pengguna; tidak mengirim otomatis.

### FR-08 — Scheduling, split, dan tahapan

- Satu item menjadi pekerjaan yang dapat ditempatkan secara mandiri.
- Antrean dapat di-drag ke lajur mesin; tersedia tombol Jadwalkan sebagai alternatif.
- Penempatan menyimpan mesin, operator master, tanggal, jam WIB, durasi, dan catatan.
- Operator harus aktif serta terdaftar pada mesin/cabang yang dipilih.
- Benturan jadwal mesin/operator harus ditolak.
- Split kuantitas menghasilkan beberapa pekerjaan yang tetap merujuk item induk.
- Jumlah seluruh bagian wajib sama dengan qty asal dan setiap bagian harus positif.
- Split dilakukan sebelum reservasi/pemakaian dan sebelum membuat tahap turunannya.
- Tahap berurutan dibedakan dari split qty: cetak lalu cutting bukan penggandaan pesanan.
- Tahap berikutnya hanya dapat dimulai setelah tahap sebelumnya selesai.
- Implementasi awal mengeluarkan BOM utama pada tahap pertama; finishing yang
  memerlukan bahan tambahan dicantumkan dalam BOM item tersebut.

**Penerimaan:** qty 100 dapat dibagi menjadi 60 dan 40; total 110 ditolak. Mesin
 sumber tidak berubah ketika masing-masing bagian ditempatkan ke mesin produksi berbeda.

### FR-09 — Progres dan riwayat

- Pekerjaan mempunyai status antre, terjadwal, dikerjakan, selesai, atau dibatalkan.
- Qty selesai dicatat kumulatif dan tidak boleh melebihi target pekerjaan.
- Progres SPK merangkum pekerjaan menurut item/tahap dengan bagian split dihitung bersama.
- Kesiapan bahan ditampilkan terpisah dari status produksi.
- Setiap tindakan menyimpan waktu, jenis tindakan, dan referensi; pembatalan menyimpan alasan.
- Identitas pelaku terautentikasi merupakan pengembangan sebelum produksi.

**Penerimaan:** pekerjaan terjadwal dapat tetap bertanda bahan kurang; mencentang
 ringkasan item tidak mengubah persen progres.

### FR-10 — Print dan QR

- Semua SPK dapat dicetak bersama item, qty/satuan, mesin sumber, bahan, ukuran,
  finishing, jadwal, operator, serta area pemeriksaan.
- Pekerjaan/bagian dapat dicetak sendiri, termasuk daftar bahan Warehouse.
- SPK dan pekerjaan memiliki QR menuju detail berdasarkan identitas internal.
- Pergantian mesin tidak mengubah identitas pekerjaan.
- QR pekerjaan yang sudah dihapus/dibagi harus menampilkan informasi bahwa data
  tidak tersedia; pengguna dapat membuka kembali SPK dari Pool.
- QR memakai alamat server saat dicetak. Pengujian HP memerlukan alamat LAN yang
  dapat dijangkau, bukan alamat localhost milik komputer lain.

### FR-11 — Dashboard Wall

- Production Dashboard menampilkan SPK, customer, pekerjaan selesai, progres,
  deadline, keterlambatan yang dapat dikenali dari tanggal, serta hambatan bahan.
- Floor Monitor menampilkan mesin aktif/terjadwal, item SPK, tahap, operator,
  qty selesai/target, waktu, kesiapan bahan, dan jumlah pekerjaan berikutnya.
- Memakai data yang sama dengan modul operasional dan diperbarui berkala.
- Mendukung fullscreen. Implementasi awal melakukan refresh data setiap lima detik.

### FR-12 — Data latihan dan penghapusan

- Menyediakan minimal lima SPK sampel berlabel jelas, dengan item multi mesin dan contoh kekurangan bahan.
- Sampel dibuat melalui tombol khusus dan dapat dihapus massal termasuk transaksi sampelnya.
- Sampel yang dihapus tidak muncul kembali karena refresh/restart.
- Data selain sampel tetap ada. Ketergantungan data nyata pada SKU/bahan sampel harus dilepas sebelum penghapusan.
- Lima file Excel latihan tersedia untuk menguji import file/folder.
- Dokumen dari file latihan adalah import biasa dan dapat dihapus lewat aksi dokumen
  selama belum memiliki pengeluaran bahan. Labelnya dibedakan dari sampel tombol.

## 9. Struktur data konseptual

| Entitas | Informasi utama | Hubungan |
| --- | --- | --- |
| SPK | ID, nomor, customer, tanggal, deadline, sumber, penanda sampel | Mempunyai banyak item |
| Item SPK | ID, nama/ukuran/qty/satuan sumber, mesin/bahan sumber, finishing, lokasi sumber | Milik SPK; merujuk SKU barang jadi |
| SKU barang jadi | ID/SKU, spesifikasi, satuan output, status pemetaan | Memiliki banyak komponen BOM |
| Komponen BOM | SKU bahan, kebutuhan per satuan output | Menghubungkan barang jadi dan bahan Warehouse |
| SKU bahan | ID/SKU, nama, satuan, supplier/email, status saldo diketahui | Dipakai BOM, PO, dan mutasi |
| Pekerjaan | ID, SPK/item, qty, bagian/tahap, pendahulu, mesin/operator/waktu, progres, reservasi/pengeluaran | Banyak pekerjaan dapat merujuk satu item |
| Mesin | ID, nama, cabang, kategori, status | Berasal dari master mesin |
| Operator | ID, nama, cabang, mesin yang dapat dioperasikan, status | Berasal dari master operator |
| PO | ID/nomor, supplier, alamat, tanggal kebutuhan, status, pajak/diskon, catatan | Mempunyai banyak baris PO |
| Baris PO | SKU bahan, qty pesan/diterima, harga, referensi SPK | Merujuk bahan dan kebutuhan SPK |
| Mutasi stok | ID, SKU bahan, qty bertanda, jenis, waktu, referensi | Merujuk pekerjaan/PO/alasan transaksi |
| Riwayat | ID, waktu, tindakan, referensi, detail | Jejak perubahan workspace |

Semua identitas internal harus terpisah dari nama tampilan agar pergantian nama
atau penempatan tidak memutus hubungan antar data.

## 10. Aturan perhitungan

| Perhitungan | Aturan |
| --- | --- |
| Kebutuhan bahan pekerjaan | Qty pekerjaan × kebutuhan bahan per satuan output pada BOM |
| Saldo fisik | Jumlah seluruh mutasi masuk dan keluar bahan |
| Reservasi | Kebutuhan pekerjaan aktif yang telah dicadangkan dan belum dikeluarkan |
| Stok tersedia | Saldo fisik − reservasi |
| PO terbuka | Qty pesan − qty diterima pada PO yang tidak dibatalkan; termasuk draft |
| Kekurangan belum dipesan | Maksimum 0 atau kebutuhan aktif yang belum dikeluarkan − saldo fisik − PO terbuka |
| Saldo belum diketahui | Kekurangan belum dapat ditetapkan; tampil sebagai status data belum lengkap |
| Progres SPK | Rasio qty selesai per tahap, bagian split dihitung bersama; diringkas antar tahap dan item |

Kebutuhan aktif untuk perhitungan kekurangan sudah mencakup pekerjaan yang
terreservasi. Reservasi tidak dikurangkan sekali lagi dari saldo pada rumus
kekurangan total, agar kebutuhan tidak dihitung dua kali. Pekerjaan dibatalkan dan
bahan yang sudah dikeluarkan tidak menambah kebutuhan terbuka lagi.

## 11. Kebutuhan antarmuka dan teknis

- Font Inter untuk antarmuka dan JetBrains Mono untuk kode/identitas.
- Warna, jarak, tabel, tombol, badge, serta modal mengikuti design system ERP.
- Mendukung desktop dan layar mobile, dengan tabel lebar digulir pada wadahnya.
- Label status dan teks digunakan bersama warna agar informasi tidak bergantung pada warna saja.
- Data tidak hilang karena menutup browser atau restart server setelah tersimpan.
- Perubahan menggunakan transaksi dan pemeriksaan versi untuk menangani dua tab/perangkat.
- Kegagalan simpan ditampilkan kepada pengguna; hasil yang belum dikonfirmasi tidak dianggap tersimpan.
- Akses perubahan lokal memakai token sesi dan pemeriksaan origin.
- File database/kredensial tidak disajikan melalui route workspace.
- Font dan pustaka antarmuka disimpan lokal untuk mengurangi ketergantungan CDN saat penggunaan.

Implementasi awal menggunakan React 18.3.1 langsung, JavaScript, Node.js 24,
SQLite, SheetJS, serta QRCode.js. Halaman baru memakai design system dan teknologi
React yang sama dengan referensi ERP, tetapi tidak menyalin runtime template
`.dc.html` atau seluruh fitur ERP.

## 12. Penyimpanan dan batas lingkungan

- SQLite: `.local-data/spk-local/workspace.sqlite` beserta berkas WAL terkait.
- Server lokal: `npm run local:spk`; LAN: `npm run local:spk:lan`.
- Data persisten SPK berbeda dari data SJ sandbox LAN yang dapat berada di memori.
- Master browser hanya dapat disalin dari origin yang sama. Port 3000 dan 3100,
  serta alamat localhost dan IP LAN, merupakan origin penyimpanan browser berbeda.
- Stok maksimum master yang disalin tidak diubah menjadi saldo stok.
- Backup JSON tersedia untuk ekspor/arsip; pemulihan melalui UI belum tersedia.
- Database, modul lokal, dan artefak QA dikecualikan dari deployment yang disiapkan.
- Modul tidak disalin ke `public/` atau aset Android pada tahap ini.

## 13. Matriks keterlacakan permintaan

| Permintaan pengguna | Kebutuhan terkait |
| --- | --- |
| 1. Mesin sesuai import dahulu | FR-01, FR-08 |
| 2. Hapus dummy; hanya data sesuai Excel | FR-01, FR-12 |
| 3. Import folder/by SPK dan menu Pool dengan item diringkas | FR-01, FR-02, FR-03 |
| 4. Hubungan bahan dan pengurangan stok Warehouse | FR-04, FR-05 |
| 5. Split item, alert bahan, Purchasing, PO, format email | FR-04 sampai FR-09 |
| 6. Print semua SPK dengan QR | FR-10 |
| 7. Drag SPK/item ke mesin dan operator master seperti ERP | FR-08 |
| 8. Indikator progres seluruh proses | FR-09, FR-11 |
| 9. Referensi Dashboard Wall ERP | FR-11 |
| 10. Pemeriksaan skema; localhost dahulu | Bagian 5, 7, 12, 14 |
| 11. Font, teknologi, dan tabel mengikuti ERP | Bagian 11 |
| 12. Diskusi sebelum perubahan kode | Diskusi selesai sebelum izin implementasi pada pesan berikutnya |
| Tambahan SKU baru agar bahan tepat per baris | FR-04, FR-05 |
| Implementasi dengan folder/file rapi | Bagian 16 |
| Minimal lima sampel yang bisa dihapus dan diisi kembali | FR-12 |

## 14. Tahapan dan status baseline

| Tahap | Hasil | Status baseline |
| --- | --- | --- |
| 1. Import dan Pool | Parser, preview, pilihan dokumen, deduplikasi, detail/ringkas | Implementasi awal tersedia |
| 2. SKU dan Warehouse | SKU barang jadi, BOM, saldo, reservasi, pengeluaran, mutasi | Implementasi awal tersedia |
| 3. Scheduling | Drag lajur mesin, operator, waktu, split, tahap/progres | Implementasi awal tersedia |
| 4. Purchasing | Kekurangan, draft/konfirmasi PO, penerimaan sebagian, print/email | Implementasi awal tersedia |
| 5. Monitoring dan cetak | Dashboard Wall, riwayat, print SPK/pekerjaan/PO, QR | Implementasi awal tersedia |
| 6. Latihan lokal | Lima sampel, lima Excel latihan, penghapusan, data persisten | Implementasi awal tersedia |
| 7. Validasi operasional | Excel perusahaan, BOM/satuan nyata, saldo awal, operator/supplier nyata | Memerlukan data dan uji pengguna |
| 8. Pengembangan ERP lanjutan | Timeline rinci, roster, kapasitas, akses/peran, pemulihan backup | Belum termasuk baseline awal |
| 9. Rilis produksi | Penetapan lingkungan, akses, migrasi, integrasi, dan persetujuan rilis | Belum dilaksanakan |

Data legacy yang masih berada pada browser/modul lama tidak dihapus otomatis.
Kebersihan tampilan modul baru tidak boleh dianggap bukti data lama telah dimigrasi
atau dibersihkan pada origin lain.

## 15. Rencana uji penerimaan

| ID | Skenario | Hasil yang harus diperoleh |
| --- | --- | --- |
| UAT-01 | Import satu SPK dengan dua item dan footer | Tepat dua item, nilai sumber terjaga |
| UAT-02 | Import folder berisi lima Excel | Lima dokumen dan item sesuai masing-masing sumber |
| UAT-03 | Import ulang folder yang sama | Nomor lama dilewati; tidak ada pekerjaan/stok ganda |
| UAT-04 | File dengan header atau qty tidak valid | Ada laporan; tidak dibuat item pengganti |
| UAT-05 | Ringkas item lalu refresh | Item tetap tersimpan dan dapat ditampilkan kembali |
| UAT-06 | Dua item berbeda dipetakan ke dua SKU bahan | Daftar pengambilan mengikuti BOM masing-masing |
| UAT-07 | Bahan belum memiliki saldo awal | Status belum diketahui; bukan kekurangan palsu |
| UAT-08 | Dua pekerjaan berebut stok | Reservasi kedua ditolak bila stok tersedia tidak cukup |
| UAT-09 | Mulai pekerjaan yang sama dua kali | Pengeluaran hanya satu kali |
| UAT-10 | Split qty 100 menjadi 60/40 dan 60/50 | Pembagian pertama berhasil; kedua ditolak |
| UAT-11 | Jadwal bertabrakan atau operator tidak sesuai | Penempatan ditolak dengan alasan |
| UAT-12 | Mulai finishing sebelum cetak selesai | Ditolak; setelah pendahulu selesai dapat dimulai |
| UAT-13 | Kekurangan beberapa SPK pada bahan sama | Digabung dan sumber SPK dapat ditelusuri |
| UAT-14 | Buat draft lalu minta usulan PO lagi | Tidak menggandakan kebutuhan yang sudah tertutup draft |
| UAT-15 | Penerimaan PO sebagian lalu penuh | Saldo bertambah sesuai penerimaan; status PO mengikuti |
| UAT-16 | Print SPK/pekerjaan/PO | Format A4 terbaca, data dan daftar bahan benar |
| UAT-17 | Scan QR melalui perangkat LAN | Membuka identitas SPK/pekerjaan yang tepat |
| UAT-18 | Update qty dan amati Dashboard Wall | Progres serta hambatan diperbarui |
| UAT-19 | Hapus seluruh sampel setelah ada import lain | Data lain tetap ada; sampel tidak muncul ulang |
| UAT-20 | Restart server | Dokumen/transaksi tersimpan tetap tersedia |
| UAT-21 | Dua tab mengubah versi data yang sama | Konflik ditolak; pengguna melihat data terbaru |
| UAT-22 | Buka desktop dan mobile | Menu/form dapat digunakan; tabel tidak merusak lebar halaman |

Catatan verifikasi baseline 18 November 2026: pengujian repository pada tahap
implementasi mencatat 322 tes lulus. QA Chrome mencakup import Excel/folder,
deduplikasi preview, ringkas item, print QR/PDF, PO/penerimaan sebagian,
penjadwalan drag/operator, reservasi/pengeluaran/progres, mobile, dan hapus sampel.
Ini merupakan catatan hasil pengujian saat implementasi, bukan pengganti UAT dengan
data operasional atau klaim semua fitur ERP sudah diuji.

## 16. Peta dokumentasi dan implementasi

| Lokasi relatif terhadap `spk-local/` | Kegunaan |
| --- | --- |
| `docs/PRD-SPK-Import-Produksi-Localhost.md` | Dokumen kebutuhan ini |
| `README.md` | Cara menjalankan, latihan, aturan, dan batas implementasi |
| `reference/erp-source.md` | Referensi desain dan perbedaan terhadap ERP |
| `server/http.cjs` | Route, token, file lokal, serta ekspor backup |
| `server/store.cjs` | Penyimpanan SQLite dan validasi operasi bisnis |
| `shared/import-parser.js` | Parser Excel yang dipakai browser dan tes |
| `web/app.js` | State, API, navigasi, serta helper tampilan |
| `web/pages/` | Halaman terpisah untuk setiap menu |
| `web/dialogs.js` | Form dan tindakan pekerjaan, SKU/BOM, stok, PO, email |
| `web/print.js` | Format cetak dan QR |
| `web/app.css` | Tata letak, responsivitas, dan print |
| `vendor/` | Dependensi dan design system/font lokal |
| `samples/` | Lima Excel latihan dan generator |
| `qa/browser-smoke.cjs` | Uji alur browser dengan database sementara |
| `../tests/spk-local.test.cjs` | Uji parser, integritas domain, persistensi, dan API |

## 17. Data dan keputusan yang masih perlu dilengkapi

1. Contoh Excel SPK operasional yang mewakili seluruh layout/cabang dan variasi sheet.
2. Aturan nomor/revisi SPK bila nomor yang sama perlu diperbarui setelah diimport.
3. Daftar SKU barang jadi/bahan, alias, spesifikasi varian, dan siapa yang memeliharanya.
4. Satuan serta aturan konversi aktual: meter, meter persegi, roll, lembar, pcs, dan waste.
5. Saldo awal per bahan; kebutuhan pemisahan stok per gudang/cabang/lokasi bila diperlukan.
6. BOM aktual dan aturan kapan bahan finishing dikeluarkan jika harus terpisah per tahap.
7. Master mesin/operator, jam kerja/shift, kapasitas, dan aturan pemilihan mesin.
8. Supplier/email, alamat kirim, format nomor PO, pajak, diskon, serta alur pemeriksaan PO.
9. Format cetak perusahaan, logo, tanda tangan, dan kebutuhan QR pada dokumen fisik.
10. Aturan koreksi pekerjaan selesai, perubahan SPK, barang reject, retur, dan selisih pemakaian.
11. Hak akses, identitas pelaku audit, backup/pemulihan, dan rencana lingkungan produksi.

Daftar ini menjadi bahan penyempurnaan setelah latihan localhost. Kekosongan data
Warehouse tidak menghalangi import dan perencanaan, tetapi harus terlihat jelas dan
menghalangi pengeluaran bahan yang belum dapat divalidasi.
