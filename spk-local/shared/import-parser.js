/* Pure Excel row parser, shared by browser and node tests. Never assigns production machines. */
(function (root) {
  "use strict";
  const text = (v) => String(v ?? "").trim();
  const norm = (v) =>
    text(v)
      .toLowerCase()
      .replace(/[^a-z0-9]/g, "");
  const aliases = {
    number: ["nospk", "nomorspk", "spknumber", "spk"],
    invoice: [
      "noinvoice",
      "nomorinvoice",
      "noinv",
      "invoice",
      "inv",
      "nofaktur",
      "faktur",
    ],
    customer: ["customer", "pelanggan", "namapemberikerja", "klien"],
    item: [
      "namabarang",
      "namaitem",
      "deskripsi",
      "barang",
      "item",
      "pekerjaan",
    ],
    machine: ["mesin", "machine"],
    qty: ["qty", "quantity", "jumlah", "kuantitas"],
    unit: ["satuan", "unit", "uom"],
    size: ["ukuran", "size"],
    material: ["bahan", "material", "namabahan"],
    finishing: ["finishing", "finis", "finisihing"],
    sku: ["skubarangjadi", "skuproduk", "sku"],
    deadline: [
      "deadline",
      "dateline",
      "tanggaldateline",
      "tgldateline",
      "tanggaldeadline",
      "tgldeadline",
      "jatuhtempo",
      "duedate",
    ],
    date: ["tanggalspk", "tanggal", "tgl", "date"],
    fileName: ["namafile", "filename"],
    note: ["note", "notes", "catatan", "keterangan"],
  };
  function cleanSpkNumber(raw) {
    const s = text(raw);
    if (!s) return "";
    // Prefer standard SPK pattern (e.g. SPK-1126-04319) ignoring trailing "_190549" timestamp/export suffixes
    const std = s.match(/(?:^|[^A-Za-z0-9])(SPK[-\s]?\d{2,6}[-\s]\d{3,8})(?=$|[^A-Za-z0-9]|_)/i);
    if (std) return std[1].replace(/\s+/g, "-").toUpperCase();
    // Fallback: strip trailing "_190549" or "_20261125_190549" suffixes
    const stripped = s.replace(/(?:_\d{4,})+.*$/, "").trim();
    const m = stripped.match(/(?:^|[^A-Za-z0-9])(SPK[-_ ]?\d[A-Za-z0-9/-]*)/i);
    return m ? m[1] : stripped;
  }
  function number(v) {
    if (typeof v === "number") return Number.isFinite(v) ? v : null;
    let s = text(v).replace(/\s/g, "");
    if (/^\d{1,3}(\.\d{3})+(,\d+)?$/.test(s)) s = s.replace(/\./g, "");
    s = s.replace(",", ".");
    return /^\d+(\.\d+)?$/.test(s) ? Number(s) : null;
  }
  function parseRows(rows, sourceFile, sheetName, rawRows = rows) {
    const header = rows.findIndex(
      (row) =>
        row.some((v) => aliases.item.includes(norm(v))) &&
        row.some((v) => aliases.qty.includes(norm(v))),
    );
    if (header < 0)
      throw Error(
        `${sourceFile} / ${sheetName}: kolom Nama Barang dan Qty tidak ditemukan.`,
      );
    const cols = {};
    Object.entries(aliases).forEach(
      ([key, names]) =>
        (cols[key] = rows[header].findIndex((v) => names.includes(norm(v)))),
    );
    const meta = {};
    const readMetaRow = (row) => {
      const nonempty = row.map(text).filter(Boolean);
      Object.entries(aliases).forEach(([key, names]) => {
        if (
          ![
            "number",
            "invoice",
            "customer",
            "date",
            "deadline",
            "fileName",
            "note",
          ].includes(key)
        )
          return;
        for (let i = 0; i < nonempty.length; i++) {
          const parts = nonempty[i].split(/[:：]/);
          const label = norm(parts[0]);
          if (names.includes(label)) {
            const val =
              text(parts.slice(1).join(":")) ||
              nonempty.slice(i + 1).find((v) => !/^[:：\-]$/.test(v)) ||
              "";
            if (val && !meta[key]) meta[key] = val;
          }
        }
      });
    };
    rows.slice(0, header).forEach(readMetaRow);
    // Standalone SPK number cell in header area (e.g. "SPK-1126-03371" or "SPK-1126-04319_190549")
    if (!meta.number) {
      for (const row of rows.slice(0, header)) {
        for (const v of row) {
          const s = text(v);
          if (/^SPK[-_/ ]?\d[\w/-]*$/i.test(s)) {
            meta.number = cleanSpkNumber(s);
            break;
          }
        }
        if (meta.number) break;
      }
    } else {
      meta.number = cleanSpkNumber(meta.number);
    }
    // Fallback: extract clean SPK number from filename like "SPK-1126-04319_190549.xls" -> "SPK-1126-04319"
    if (!meta.number && sourceFile) {
      const base = text(sourceFile).split(/[/\\]/).pop().replace(/\.[^.]+$/, "");
      const cleaned = cleanSpkNumber(base);
      if (/^SPK[-_ ]?\d/i.test(cleaned)) meta.number = cleaned;
    }
    // Also scan metadata rows located below the item table (e.g. DATELINE / INVOICE / Tgl footer blocks)
    const footerRows = rows.slice(header + 1);
    footerRows.forEach((row) => {
      const qVal = number(row[cols.qty]);
      if (qVal === null || qVal <= 0) readMetaRow(row);
    });
    // Extract signature names below "DESIGN OLEH", "DIBUAT OLEH", "OPERATOR", "DIPERIKSA OLEH", "DISETUJUI OLEH"
    const sigAliases = {
      designer: ["designoleh", "desainoleh", "designer", "desainer"],
      createdBy: ["dibuatoleh", "pembuat"],
      operatorName: ["operator", "operatoroleh"],
      checkedBy: ["diperiksaoleh", "pemeriksa"],
      approvedBy: ["disetujuioleh", "disetujui"],
    };
    const isSigPlaceholder = (v) =>
      !v || /^[\(\)\s_\-\.:]+$/.test(v) || /^(nama\s*file|tgl|invoice|dateline|deadline|total)\b/i.test(v);
    for (let r = 0; r < footerRows.length; r++) {
      const row = footerRows[r];
      const foundCols = [];
      for (let c = 0; c < row.length; c++) {
        const lbl = norm(row[c]);
        if (!lbl) continue;
        for (const [key, names] of Object.entries(sigAliases)) {
          if (names.includes(lbl) && !meta[key]) {
            foundCols.push({ key, col: c });
          }
        }
      }
      if (!foundCols.length) continue;
      for (const { key, col } of foundCols) {
        for (let dr = 1; dr <= 5 && r + dr < footerRows.length; dr++) {
          const nextRow = footerRows[r + dr];
          const candidates = [nextRow[col], nextRow[col - 1], nextRow[col + 1]]
            .map(text)
            .map((v) => v.replace(/^\(+|\)+$/g, "").trim())
            .filter((v) => !isSigPlaceholder(v));
          if (candidates.length) {
            meta[key] = candidates[0];
            break;
          }
        }
      }
    }
    const documents = new Map(),
      ignored = [],
      errors = [];
    const detectedCols = Object.entries(cols)
      .filter(([, idx]) => idx >= 0)
      .map(([key, idx]) => ({ key, idx }))
      .sort((a, b) => a.idx - b.idx);
    const colBounds = {};
    detectedCols.forEach(({ key, idx }, pos) => {
      const prevIdx = pos > 0 ? detectedCols[pos - 1].idx : -1;
      const nextIdx = pos + 1 < detectedCols.length ? detectedCols[pos + 1].idx : Infinity;
      colBounds[key] = { idx, min: prevIdx + 1, max: nextIdx - 1 };
    });
    const pickQty = (rawRow) => {
      const b = colBounds.qty;
      if (!b || !rawRow) return { value: null, col: -1 };
      const candidates = [b.idx];
      for (let d = 1; d <= 2; d++) {
        if (b.idx - d >= b.min) candidates.push(b.idx - d);
        if (b.idx + d <= b.max) candidates.push(b.idx + d);
      }
      for (const c of candidates) {
        const val = number(rawRow[c]);
        if (val !== null && val > 0) return { value: val, col: c };
      }
      return { value: number(rawRow[b.idx]), col: b.idx };
    };
    const pickCell = (row, key, minCol = -1) => {
      const b = colBounds[key];
      if (!b) return "";
      const exact = text(row[b.idx]);
      if (exact) return exact;
      const low = Math.max(b.min, minCol + 1);
      for (let d = 1; d <= 2; d++) {
        if (b.idx - d >= low) {
          const v = text(row[b.idx - d]);
          if (v) return v;
        }
        if (b.idx + d <= b.max) {
          const v = text(row[b.idx + d]);
          if (v) return v;
        }
      }
      return "";
    };
    let lastNumber = meta.number || "",
      lastInvoice = meta.invoice || "",
      lastCustomer = meta.customer || "",
      lastDeadline = meta.deadline || "";
    let inFooterSection = false;
    const footerStartRe =
      /^(sub\s*total|grand\s*total|total|tanda tangan|design oleh|desain oleh|dibuat oleh|diperiksa oleh|disetujui|invoice|nama file|tgl\b|\(_+\))(\b|:|\s|$)/i;
    rows.slice(header + 1).forEach((row, index) => {
      const excelRow = header + index + 2;
      if (row.every((v) => !text(v))) return;
      // Keep numeric Excel cells numeric: formatted 1.234 can mean 1.234 or 1234.
      const qtyPick = pickQty(rawRows[excelRow - 1]);
      const q = qtyPick.value;
      const cell = (key) =>
        key === "finishing"
          ? pickCell(row, key, qtyPick.col)
          : pickCell(row, key);
      const name = cell("item");
      const footer =
        /^(sub\s*total|grand\s*total|total|catatan|note|keterangan|tanda tangan|design oleh|desain oleh|dibuat oleh|diperiksa oleh|disetujui|penerima|hormat kami|dateline|deadline|invoice|nama file|tgl\b|\(_+\))(\b|:|\s|$)/i;
      if (
        (!name || q === null || q <= 0) &&
        row.some((v) => footerStartRe.test(text(v)))
      ) {
        inFooterSection = true;
      }
      if (
        inFooterSection ||
        footer.test(name) ||
        ((!name || q === null || q <= 0) && row.some((v) => footer.test(text(v))))
      ) {
        ignored.push({
          excelRow,
          reason: "Catatan / subtotal / footer",
          raw: row,
        });
        return;
      }
      if (!name || q === null || q <= 0) {
        errors.push({
          excelRow,
          reason: "Nama barang atau qty positif tidak valid",
          raw: row,
        });
        return;
      }
      lastNumber = cell("number") || lastNumber;
      lastInvoice = cell("invoice") || lastInvoice;
      lastCustomer = cell("customer") || lastCustomer;
      lastDeadline = cell("deadline") || lastDeadline;
      const key = lastNumber || `FILE:${sourceFile}:${sheetName}`;
      if (!documents.has(key))
        documents.set(key, {
          number: lastNumber,
          invoice: cell("invoice") || lastInvoice,
          fileName: meta.fileName || "",
          customer: lastCustomer,
          date: cell("date") || meta.date || "",
          deadline: cell("deadline") || lastDeadline,
          note: meta.note || "",
          designer: meta.designer || "",
          createdBy: meta.createdBy || "",
          operatorName: meta.operatorName || "",
          checkedBy: meta.checkedBy || "",
          approvedBy: meta.approvedBy || "",
          sourceFile,
          sheetName,
          lines: [],
        });
      documents.get(key).lines.push({
        name,
        qty: q,
        sourceFile,
        sourceSheet: sheetName,
        unit: cell("unit"),
        size: cell("size"),
        materialRaw: cell("material"),
        machineRaw: cell("machine"),
        finishing: cell("finishing"),
        sourceSku: cell("sku"),
        excelRow,
        raw: row,
      });
    });
    return { documents: [...documents.values()], ignored, errors };
  }
  const api = { parseRows, number };
  if (typeof module !== "undefined") module.exports = api;
  else root.SPKImportParser = api;
})(typeof window === "undefined" ? globalThis : window);
