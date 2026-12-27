# Referensi ERP yang digunakan

Sumber lokal: `/Users/dombamalam/AndroidStudioProjects/ERP/Dashboard/`.

- `production/production-scheduling.dc.html`: antrean pekerjaan, lajur mesin,
  drag/drop, split qty, tahapan, penempatan waktu, dan operator.
- `monitors/fullscreen-dashboards.dc.html` dan `sidebar.json`: pembagian
  Production Dashboard dan Floor Monitor. Data simulasi tidak disalin.
- `purchasing/purchasing.dc.html`: hanya kerangka desain; operasi PO dibuat baru.
- `_ds/wellen-print-erp-design-system-38169dc8-0c9a-4e83-bfd8-3457176fd47d/`:
  `colors_and_type.css` dan `components.css` disalin ke vendor. Font Inter dan
  JetBrains Mono disimpan lokal. Layout/table mengikuti ukuran/warna ERP.
- `support.js`: ERP memakai React 18.3.1 melalui runtime dokumen `.dc.html`.
  Modul ini memakai React 18.3.1 secara langsung dengan createElement; runtime
  template `.dc.html` tidak diperlukan untuk halaman baru.
- Master mesin/operator memakai modul Wtrack yang ada: `js/machine_master.js`
  dan `js/production/operator_master.js`. SQLite menyimpan salinan master lokal.

Perbedaan yang disengaja: board saat ini berupa lajur mesin dengan kartu berurut
waktu dan form jam/durasi, belum grid timeline berskala menit seperti semua fitur
lanjutan ERP (shift roster, kapasitas paralel, ramalan beban, artwork). Benturan
mesin/operator serta urutan tahap tetap divalidasi backend.
