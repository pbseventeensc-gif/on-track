/* Corporate bilingual (ID / EN) i18n engine for spk-local & Wtrack Production */
(function (root) {
  "use strict";

  const STORAGE_KEY = "wtrack_lang";

  // [rawSource, conciseCorporateID, conciseCorporateEN]
  const PHRASES = [
    // Navigation & Page Titles
    ["SPK Import", "Import SPK", "WO Import"],
    ["PPIC", "PPIC", "PPIC"],
    ["Production View", "Monitor Produksi", "Production View"],
    ["Tugas Operator (By ID)", "Tugas Operator", "Operator Tasks"],
    ["Operator · Branch & Mesin", "Operator · Mesin", "Operator · Machines"],
    ["Operator · Divisi A3", "Operator · A3", "Operator · A3"],
    ["Operator · Divisi Indoor", "Operator · Indoor", "Operator · Indoor"],
    ["Operator · Divisi Outdoor", "Operator · Outdoor", "Operator · Outdoor"],
    ["Quality Control (QC)", "Quality Control", "Quality Control"],
    ["QC Inspection", "Inspeksi QC", "QC Inspection"],
    ["Checker", "Checker", "Checker"],
    ["SKU Barang Jadi", "SKU Barang Jadi", "Finished Goods"],
    ["Production Scheduling", "Jadwal Produksi", "Production Schedule"],
    ["Stok Bahan", "Stok Bahan", "Inventory"],
    ["Inbound", "Inbound", "Inbound"],
    ["Outbound", "Outbound", "Outbound"],
    ["Stok Opname", "Stok Opname", "Stock Opname"],
    ["Stok Realtime", "Stok Realtime", "Real-Time Stock"],
    ["Kekurangan Bahan", "Kekurangan Bahan", "Material Shortages"],
    ["Purchase Orders", "Purchase Orders", "Purchase Orders"],
    ["Master Supplier", "Master Supplier", "Suppliers"],
    ["Dashboard Wall", "Dashboard Wall", "Production Wall"],
    ["Report Dashboard", "Dashboard Laporan", "Report Dashboard"],
    ["Laporan SPK (Bahan & Tinta)", "Laporan Bahan & Tinta", "Material & Ink Report"],
    ["Riwayat Proses", "Riwayat Proses", "Process Log"],

    // Status Badges
    ["Antre", "Antre", "Queued"],
    ["Terjadwal", "Terjadwal", "Scheduled"],
    ["Dikerjakan", "Diproses", "In Progress"],
    ["Dijeda", "Dijeda", "Paused"],
    ["Selesai Cetak", "Selesai", "Completed"],
    ["Dibatalkan", "Dibatalkan", "Cancelled"],
    ["Draft", "Draft", "Draft"],
    ["Dipesan", "Dipesan", "Ordered"],
    ["Diterima sebagian", "Parsial", "Partial"],
    ["Diterima", "Diterima", "Received"],
    ["Belum dijadwalkan", "Belum Dijadwalkan", "Unscheduled"],
    ["Lolos QC", "Lolos QC", "QC Passed"],
    ["Perlu Perbaikan", "Rework", "Rework Required"],
    ["Menunggu QC", "Menunggu QC", "Pending QC"],
    ["Titip Supplier", "Titip Supplier", "Supplier Hold"],

    // Common Buttons & Actions
    ["Simpan", "Simpan", "Save"],
    ["Tersimpan!", "Tersimpan", "Saved"],
    ["Batal", "Batal", "Cancel"],
    ["Tutup", "Tutup", "Close"],
    ["Hapus", "Hapus", "Delete"],
    ["Edit", "Edit", "Edit"],
    ["Revisi", "Revisi", "Revise"],
    ["Cetak", "Cetak", "Print"],
    ["Print", "Cetak", "Print"],
    ["Konfirmasi", "Konfirmasi", "Confirm"],
    ["Terima", "Terima", "Receive"],
    ["Parsial", "Parsial", "Partial"],
    ["Jadwalkan", "Jadwalkan", "Schedule"],
    ["Mulai", "Mulai", "Start"],
    ["Selesai", "Selesai", "Complete"],
    ["Jeda", "Jeda", "Pause"],
    ["Lanjutkan", "Lanjutkan", "Resume"],
    ["Reset", "Reset", "Reset"],
    ["Cari…", "Cari…", "Search…"],
    ["Pilih…", "Pilih…", "Select…"],
    ["+ Tambah Baris", "+ Tambah Baris", "+ Add Line"],
    ["+ Buat PO", "+ Buat PO", "+ Create PO"],
    ["Unduh Backup", "Unduh Backup", "Export Backup"],
    ["Muat Ulang", "Muat Ulang", "Reload"],
    ["Sebelumnya", "Sebelumnya", "Previous"],
    ["Berikutnya", "Berikutnya", "Next"],
    ["Belum ada data.", "Belum ada data.", "No data available."],

    // Warehouse & Inbound
    ["SKU / Bahan", "SKU / Bahan", "SKU / Material"],
    ["SKU / nama bahan", "SKU / Bahan", "SKU / Material"],
    ["Nomor PO", "No. PO", "PO No."],
    ["Supplier", "Supplier", "Supplier"],
    ["Tgl Kebutuhan", "Tgl Dibutuhkan", "Required Date"],
    ["Dipesan", "Dipesan", "Ordered"],
    ["Diterima", "Diterima", "Received"],
    ["Sisa", "Sisa", "Balance"],
    ["Aksi", "Aksi", "Action"],
    ["+ Inbound Manual (Non-PO)", "+ Inbound Manual", "+ Manual Inbound"],
    ["Tutup Inbound Manual", "Tutup Inbound Manual", "Close Manual Inbound"],
    ["Catat Inbound Manual (Non-PO)", "Inbound Manual (Non-PO)", "Manual Inbound (Non-PO)"],
    ["Catat Inbound", "Catat Inbound", "Record Inbound"],
    ["Catat Outbound", "Catat Outbound", "Record Outbound"],
    ["Catat Stok Opname", "Catat Stok Opname", "Record Stock Opname"],
    ["Riwayat Inbound", "Riwayat Inbound", "Inbound Log"],
    ["Riwayat Outbound", "Riwayat Outbound", "Outbound Log"],
    ["Riwayat Stok Opname", "Riwayat Opname", "Opname Log"],
    ["Mutasi stok terbaru", "Mutasi Stok Terbaru", "Recent Stock Movements"],
    ["Tgl:", "Tgl:", "Date:"],
    ["Dari tanggal", "Dari tanggal", "Start date"],
    ["Sampai tanggal", "Sampai tanggal", "End date"],
    ["Download Excel", "Download Excel", "Export Excel"],
    ["Download laporan Excel berformat kop surat", "Download laporan Excel", "Export formatted Excel report"],
    ["Waktu", "Waktu", "Time"],
    ["Lebar Bahan", "Lebar Bahan", "Material Width"],
    ["Qty Roll", "Qty Roll", "Roll Qty"],
    ["Semua Periode", "Semua Periode", "All Periods"],
    ["Cari SKU, nama bahan, referensi…", "Cari SKU, bahan, referensi…", "Search SKU, material, ref…"],
    ["Cari SKU atau nama bahan…", "Cari SKU atau bahan…", "Search SKU or material…"],
    ["Tidak ada riwayat transaksi yang cocok dengan filter.", "Tidak ada transaksi sesuai filter.", "No matching transactions."],
    ["Pilih bahan Warehouse", "Pilih bahan", "Select material"],
    ["Stok Titip Supplier", "Titip Supplier", "Supplier Hold"],
    ["Stok Menipis / Perlu PO", "Stok Menipis / Perlu PO", "Low Stock / Reorder"],
    ["Semua bahan di Warehouse", "Semua bahan gudang", "All inventory items"],
    ["Semua sudah masuk PO", "Tercakup di PO terbuka", "Covered by open POs"],
    ["Belum diisi", "Belum diisi", "Unset"],
    ["Tidak ada data.", "Tidak ada data.", "No data."],
    [
      "Bahan yang belum memiliki saldo perlu dihitung melalui Warehouse → Stok Opname. Stok maksimum master bukan saldo fisik.",
      "Item tanpa saldo awal perlu dihitung lewat Stok Opname. Stok maks. master bukan saldo fisik.",
      "Unverified items require Stock Opname. Master max stock is not physical stock.",
    ],
    ["Hasil hitung fisik", "Stok Fisik", "Physical Count"],
    ["Nomor referensi / alasan", "No. Referensi / Catatan", "Reference / Reason"],
    ["Nomor SPK (untuk kontrol KPI pemakaian bahan)", "No. SPK (KPI Bahan)", "WO No. (Material KPI)"],
    ["Opsional / Non-SPK", "Opsional / Non-SPK", "Optional / Non-WO"],
    ["Kode Penyebab Miss (Wajib karena melebihi batas waste) *", "Kode Penyebab Selisih *", "Variance Reason Code *"],
    ["Pilih penyebab kelebihan bahan…", "Pilih penyebab selisih…", "Select variance reason…"],
    [
      "Tidak ada PO berstatus Dipesan yang menunggu penerimaan barang. Setelah Purchasing mengkonfirmasi PO, daftar barang masuk akan otomatis muncul di sini.",
      "Belum ada PO menunggu penerimaan. Konfirmasi PO di Purchasing terlebih dahulu.",
      "No pending PO receipts. Confirm POs in Purchasing first.",
    ],
    [
      "Belum ada PO terbuka. Konfirmasi PO di Purchasing terlebih dahulu.",
      "Belum ada PO menunggu penerimaan. Konfirmasi PO di Purchasing terlebih dahulu.",
      "No pending PO receipts. Confirm POs in Purchasing first.",
    ],
    ["Stok Tersedia", "Stok Tersedia", "Available Stock"],
    ["Stok Fisik", "Stok Fisik", "On-Hand Stock"],
    ["Direservasi", "Direservasi", "Reserved"],
    ["Dalam Pesanan", "Dalam PO", "On Order"],
    ["Stok Min.", "Stok Min.", "Min. Stock"],
    ["Satuan", "Satuan", "Unit"],
    ["Semua Kategori", "Semua Kategori", "All Categories"],
    ["Roll", "Roll", "Roll"],
    ["Non-Roll", "Non-Roll", "Non-Roll"],
    ["Peringatan Stok", "Stok Menipis", "Low Stock"],
    ["Riwayat Mutasi", "Riwayat Mutasi", "Movement Log"],
    ["Tanggal", "Tanggal", "Date"],
    ["Jenis", "Jenis", "Type"],
    ["Referensi", "Referensi", "Reference"],
    ["Qty", "Qty", "Qty"],

    // OCR Inbound & Lens Camera
    ["Scan / Upload Surat Jalan Supplier (OCR)", "Scan SJ Supplier (OCR)", "Scan Supplier DO (OCR)"],
    ["Scan / Upload SJ Supplier (OCR)", "Scan SJ Supplier (OCR)", "Scan Supplier DO (OCR)"],
    ["Scan SJ Supplier (OCR)", "Scan SJ Supplier (OCR)", "Scan Supplier DO (OCR)"],
    ["Tutup Scan SJ (OCR)", "Tutup Scan SJ", "Close DO Scan"],
    ["Review Scan SJ dari HP (OCR)", "Verifikasi Scan SJ (OCR)", "Verify Mobile DO Scan (OCR)"],
    ["Kamera Live (Lens)", "Kamera Live (Lens)", "Live Camera (Lens)"],
    ["Foto Kamera HP", "Kamera HP", "Mobile Camera"],
    ["Pilih File / PDF", "Pilih File / PDF", "Upload File / PDF"],
    ["Jepret & Scan OCR", "Jepret & Scan", "Capture & Scan"],
    ["Nyalakan Senter", "Senter ON", "Flash ON"],
    ["Matikan Senter", "Senter OFF", "Flash OFF"],
    ["Posisikan Surat Jalan di dalam bingkai lalu jepret", "Posisikan dokumen di bingkai lalu jepret.", "Align document inside frame and capture."],
    ["Posisikan SJ di dalam bingkai lalu jepret.", "Posisikan dokumen di bingkai lalu jepret.", "Align document inside frame and capture."],
    [
      "Pilih foto/scan Surat Jalan atau Faktur Supplier (JPG, PNG, WEBP, atau PDF).",
      "Pilih foto atau PDF Surat Jalan / Faktur.",
      "Select DO or Invoice image / PDF.",
    ],
    [
      "Di HP bisa langsung foto Surat Jalan; hasil bisa dikonfirmasi langsung atau dikirim ke Antrean Admin PC.",
      "Foto SJ via HP: konfirmasi langsung atau kirim ke Antrean Admin.",
      "Capture DO via mobile: confirm directly or send to Admin Queue.",
    ],
    ["Membaca dokumen dengan OCR…", "Memproses OCR…", "Processing OCR…"],
    ["Mengompres & membaca dokumen dengan OCR…", "Memproses OCR…", "Processing OCR…"],
    ["Menyimpan…", "Menyimpan…", "Saving…"],
    ["Mengirim…", "Mengirim…", "Sending…"],
    ["Lihat Teks Mentah OCR", "Teks Mentah OCR", "Raw OCR Text"],
    ["Sembunyikan Teks Mentah OCR", "Tutup Teks Mentah", "Hide Raw Text"],
    ["Sorot Teks: ON", "Sorot Teks: ON", "Text Overlay: ON"],
    ["Sorot Teks: OFF", "Sorot Teks: OFF", "Text Overlay: OFF"],
    ["Tahan & geser foto", "Geser foto", "Drag to pan"],
    ["Tahan & geser foto untuk melihat detail", "Geser foto untuk detail", "Drag to pan"],
    ["Klik teks untuk salin · Klik 2x zoom", "Klik teks: salin · 2x klik: zoom", "Click text: copy · Double-click: zoom"],
    ["Klik 2x atau tekan + untuk perbesar", "2x klik atau + untuk perbesar", "Double-click or + to zoom"],
    ["Nomor Surat Jalan", "No. Surat Jalan", "Delivery Order No."],
    ["Tanggal SJ", "Tanggal SJ", "DO Date"],
    ["Ref. PO di SJ", "Ref. PO", "PO Reference"],
    ["Tujuan Penerimaan", "Tujuan Penerimaan", "Receiving Target"],
    ["Pilih tujuan…", "Pilih tujuan…", "Select target…"],
    ["Pilih PO Terbuka", "Pilih PO Terbuka", "Select Open PO"],
    ["— Pilih Nomor PO —", "— Pilih No. PO —", "— Select PO No. —"],
    ["Inbound Langsung (Non-PO)", "Inbound Langsung (Non-PO)", "Direct Inbound (Non-PO)"],
    [
      "Stok langsung masuk ke Warehouse dengan tipe transaksi Inbound + referensi SJ.",
      "Stok masuk langsung ke Warehouse dengan referensi SJ.",
      "Stock posts directly to Inventory with DO reference.",
    ],
    ["Barang di SJ & Lot/EXP", "Item SJ & Lot/EXP", "DO Item & Lot/EXP"],
    ["Peta Bahan Warehouse / PO", "Bahan Warehouse / PO", "Inventory / PO Material"],
    ["— Pilih Bahan Warehouse —", "— Pilih Bahan —", "— Select Material —"],
    ["Nama barang SJ", "Nama item SJ", "DO item name"],
    ["Lot / EXP / Serial (opsional)", "Lot / EXP / Serial", "Lot / EXP / Serial"],
    ["Kirim ke Antrean Admin PC", "Kirim ke Antrean Admin", "Send to Admin Queue"],
    ["Buka & Verifikasi", "Verifikasi", "Verify"],
    ["Foto", "Foto", "Photo"],
    ["No. SJ & Supplier", "No. SJ & Supplier", "DO No. & Supplier"],
    ["Ref. PO", "Ref. PO", "PO Ref."],
    ["Item", "Item", "Items"],
    ["Waktu & Pengirim", "Waktu & Pengirim", "Time & Sender"],
    ["HP Gudang", "HP Gudang", "Warehouse Mobile"],
    ["Supplier tidak terbaca", "Supplier belum terbaca", "Unrecognized supplier"],

    // Purchasing
    ["Kurang untuk SPK", "Kurang untuk SPK", "WO Shortages"],
    ["Bahan kurang untuk produksi", "Kebutuhan produksi", "Production shortfall"],
    ["Di Bawah Stok Min.", "Di Bawah Stok Min.", "Below Min. Stock"],
    ["Alert reorder Warehouse", "Perlu reorder", "Reorder alert"],
    ["PO Aktif / Terbuka", "PO Terbuka", "Open POs"],
    ["Nilai PO Aktif", "Nilai PO Terbuka", "Open PO Value"],
    ["Draft, Dipesan & Parsial", "Draft, Dipesan & Parsial", "Draft, Ordered & Partial"],

    // Import, Pool, Schedule, QC, Wall, History
    ["Import Excel / CSV SPK", "Import SPK (Excel/CSV)", "Import WO (Excel/CSV)"],
    ["Pratinjau Import", "Pratinjau Import", "Import Preview"],
    ["Simpan ke SPK Pool", "Simpan ke SPK Pool", "Save to WO Pool"],
    ["Belum Assign", "Belum Dijadwalkan", "Unassigned"],
    ["Semua Cabang", "Semua Cabang", "All Branches"],
    ["Pekerjaan Berjalan", "Sedang Dikerjakan", "Active Jobs"],
    ["Antrean", "Antrean", "Queue"],
    ["Selesai Hari Ini", "Selesai Hari Ini", "Completed Today"],
    ["Atur tampilan", "Pengaturan Tampilan", "Display Settings"],
    ["Layar penuh", "Layar Penuh", "Fullscreen"],
    ["Ringkasan SPK", "Ringkasan SPK", "WO Summary"],
    ["Daftar Pekerjaan", "Daftar Pekerjaan", "Job List"],
    ["Riwayat Tindakan", "Riwayat Tindakan", "Activity Log"],
  ];

  const EXACT_ID = new Map();
  const EXACT_EN = new Map();
  for (const [raw, idText, enText] of PHRASES) {
    EXACT_ID.set(raw, idText);
    EXACT_ID.set(enText, idText);
    EXACT_EN.set(raw, enText);
    EXACT_EN.set(idText, enText);
  }

  const REGEX_RULES = [
    {
      re: /^PO Menunggu Penerimaan \((\d+)\s+item\)$/i,
      id: "PO Menunggu Penerimaan ($1 item)",
      en: "Pending PO Receipts ($1)",
      rev: /^Pending PO Receipts \((\d+)\)$/i,
    },
    {
      re: /^Antrean Scan SJ dari HP \((\d+)\s+menunggu review\)$/i,
      id: "Antrean Scan SJ ($1)",
      en: "Mobile DO Queue ($1)",
      rev: /^Mobile DO Queue \((\d+)\)$/i,
    },
    {
      re: /^Antrean Scan SJ \((\d+)\)$/i,
      id: "Antrean Scan SJ ($1)",
      en: "Mobile DO Queue ($1)",
      rev: /^Mobile DO Queue \((\d+)\)$/i,
    },
    {
      re: /^Konfirmasi Terima \((\d+)\s+baris\)$/i,
      id: "Konfirmasi Terima ($1)",
      en: "Confirm Receipt ($1)",
      rev: /^Confirm Receipt \((\d+)\)$/i,
    },
    {
      re: /^Konfirmasi Terima \((\d+)\)$/i,
      id: "Konfirmasi Terima ($1)",
      en: "Confirm Receipt ($1)",
      rev: /^Confirm Receipt \((\d+)\)$/i,
    },
    {
      re: /^Cocokkan ke PO Terbuka \((\d+)\)$/i,
      id: "Cocokkan ke PO Terbuka ($1)",
      en: "Match Open PO ($1)",
      rev: /^Match Open PO \((\d+)\)$/i,
    },
    {
      re: /^Dari total (\d+) PO$/i,
      id: "Total $1 PO",
      en: "Total $1 POs",
      rev: /^Total (\d+) POs?$/i,
    },
    {
      re: /^Total (\d+) PO$/i,
      id: "Total $1 PO",
      en: "Total $1 POs",
      rev: /^Total (\d+) POs?$/i,
    },
    {
      re: /^(\d+)\s+baris$/i,
      id: "$1 baris",
      en: "$1 lines",
      rev: /^(\d+)\s+lines?$/i,
    },
    {
      re: /^(\d+)\s+transaksi$/i,
      id: "$1 transaksi",
      en: "$1 transactions",
      rev: /^(\d+)\s+transactions?$/i,
    },
    {
      re: /^Menampilkan\s+(\d+)[–-](\d+)\s+dari\s+(\d+)$/i,
      id: "Menampilkan $1–$2 dari $3",
      en: "Showing $1–$2 of $3",
      rev: /^Showing\s+(\d+)[–-](\d+)\s+of\s+(\d+)$/i,
    },
    {
      re: /^(\d+)\s+\/\s+hal$/i,
      id: "$1 / hal",
      en: "$1 / page",
      rev: /^(\d+)\s+\/\s+page$/i,
    },
    {
      re: /^Disalin:\s*"(.+)"$/i,
      id: 'Disalin: "$1"',
      en: 'Copied: "$1"',
      rev: /^Copied:\s*"(.+)"$/i,
    },
    {
      re: /^OCR Offline \((.+)\)$/i,
      id: "OCR Offline ($1)",
      en: "OCR Offline ($1)",
      rev: /^OCR Offline \((.+)\)$/i,
    },
    {
      re: /^Engine:\s*(.+)$/i,
      id: "Engine: $1",
      en: "Engine: $1",
      rev: /^Engine:\s*(.+)$/i,
    },
    {
      re: /^(.*)\(Sisa PO:\s*([^)]+)\)$/i,
      id: "$1(Sisa PO: $2)",
      en: "$1(PO Bal.: $2)",
      rev: /^(.*)\(PO Bal\.:\s*([^)]+)\)$/i,
    },
    {
      re: /^(.+?) · (.+?) \((\d+)\s+item\)$/i,
      id: "$1 · $2 ($3 item)",
      en: "$1 · $2 ($3 items)",
      rev: /^(.+?) · (.+?) \((\d+)\s+items?\)$/i,
    },
  ];

  // Fallback term replacements for dynamic Indonesian phrases when switching to EN
  const EN_TERM_FALLBACK = [
    [/\bBelum ada\b/g, "No"],
    [/\bTidak ada\b/g, "No"],
    [/\bMenunggu\b/g, "Pending"],
    [/\bPilih\b/g, "Select"],
    [/\bCari\b/g, "Search"],
    [/\bTutup\b/g, "Close"],
    [/\bSimpan\b/g, "Save"],
    [/\bHapus\b/g, "Delete"],
    [/\bTambah\b/g, "Add"],
    [/\bTanggal\b/g, "Date"],
    [/\bCabang\b/g, "Branch"],
    [/\bMesin\b/g, "Machine"],
    [/\bBahan\b/g, "Material"],
    [/\bStok\b/g, "Stock"],
    [/\bTinta\b/g, "Ink"],
    [/\bPekerjaan\b/g, "Job"],
    [/\bSelesai\b/g, "Completed"],
    [/\bKekurangan\b/g, "Shortage"],
    [/\bPenerimaan\b/g, "Receiving"],
    [/\bPengeluaran\b/g, "Issuance"],
    [/\bRingkasan\b/g, "Summary"],
    [/\bLaporan\b/g, "Report"],
    [/\bRiwayat\b/g, "History"],
  ];

  const origTextMap = typeof WeakMap !== "undefined" ? new WeakMap() : null;
  const lastSetTextMap = typeof WeakMap !== "undefined" ? new WeakMap() : null;
  const origAttrMap = typeof WeakMap !== "undefined" ? new WeakMap() : null;
  const lastSetAttrMap = typeof WeakMap !== "undefined" ? new WeakMap() : null;
  let observerPaused = false;
  let scheduled = false;

  function getLang() {
    if (typeof window !== "undefined" && window.parent && window.parent !== window) {
      try {
        const pLang = window.parent.currentAppLanguage;
        if (pLang === "en" || pLang === "id") return pLang;
      } catch {}
    }
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved === "en" || saved === "id") return saved;
    } catch {}
    return "id";
  }

  function translateText(raw, targetLang = getLang()) {
    if (!raw || typeof raw !== "string") return raw;
    const trimmed = raw.trim();
    if (!trimmed) return raw;

    const lead = raw.slice(0, raw.indexOf(trimmed));
    const trail = raw.slice(raw.indexOf(trimmed) + trimmed.length);

    if (targetLang === "en") {
      if (EXACT_EN.has(trimmed)) return lead + EXACT_EN.get(trimmed) + trail;
      for (const r of REGEX_RULES) {
        if (r.re.test(trimmed)) {
          return lead + trimmed.replace(r.re, r.en) + trail;
        }
      }
      // Only apply term fallback if text contains clear Indonesian words
      let out = trimmed;
      let changed = false;
      for (const [re, rep] of EN_TERM_FALLBACK) {
        if (re.test(out)) {
          out = out.replace(re, rep);
          changed = true;
        }
      }
      return changed ? lead + out + trail : raw;
    }

    if (EXACT_ID.has(trimmed)) return lead + EXACT_ID.get(trimmed) + trail;
    for (const r of REGEX_RULES) {
      if (r.rev && r.rev.test(trimmed)) {
        return lead + trimmed.replace(r.rev, r.id) + trail;
      }
      if (r.re.test(trimmed)) {
        return lead + trimmed.replace(r.re, r.id) + trail;
      }
    }
    return raw;
  }

  function translateSubtree(rootEl, targetLang = getLang()) {
    if (!rootEl || typeof document === "undefined" || !document.createTreeWalker) {
      return;
    }
    observerPaused = true;
    try {
      const walker = document.createTreeWalker(rootEl, NodeFilter.SHOW_TEXT);
      let node;
      while ((node = walker.nextNode())) {
        const tag = node.parentElement ? node.parentElement.tagName : "";
        if (tag === "SCRIPT" || tag === "STYLE" || tag === "NOSCRIPT") continue;
        if (node.parentElement?.closest?.("[data-no-i18n]")) continue;

        if (
          origTextMap &&
          lastSetTextMap &&
          (!origTextMap.has(node) || node.nodeValue !== lastSetTextMap.get(node))
        ) {
          origTextMap.set(node, node.nodeValue);
        }
        const base = origTextMap ? origTextMap.get(node) : node.nodeValue;
        const next = translateText(base, targetLang);
        if (node.nodeValue !== next) node.nodeValue = next;
        if (lastSetTextMap) lastSetTextMap.set(node, node.nodeValue);
      }

      if (rootEl.querySelectorAll) {
        rootEl.querySelectorAll("[placeholder], [title], [aria-label]").forEach((el) => {
          if (el.closest?.("[data-no-i18n]")) return;
          const cur = {
            placeholder: el.getAttribute("placeholder"),
            title: el.getAttribute("title"),
            "aria-label": el.getAttribute("aria-label"),
          };
          let orig = origAttrMap ? origAttrMap.get(el) : null;
          const prevSet = lastSetAttrMap ? lastSetAttrMap.get(el) : null;
          if (!orig) {
            orig = { ...cur };
          } else {
            for (const attr of ["placeholder", "title", "aria-label"]) {
              if (prevSet && cur[attr] !== prevSet[attr]) {
                orig[attr] = cur[attr];
              }
            }
          }
          if (origAttrMap) origAttrMap.set(el, orig);
          const nextSet = {};
          for (const attr of ["placeholder", "title", "aria-label"]) {
            const val = orig[attr];
            if (!val) continue;
            const next = translateText(val, targetLang);
            if (el.getAttribute(attr) !== next) el.setAttribute(attr, next);
            nextSet[attr] = el.getAttribute(attr);
          }
          if (lastSetAttrMap) lastSetAttrMap.set(el, nextSet);
        });
      }
    } finally {
      observerPaused = false;
    }
  }

  function updateStandaloneSwitcher(lang) {
    if (typeof document === "undefined") return;
    const el = document.getElementById("spk-lang-switcher");
    if (!el) return;
    el.querySelectorAll("button[data-lang]").forEach((btn) => {
      const active = btn.dataset.lang === lang;
      btn.classList.toggle("primary", active);
      btn.setAttribute("aria-pressed", active ? "true" : "false");
    });
  }

  function mountStandaloneSwitcher() {
    if (typeof document === "undefined") return;
    const isEmbedded = new URLSearchParams(location.search).get("embedded") === "1";
    if (isEmbedded) return;
    if (document.getElementById("spk-lang-switcher")) return;

    const wrap = document.createElement("div");
    wrap.id = "spk-lang-switcher";
    wrap.setAttribute("data-no-i18n", "1");
    wrap.style.cssText =
      "position:fixed;top:10px;right:14px;z-index:1100;display:flex;gap:4px;background:#fff;border:1px solid #E2E8F0;border-radius:8px;padding:3px;box-shadow:0 2px 8px rgba(15,23,42,0.08)";

    for (const code of ["id", "en"]) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.dataset.lang = code;
      btn.textContent = code === "id" ? "ID" : "ENG";
      btn.style.cssText =
        "padding:4px 9px;font-size:11px;font-weight:600;border-radius:6px;cursor:pointer";
      btn.addEventListener("click", () => setLang(code));
      wrap.appendChild(btn);
    }
    document.body.appendChild(wrap);
    updateStandaloneSwitcher(getLang());
  }

  function applyLang(lang, { notifyParent = false } = {}) {
    const normalized = lang === "en" ? "en" : "id";
    if (typeof document !== "undefined") {
      document.documentElement.lang = normalized;
      translateSubtree(document.body, normalized);
      updateStandaloneSwitcher(normalized);
      if (
        notifyParent &&
        window.parent &&
        window.parent !== window
      ) {
        try {
          window.parent.postMessage(
            { type: "wtrack:langChanged", lang: normalized },
            location.origin,
          );
        } catch {}
      }
    }
  }

  function setLang(lang) {
    const normalized = lang === "en" ? "en" : "id";
    try {
      localStorage.setItem(STORAGE_KEY, normalized);
    } catch {}
    applyLang(normalized, { notifyParent: true });
  }

  function scheduleRefresh() {
    if (scheduled || typeof document === "undefined") return;
    scheduled = true;
    const raf =
      typeof requestAnimationFrame === "function"
        ? requestAnimationFrame
        : (fn) => setTimeout(fn, 16);
    raf(() => {
      scheduled = false;
      if (document.body) translateSubtree(document.body, getLang());
    });
  }

  function install() {
    if (typeof document === "undefined") return;
    const run = () => {
      mountStandaloneSwitcher();
      applyLang(getLang(), { notifyParent: false });
      if (typeof MutationObserver === "function" && document.body) {
        const obs = new MutationObserver(() => {
          if (!observerPaused) scheduleRefresh();
        });
        obs.observe(document.body, {
          childList: true,
          subtree: true,
          characterData: true,
          attributes: true,
          attributeFilter: ["placeholder", "title", "aria-label"],
        });
      }
      setTimeout(() => applyLang(getLang(), { notifyParent: false }), 150);
      setTimeout(() => applyLang(getLang(), { notifyParent: false }), 600);
      window.addEventListener("hashchange", () => scheduleRefresh());
    };

    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", run);
    } else {
      run();
    }

    window.addEventListener("message", (ev) => {
      if (ev.origin !== location.origin) return;
      if (ev.data?.type === "wtrack:setLang") {
        const next = ev.data.lang === "en" ? "en" : "id";
        try {
          localStorage.setItem(STORAGE_KEY, next);
        } catch {}
        applyLang(next, { notifyParent: false });
      }
    });

    window.addEventListener("storage", (ev) => {
      if (ev.key === STORAGE_KEY) {
        applyLang(ev.newValue === "en" ? "en" : "id", { notifyParent: false });
      }
    });
  }

  const api = { getLang, setLang, translateText, translateSubtree, install };
  if (typeof window !== "undefined") {
    window.SPKI18n = api;
    install();
  }
  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
})(typeof window !== "undefined" ? window : globalThis);
