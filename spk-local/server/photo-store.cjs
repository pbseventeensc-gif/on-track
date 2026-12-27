"use strict";
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { randomBytes } = require("node:crypto");

const MAX_PHOTO_BYTES = 5 * 1024 * 1024;
const PHOTO_URL_PREFIX = "/spk-local/api/qc-photos/";
const REL_PATH_RE = /^(\d{4}-\d{2}-\d{2})\/(qc_[a-zA-Z0-9_-]+\.(webp|jpg|jpeg|png))$/;

const MIME_TO_EXT = {
  "image/webp": "webp",
  "image/jpeg": "jpg",
  "image/jpg": "jpg",
  "image/png": "png",
};

const EXT_TO_MIME = {
  webp: "image/webp",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
};

function formatJakartaDate(date = new Date()) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

function sanitizeJobId(jobId) {
  const safe = String(jobId || "item")
    .replace(/[^a-zA-Z0-9_-]/g, "")
    .slice(0, 32);
  return safe || "item";
}

function detectImageMime(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 12) return "";
  // WEBP: RIFF....WEBP
  if (
    buffer[0] === 0x52 &&
    buffer[1] === 0x49 &&
    buffer[2] === 0x46 &&
    buffer[3] === 0x46 &&
    buffer[8] === 0x57 &&
    buffer[9] === 0x45 &&
    buffer[10] === 0x42 &&
    buffer[11] === 0x50
  ) {
    return "image/webp";
  }
  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return "image/jpeg";
  }
  // PNG: 89 50 4E 47
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47
  ) {
    return "image/png";
  }
  return "";
}

function parseDataUrl(dataUrl) {
  const match = String(dataUrl || "").match(
    /^data:(image\/(?:webp|jpeg|jpg|png));base64,([A-Za-z0-9+/=\s]+)$/i,
  );
  if (!match) {
    const err = new Error(
      "Format foto tidak didukung. Gunakan WebP, JPEG, atau PNG.",
    );
    err.status = 400;
    throw err;
  }
  const declaredMime = match[1].toLowerCase() === "image/jpg"
    ? "image/jpeg"
    : match[1].toLowerCase();
  const buffer = Buffer.from(match[2].replace(/\s+/g, ""), "base64");
  return { declaredMime, buffer };
}

function createPhotoStore({ photosDir } = {}) {
  const resolvedDir = photosDir
    ? path.resolve(photosDir)
    : path.join(os.tmpdir(), "wtrack-spk-qc-photos");

  function savePhotoBuffer(buffer, { jobId = "item", mime = "" } = {}) {
    if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
      const err = new Error("Data foto kosong.");
      err.status = 400;
      throw err;
    }
    if (buffer.length > MAX_PHOTO_BYTES) {
      const err = new Error("Ukuran foto maksimal 5 MB.");
      err.status = 413;
      throw err;
    }
    const detectedMime = detectImageMime(buffer);
    if (!detectedMime || !MIME_TO_EXT[detectedMime]) {
      const err = new Error(
        "File bukan gambar valid (hanya WebP, JPEG, atau PNG).",
      );
      err.status = 400;
      throw err;
    }
    const normalizedDeclared =
      mime && mime.toLowerCase() === "image/jpg"
        ? "image/jpeg"
        : String(mime || "").toLowerCase();
    if (normalizedDeclared && normalizedDeclared !== detectedMime) {
      const err = new Error("Tipe MIME foto tidak sesuai dengan isi file.");
      err.status = 400;
      throw err;
    }

    const ext = MIME_TO_EXT[detectedMime];
    const dateFolder = formatJakartaDate();
    const safeJob = sanitizeJobId(jobId);
    const filename = `qc_${safeJob}_${Date.now()}_${randomBytes(4).toString("hex")}.${ext}`;
    const relativePath = `${dateFolder}/${filename}`;
    const absDir = path.join(resolvedDir, dateFolder);
    const absPath = path.join(absDir, filename);
    const tmpPath = absPath + ".tmp";

    fs.mkdirSync(absDir, { recursive: true });
    fs.writeFileSync(tmpPath, buffer);
    fs.renameSync(tmpPath, absPath);

    return {
      url: PHOTO_URL_PREFIX + relativePath,
      relativePath,
      bytes: buffer.length,
      mime: detectedMime,
    };
  }

  function savePhotoDataUrl(dataUrl, { jobId = "item" } = {}) {
    const { declaredMime, buffer } = parseDataUrl(dataUrl);
    return savePhotoBuffer(buffer, { jobId, mime: declaredMime });
  }

  function resolvePhotoPath(relPath) {
    const cleaned = String(relPath || "").replace(/^\/+/, "");
    const match = cleaned.match(REL_PATH_RE);
    if (!match) return null;
    const absPath = path.resolve(resolvedDir, match[1], match[2]);
    if (!absPath.startsWith(resolvedDir + path.sep)) return null;
    if (!fs.existsSync(absPath)) return null;
    const ext = match[3].toLowerCase();
    return {
      absPath,
      mime: EXT_TO_MIME[ext] || "application/octet-stream",
    };
  }

  function externalizeDataUrl(value, { jobId = "item" } = {}) {
    if (typeof value !== "string") return value;
    if (!value.startsWith("data:image/")) return value;
    return savePhotoDataUrl(value, { jobId }).url;
  }

  return {
    photosDir: resolvedDir,
    urlPrefix: PHOTO_URL_PREFIX,
    savePhotoBuffer,
    savePhotoDataUrl,
    resolvePhotoPath,
    externalizeDataUrl,
  };
}

module.exports = {
  createPhotoStore,
  detectImageMime,
  MAX_PHOTO_BYTES,
  PHOTO_URL_PREFIX,
};
