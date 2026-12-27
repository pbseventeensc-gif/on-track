"use strict";
const path = require("node:path");
const XLSX = require("../vendor/xlsx.min.js");
const SPKImportParser = require("../shared/import-parser.js");

const ALLOWED_EXT = /\.(xlsx|xls|csv)$/i;

function parseExcelBuffer(buffer, filename) {
  const safeName = path.basename(String(filename || "spk.xlsx"));
  if (!ALLOWED_EXT.test(safeName)) {
    const err = new Error(
      `Format file "${safeName}" tidak didukung. Gunakan .xlsx, .xls, atau .csv.`,
    );
    err.status = 400;
    throw err;
  }
  const wb = XLSX.read(buffer, { type: "buffer", cellDates: true });
  const docs = [];
  const errors = [];
  const ignored = [];

  for (const sheetName of wb.SheetNames) {
    const sheet = wb.Sheets[sheetName];
    const rows = XLSX.utils.sheet_to_json(sheet, {
      header: 1,
      defval: "",
      raw: false,
    });
    if (!rows.some((r) => r.some((v) => String(v).trim()))) continue;
    const rawRows = XLSX.utils.sheet_to_json(sheet, {
      header: 1,
      defval: "",
      raw: true,
    });
    try {
      const result = SPKImportParser.parseRows(
        rows,
        safeName,
        sheetName,
        rawRows,
      );
      docs.push(...result.documents);
      errors.push(
        ...result.errors.map((e) => ({
          ...e,
          file: safeName,
          sheet: sheetName,
        })),
      );
      ignored.push(
        ...result.ignored.map((e) => ({
          ...e,
          file: safeName,
          sheet: sheetName,
        })),
      );
    } catch (e) {
      errors.push({ file: safeName, sheet: sheetName, reason: e.message });
    }
  }

  const grouped = new Map();
  for (const doc of docs) {
    const key = doc.number
      ? doc.number.toLowerCase()
      : `${doc.sourceFile}|${doc.sheetName}`;
    if (grouped.has(key)) grouped.get(key).lines.push(...doc.lines);
    else grouped.set(key, doc);
  }

  return {
    filename: safeName,
    documents: [...grouped.values()],
    errors,
    ignored,
  };
}

function importExcelBuffer(store, buffer, filename, { designerName = "" } = {}) {
  const parsed = parseExcelBuffer(buffer, filename);
  if (designerName) {
    for (const doc of parsed.documents) {
      if (!String(doc.designer || "").trim()) {
        doc.designer = String(designerName).trim();
      }
    }
  }
  if (!parsed.documents.length) {
    return {
      ok: false,
      status: 422,
      filename: parsed.filename,
      error:
        parsed.errors[0]?.reason ||
        `Tidak ada dokumen SPK valid ditemukan di "${parsed.filename}".`,
      imported: [],
      skipped: [],
      errors: parsed.errors,
      ignoredCount: parsed.ignored.length,
    };
  }

  const missingNumber = parsed.documents.filter(
    (d) => !String(d.number || "").trim(),
  );
  if (missingNumber.length) {
    return {
      ok: false,
      status: 422,
      filename: parsed.filename,
      error: `Nomor SPK tidak terbaca di "${parsed.filename}". Pastikan header/kolom Nomor SPK terisi.`,
      imported: [],
      skipped: [],
      errors: parsed.errors,
      ignoredCount: parsed.ignored.length,
    };
  }

  const result = store.upsertImport(parsed.documents);
  return {
    ok: true,
    status: 200,
    filename: parsed.filename,
    imported: result.imported,
    updated: result.updated,
    skipped: result.skipped,
    warnings: result.warnings,
    errors: parsed.errors,
    ignoredCount: parsed.ignored.length,
    version: result.version,
  };
}

module.exports = { parseExcelBuffer, importExcelBuffer };
