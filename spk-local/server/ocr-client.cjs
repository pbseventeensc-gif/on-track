"use strict";
const fs = require("node:fs");
const path = require("node:path");
const { execFile } = require("node:child_process");

const SWIFT_SOURCE = path.join(__dirname, "ocr-apple-vision.swift");
const DEFAULT_BIN = path.resolve(
  __dirname,
  "../../.local-data/spk-local/ocr-apple-vision",
);

function execFileAsync(cmd, args, opts = {}) {
  return new Promise((resolve, reject) => {
    execFile(cmd, args, { maxBuffer: 25 * 1024 * 1024, ...opts }, (err, stdout, stderr) => {
      if (err) {
        err.stdout = stdout;
        err.stderr = stderr;
        reject(err);
      } else {
        resolve({ stdout, stderr });
      }
    });
  });
}

let compilePromise = null;

async function ensureAppleVisionBinary(binPath = DEFAULT_BIN) {
  let needCompile = !fs.existsSync(binPath);
  if (!needCompile && fs.existsSync(SWIFT_SOURCE)) {
    try {
      const srcMtime = fs.statSync(SWIFT_SOURCE).mtimeMs;
      const binMtime = fs.statSync(binPath).mtimeMs;
      if (srcMtime > binMtime) needCompile = true;
    } catch {}
  }
  if (!needCompile) return binPath;
  if (compilePromise) return compilePromise;

  compilePromise = (async () => {
    try {
      fs.mkdirSync(path.dirname(binPath), { recursive: true });
      const cacheDir = "/tmp/swift-module-cache";
      fs.mkdirSync(cacheDir, { recursive: true });
      await execFileAsync(
        "swiftc",
        ["-O", "-module-cache-path", cacheDir, SWIFT_SOURCE, "-o", binPath],
        { timeout: 60000 },
      );
      return binPath;
    } finally {
      compilePromise = null;
    }
  })();

  return compilePromise;
}

function getOcrServiceUrl() {
  return String(process.env.OCR_SERVICE_URL || "")
    .trim()
    .replace(/\/+$/, "");
}

async function checkOcrHealth() {
  const serviceUrl = getOcrServiceUrl();
  if (serviceUrl) {
    try {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 4000);
      const res = await fetch(`${serviceUrl}/health`, { signal: ctrl.signal });
      clearTimeout(timer);
      if (!res.ok) {
        return {
          ok: false,
          engine: "offline",
          mode: "sidecar",
          url: serviceUrl,
          reason: `OCR sidecar merespons HTTP ${res.status}`,
        };
      }
      const data = await res.json();
      return {
        ok: Boolean(data?.ok),
        engine: String(data?.engine || "sidecar"),
        gpu: Boolean(data?.gpu),
        mode: "sidecar",
        url: serviceUrl,
      };
    } catch (err) {
      return {
        ok: false,
        engine: "offline",
        mode: "sidecar",
        url: serviceUrl,
        reason: `OCR sidecar tidak dapat dihubungi (${err.message})`,
      };
    }
  }

  if (process.platform === "darwin" && fs.existsSync(SWIFT_SOURCE)) {
    return {
      ok: true,
      engine: "apple-vision",
      gpu: true,
      mode: "local-macos",
    };
  }

  return {
    ok: false,
    engine: "offline",
    mode: "unconfigured",
    reason:
      "OCR sidecar belum aktif. Jalankan ocr-service/ dan set OCR_SERVICE_URL=http://127.0.0.1:8001",
  };
}

async function runOcrViaSidecar(serviceUrl, filePath, docType) {
  const buf = fs.readFileSync(filePath);
  const ext = path.extname(filePath).toLowerCase();
  const mimeMap = {
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".png": "image/png",
    ".webp": "image/webp",
    ".pdf": "application/pdf",
  };
  const form = new FormData();
  const blob = new Blob([buf], {
    type: mimeMap[ext] || "application/octet-stream",
  });
  form.append("file", blob, path.basename(filePath));
  form.append("doc_type", docType || "supplier_receipt");

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 90000);
  try {
    const res = await fetch(`${serviceUrl}/extract`, {
      method: "POST",
      body: form,
      signal: ctrl.signal,
    });
    const text = await res.text();
    let parsed;
    try {
      parsed = JSON.parse(text);
    } catch {
      throw new Error(`Respons OCR sidecar tidak valid: ${text.slice(0, 200)}`);
    }
    if (!res.ok || !parsed?.ok) {
      throw new Error(parsed?.detail || parsed?.error || `OCR gagal (HTTP ${res.status})`);
    }
    return parsed;
  } finally {
    clearTimeout(timer);
  }
}

async function runOcrViaAppleVision(filePath) {
  const binPath = await ensureAppleVisionBinary();
  const { stdout } = await execFileAsync(binPath, [filePath], { timeout: 60000 });
  const parsed = JSON.parse(String(stdout || "").trim());
  if (!parsed?.ok) {
    throw new Error(parsed?.error || "Apple Vision gagal membaca dokumen.");
  }
  return parsed;
}

async function runOcrOnFile(filePath, { docType = "supplier_receipt" } = {}) {
  const serviceUrl = getOcrServiceUrl();
  if (serviceUrl) {
    return runOcrViaSidecar(serviceUrl, filePath, docType);
  }
  if (process.platform === "darwin" && fs.existsSync(SWIFT_SOURCE)) {
    return runOcrViaAppleVision(filePath);
  }
  throw new Error(
    "Engine OCR tidak tersedia. Set OCR_SERVICE_URL ke layanan ocr-service atau jalankan di macOS.",
  );
}

module.exports = {
  checkOcrHealth,
  runOcrOnFile,
  ensureAppleVisionBinary,
};
