// Recreate the five downloadable source Excel examples. No runtime or database changes.
const path = require("node:path");
const XLSX = require("../vendor/xlsx.min.js");
for (let i = 1; i <= 5; i++) {
  const n = String(i).padStart(3, "0");
  const wb = XLSX.utils.book_new();
  const rows = [
    [
      "No SPK",
      "Customer",
      "Tanggal SPK",
      "Deadline",
      "SKU Barang Jadi",
      "Nama Barang",
      "Mesin",
      "Bahan",
      "Ukuran",
      "Qty",
      "Satuan",
      "Finishing",
    ],
    [
      `CONTOH-EXCEL-${n}`,
      `Customer Contoh ${i}`,
      "2026-11-18",
      "2026-11-25",
      "",
      "Banner Contoh",
      "Outdoor",
      "Flexi 280",
      "1 x 1 m",
      i + 4,
      "pcs",
      "",
    ],
    [
      `CONTOH-EXCEL-${n}`,
      `Customer Contoh ${i}`,
      "2026-11-18",
      "2026-11-25",
      "",
      "Stiker Contoh",
      "Indoor",
      "Stiker Vinyl",
      "1 x 1 m",
      i,
      "pcs",
      "",
    ],
    ["", "", "", "", "", "Total", "", "", "", 2 * i + 4],
    ["", "", "", "", "", "Catatan: baris footer tidak diimport"],
  ];
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows), "SPK");
  require("node:fs").writeFileSync(
    path.join(__dirname, `contoh-spk-${n}.xlsx`),
    Buffer.from(XLSX.write(wb, { type: "buffer", bookType: "xlsx" })),
  );
}
