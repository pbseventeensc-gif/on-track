"use strict";

const MONTHS_ID = {
  januari: "01",
  jan: "01",
  februari: "02",
  feb: "02",
  maret: "03",
  mar: "03",
  april: "04",
  apr: "04",
  mei: "05",
  may: "05",
  juni: "06",
  jun: "06",
  juli: "07",
  jul: "07",
  agustus: "08",
  agu: "08",
  agt: "08",
  aug: "08",
  september: "09",
  sep: "09",
  oktober: "10",
  okt: "10",
  oct: "10",
  november: "11",
  nov: "11",
  desember: "12",
  des: "12",
  dec: "12",
};

const KNOWN_UNITS = new Set([
  "ROL",
  "ROLL",
  "GLN",
  "GALON",
  "PCS",
  "PC",
  "BOX",
  "SET",
  "LBR",
  "LEMBAR",
  "M",
  "M2",
  "KG",
  "GR",
  "LTR",
  "LITER",
  "L",
  "BTL",
  "PACK",
  "PAK",
  "UNIT",
  "DUS",
  "CTN",
  "KARTON",
  "TUBE",
  "KLG",
]);

function normalizeUnit(rawUnit) {
  const u = String(rawUnit || "")
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "");
  if (!u) return "";
  if (u === "PC") return "PCS";
  if (u === "ROL") return "ROLL";
  if (u === "GALON") return "GLN";
  if (u === "LEMBAR") return "LBR";
  if (u === "LITER") return "LTR";
  return u;
}

function groupBlocksIntoRows(blocks, yTolerance = 0.014) {
  const sorted = [...(blocks || [])].sort((a, b) => a.y - b.y || a.x - b.x);
  const rows = [];
  for (const blk of sorted) {
    const text = String(blk?.text || "").trim();
    if (!text) continue;
    let targetRow = null;
    for (let i = rows.length - 1; i >= 0; i--) {
      if (Math.abs(rows[i].y - blk.y) <= yTolerance) {
        targetRow = rows[i];
        break;
      }
      if (blk.y - rows[i].y > yTolerance * 2) break;
    }
    if (!targetRow) {
      targetRow = { y: blk.y, blocks: [] };
      rows.push(targetRow);
    }
    targetRow.blocks.push(blk);
  }
  for (const r of rows) {
    r.blocks.sort((a, b) => a.x - b.x);
    r.text = r.blocks.map((b) => String(b.text || "").trim()).join("  ");
  }
  return rows;
}

function parseDateFromText(text) {
  const s = String(text || "");
  // 4 Desember 2026
  const idMatch = s.match(
    /\b(\d{1,2})\s+(januari|jan|februari|feb|maret|mar|april|apr|mei|may|juni|jun|juli|jul|agustus|agu|agt|aug|september|sep|oktober|okt|oct|november|nov|desember|des|dec)\s+(\d{4})\b/i,
  );
  if (idMatch) {
    const dd = idMatch[1].padStart(2, "0");
    const mm = MONTHS_ID[idMatch[2].toLowerCase()];
    const yyyy = idMatch[3];
    if (mm) return `${yyyy}-${mm}-${dd}`;
  }
  // 04/12/2026 or 04-12-2026
  const numMatch = s.match(/\b(\d{2})[/-](\d{2})[/-](\d{4})\b/);
  if (numMatch) {
    const dd = numMatch[1];
    const mm = numMatch[2];
    const yyyy = numMatch[3];
    if (Number(mm) >= 1 && Number(mm) <= 12 && Number(dd) >= 1 && Number(dd) <= 31) {
      return `${yyyy}-${mm}-${dd}`;
    }
  }
  // 2026-12-04
  const isoMatch = s.match(/\b(\d{4})-(\d{2})-(\d{2})\b/);
  if (isoMatch) return isoMatch[0];
  return "";
}

function parseQtyUnit(text) {
  const s = String(text || "").trim();
  const m = s.match(/(\d+(?:[.,]\d+)?)\s*([A-Za-z]{1,6})\b/);
  if (!m) return null;
  const unit = normalizeUnit(m[2]);
  if (!KNOWN_UNITS.has(m[2].toUpperCase()) && !KNOWN_UNITS.has(unit)) {
    return null;
  }
  const qty = Number(m[1].replace(",", "."));
  if (!Number.isFinite(qty) || qty <= 0) return null;
  return { qty, unit, matchedText: m[0] };
}

function parseSupplierSkuAndName(text) {
  let raw = String(text || "").trim();
  // Match leading [559.200.722], [599,200, 722], (559.200, 723], etc.
  const skuMatch = raw.match(
    /^\s*[\[(]?\s*(\d{3}\s*[.,]\s*\d{3}\s*[.,]\s*\d{3,4})\s*[\])€]*\s*(.*)$/,
  );
  if (skuMatch) {
    const sku = skuMatch[1].replace(/[\s,]+/g, ".");
    const name = skuMatch[2].replace(/^[\s\-–:|]+/, "").trim();
    return { supplierSku: sku, rawName: name || raw };
  }
  return { supplierSku: "", rawName: raw };
}

function isOwnCompanyLine(text) {
  return /\bwellen\b/i.test(String(text || ""));
}

function extractHeaderMetadata(rows, allLines) {
  let supplierName = "";
  let docNumber = "";
  let docDate = "";
  let poRef = "";

  const fullText = allLines.join("\n");
  docDate = parseDateFromText(fullText);

  // PO reference: PO: DFT.75310, POIDFT:75270, O: DFT.76316
  const poMatches = [
    ...fullText.matchAll(/\bP?O\s*[:I|_-]\s*([A-Z]{2,5}[.:/-]?[0-9]{3,8})\b/gi),
    ...fullText.matchAll(/\bPO\s*(?:NO|No|#)?\s*[:.]?\s*([A-Z0-9./_-]{4,20})\b/gi),
  ];
  for (const m of poMatches) {
    const candidate = String(m[1] || "")
      .replace(/^[:I|_-]+/, "")
      .replace(/[.,;]+$/, "")
      .trim();
    if (candidate && !/^(BOX|PCS|GLN|ROL|SO)$/i.test(candidate)) {
      poRef = candidate;
      break;
    }
  }

  // Doc number: Delivery slip path like "Jkt SNG media-JKT/OUTAWI/26/12/00143"
  for (const line of allLines) {
    const slashCode = line.match(/\b([A-Za-z0-9 .-]{2,20}\/[A-Z0-9_-]+\/\d{2}\/\d{2}\/\d{3,6})\b/);
    if (slashCode) {
      docNumber = slashCode[1].trim();
      break;
    }
  }

  // Doc number near "No. SJ"
  if (!docNumber) {
    for (let i = 0; i < rows.length; i++) {
      const rowText = rows[i].text;
      const inline = rowText.match(/No\.?\s*SJ\s*[:.]?\s*([A-Z0-9./-]{4,24})/i);
      if (inline) {
        docNumber = inline[1].trim();
        break;
      }
      if (/No\.?\s*SJ/i.test(rowText)) {
        // Check same row right-hand blocks or adjacent rows (y within 0.03)
        const sjBlock = rows[i].blocks.find((b) => /No\.?\s*SJ/i.test(b.text));
        const nearby = rows
          .filter((r) => Math.abs(r.y - rows[i].y) <= 0.025)
          .flatMap((r) => r.blocks)
          .filter((b) => b !== sjBlock && b.x >= (sjBlock ? sjBlock.x : 0))
          .map((b) => b.text.trim())
          .find((t) => /^[A-Z0-9./-]{5,24}$/i.test(t));
        if (nearby) {
          docNumber = nearby;
          break;
        }
      }
    }
  }

  // Supplier name from top 35% of document, skipping generic headers & own company
  for (const r of rows) {
    if (r.y > 0.35) break;
    for (const blk of r.blocks) {
      const t = blk.text.trim();
      if (t.length < 4) continue;
      if (isOwnCompanyLine(t)) continue;
      if (
        /^(SURAT JALAN|JAKARTA|NO\.?\s*SJ|NO\.?\s*MOBIL|ALAMAT|KEPADA|TELP|FAX|DELIVERY|CUSTOMER|PAGE\b|NPWP|INDONESIA)/i.test(
          t,
        )
      ) {
        continue;
      }
      if (/^\d+$/.test(t) || /^\d{2}[/-]\d{2}[/-]\d{4}/.test(t)) continue;
      if (blk.x < 0.45 && /[A-Za-z]{4,}/.test(t)) {
        supplierName = t.replace(/[,.;]+$/, "").trim();
        break;
      }
    }
    if (supplierName) break;
  }

  return { supplierName, docNumber, docDate, poRef };
}

function parseOdooStyleTable(rows) {
  const headerIdx = rows.findIndex(
    (r) =>
      /\bProduct\b/i.test(r.text) ||
      (/Lot/i.test(r.text) && /Deliver/i.test(r.text)),
  );
  if (headerIdx === -1) return null;

  const headerRow = rows[headerIdx];
  const lotBlk = headerRow.blocks.find((b) => /Lot|Serial/i.test(b.text));
  const delivBlk = headerRow.blocks.find((b) => /Deliver/i.test(b.text));
  const lotMinX = lotBlk ? lotBlk.x - 0.08 : 0.6;
  const delivMinX =
    delivBlk && delivBlk !== lotBlk ? delivBlk.x - 0.05 : 0.8;

  const items = [];
  for (let i = headerIdx + 1; i < rows.length; i++) {
    const r = rows[i];
    if (
      /Customer\s*Com|Pengirim|Penerima|^\s*PO\s*[:I|_-]/i.test(r.text) ||
      r.y > 0.65
    ) {
      break;
    }
    const leftBlocks = [];
    const lotBlocks = [];
    const qtyBlocks = [];
    for (const b of r.blocks) {
      if (b.x >= delivMinX) qtyBlocks.push(b.text.trim());
      else if (b.x >= lotMinX) lotBlocks.push(b.text.trim());
      else leftBlocks.push(b.text.trim());
    }
    const leftText = leftBlocks.join(" ").trim();
    const lotText = lotBlocks.join(" ").trim();
    const qtyText = qtyBlocks.join(" ").trim();
    if (!leftText && !qtyText) continue;

    const parsedQty = parseQtyUnit(qtyText) || parseQtyUnit(r.text);
    const { supplierSku, rawName } = parseSupplierSkuAndName(leftText);
    if (!rawName && !parsedQty) continue;

    items.push({
      supplierSku,
      rawName: rawName || leftText,
      qty: parsedQty ? parsedQty.qty : 1,
      unit: parsedQty ? parsedQty.unit : "",
      lotOrSerial: lotText,
      needsReview: !parsedQty,
    });
  }
  return items.length ? items : null;
}

function parseDotMatrixTable(rows) {
  // Look for table header containing NAMA BARANG / JUMLAH / KETERANGAN
  const headerIdx = rows.findIndex((r) =>
    /NAMA\s*BARANG|JUMLAH/i.test(r.text),
  );
  if (headerIdx === -1) return null;

  // Flatten blocks between header and footer in vertical order
  const bodyBlocks = [];
  for (let i = headerIdx + 1; i < rows.length; i++) {
    const r = rows[i];
    if (
      /Catatan|Barang-barang|PENERIMA|PENGEMUDI|PENGIRIM|DICETAK/i.test(r.text) ||
      r.y > 0.56
    ) {
      break;
    }
    for (const b of r.blocks) {
      const t = b.text.trim();
      if (
        b.x >= 0.63 ||
        !t ||
        /^(CHECKED|U?\s*\d{2}\s*DEC\s*\d{4}|NO|JUMLAH|NAMA BARANG|\d{1,2})$/i.test(t)
      ) {
        continue;
      }
      bodyBlocks.push(b);
    }
  }

  const items = [];
  const pendingNames = [];
  const pendingQtys = [];

  for (const b of bodyBlocks) {
    const t = b.text.trim();
    const qtyInfo = parseQtyUnit(t);
    if (qtyInfo) {
      const namePart = t
        .replace(qtyInfo.matchedText, "")
        .replace(/^\s*\d{1,2}\s+/, "")
        .replace(/^[|\s-]+|[|\s-]+$/g, "")
        .trim();
      if (namePart.length >= 4) {
        items.push({
          supplierSku: "",
          rawName: namePart,
          qty: qtyInfo.qty,
          unit: qtyInfo.unit,
          lotOrSerial: "",
          needsReview: false,
        });
      } else if (pendingNames.length) {
        items.push({
          supplierSku: "",
          rawName: pendingNames.shift(),
          qty: qtyInfo.qty,
          unit: qtyInfo.unit,
          lotOrSerial: "",
          needsReview: false,
        });
      } else {
        pendingQtys.push(qtyInfo);
      }
    } else if (t.length >= 5) {
      if (pendingQtys.length) {
        const q = pendingQtys.shift();
        items.push({
          supplierSku: "",
          rawName: t,
          qty: q.qty,
          unit: q.unit,
          lotOrSerial: "",
          needsReview: false,
        });
      } else {
        pendingNames.push(t);
      }
    }
  }

  // Sort items back if needed; keep order of discovery
  return items.length ? items : null;
}

function parseGenericLines(allLines) {
  const items = [];
  for (const line of allLines) {
    if (
      /^(SURAT JALAN|Kepada|Alamat|Telp|Fax|PO\b|No\.?\s*SJ|Catatan|PENERIMA|PENGIRIM)/i.test(
        line,
      )
    ) {
      continue;
    }
    const qtyInfo = parseQtyUnit(line);
    if (!qtyInfo) continue;
    const rawName = line
      .replace(qtyInfo.matchedText, "")
      .replace(/^\s*\d{1,2}[.)]?\s+/, "")
      .replace(/\|/g, " ")
      .replace(/\s+/g, " ")
      .trim();
    if (rawName.length < 3) continue;
    const { supplierSku, rawName: cleanName } = parseSupplierSkuAndName(rawName);
    items.push({
      supplierSku,
      rawName: cleanName,
      qty: qtyInfo.qty,
      unit: qtyInfo.unit,
      lotOrSerial: "",
      needsReview: false,
    });
  }
  return items;
}

function parseSupplierReceipt(ocrResult) {
  const pages = Array.isArray(ocrResult?.pages) ? ocrResult.pages : [];
  const allBlocks = pages.flatMap((p) => p.blocks || []);
  const rows = groupBlocksIntoRows(allBlocks);

  let rawLines = rows.map((r) => r.text);
  if (!rawLines.length && ocrResult?.rawMarkdown) {
    rawLines = String(ocrResult.rawMarkdown)
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
  }

  const meta = extractHeaderMetadata(rows, rawLines);
  const items =
    parseOdooStyleTable(rows) ||
    parseDotMatrixTable(rows) ||
    parseGenericLines(rawLines);

  const warnings = [];
  if (!meta.docNumber) {
    warnings.push("Nomor Surat Jalan tidak terbaca otomatis; silakan isi manual.");
  }
  if (!items.length) {
    warnings.push("Baris barang belum terdeteksi; tambahkan baris secara manual dari preview.");
  }
  if (items.some((it) => it.needsReview)) {
    warnings.push("Sebagian baris qty/satuan tidak terbaca jelas; harap periksa sebelum konfirmasi.");
  }

  return {
    extracted: {
      supplierName: meta.supplierName,
      docNumber: meta.docNumber,
      docDate: meta.docDate,
      poRef: meta.poRef,
      items,
    },
    rawLines,
    warnings,
  };
}

module.exports = {
  parseSupplierReceipt,
  groupBlocksIntoRows,
  parseDateFromText,
  parseQtyUnit,
};
