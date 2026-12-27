"use strict";
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const zlib = require("node:zlib");
const { randomBytes, timingSafeEqual } = require("node:crypto");
const { createStore } = require("./store.cjs");
const { importExcelBuffer } = require("./auto-import.cjs");
const { checkOcrHealth, runOcrOnFile } = require("./ocr-client.cjs");
const { parseSupplierReceipt } = require("./ocr-mapper.cjs");
const { createPhotoStore, PHOTO_URL_PREFIX } = require("./photo-store.cjs");
const { createSyncStatusStore } = require("./sync-status.cjs");

function resolveAgentKey(database, explicitKey) {
  const fromOpt = String(explicitKey || process.env.SPK_AGENT_KEY || "").trim();
  if (fromOpt) return fromOpt;
  if (!database || database === ":memory:") {
    return randomBytes(16).toString("hex");
  }
  const keyFile = path.join(path.dirname(database), "agent-key.txt");
  try {
    const existing = fs.readFileSync(keyFile, "utf8").trim();
    if (existing) return existing;
  } catch {}
  const generated = "spk_" + randomBytes(20).toString("hex");
  fs.mkdirSync(path.dirname(keyFile), { recursive: true });
  fs.writeFileSync(keyFile, generated + "\n", { mode: 0o600 });
  return generated;
}

function keysMatch(provided, expected) {
  const a = Buffer.from(String(provided || ""), "utf8");
  const b = Buffer.from(String(expected || ""), "utf8");
  if (!b.length || a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

function createSpkRoutes({
  database = path.join(
    __dirname,
    "../../.local-data/spk-local/workspace.sqlite",
  ),
  agentKey,
  ocrRunner,
  ocrHealthChecker,
  readyStockAll = false,
  photosDir,
  syncStatusStore,
} = {}) {
  const store = createStore(database, { readyStockAll }),
    token = randomBytes(24).toString("hex"),
    resolvedAgentKey = resolveAgentKey(database, agentKey),
    root = path.resolve(__dirname, ".."),
    ocrUploadDir =
      !database || database === ":memory:"
        ? path.join(os.tmpdir(), "wtrack-spk-ocr-uploads")
        : path.join(path.dirname(database), "ocr-uploads"),
    photoStore = createPhotoStore({
      photosDir:
        photosDir ||
        (!database || database === ":memory:"
          ? ""
          : path.join(path.dirname(database), "photos")),
    }),
    syncStatus =
      syncStatusStore ||
      createSyncStatusStore({
        statusFile:
          !database || database === ":memory:"
            ? ""
            : path.join(path.dirname(database), "sync-status.json"),
      });
  const files = {
    "/spk-local/": "web/index.html",
    "/spk-local": "web/index.html",
    "/spk-local/pwa.html": "web/pwa.html",
    "/spk-local/pwa": "web/pwa.html",
    "/spk-local/manifest.json": "web/manifest.json",
    "/spk-local/sw.js": "web/sw.js",
    "/spk-local/app.js": "web/app.js",
    "/spk-local/app.css": "web/app.css",
    "/spk-local/import-parser.js": "shared/import-parser.js",
  };
  for (const file of fs.readdirSync(path.join(root, "vendor")))
    files["/spk-local/vendor/" + file] = "vendor/" + file;
  for (const file of [
    "dialogs.js",
    "print.js",
    "integration.js",
    "plan-assign.js",
    "ocr-inbound.js",
    "i18n.js",
  ])
    files["/spk-local/" + file] = "web/" + file;
  for (const file of fs.readdirSync(path.join(root, "web/pages")))
    files["/spk-local/pages/" + file] = "web/pages/" + file;
  for (const file of fs
    .readdirSync(path.join(root, "samples"))
    .filter((file) => file.endsWith(".xlsx")))
    files["/spk-local/samples/" + file] = "samples/" + file;
  const policy =
    "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://cdn.jsdelivr.net https://fonts.gstatic.com; img-src 'self' data: blob:; media-src 'self' blob:; connect-src 'self'; frame-ancestors 'self'; object-src 'none'; base-uri 'none'; form-action 'none'";
  const pwaPolicy =
    "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob:; connect-src 'self'; worker-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'";
  const handler = async (req, res, route) => {
    if (!route.startsWith("/spk-local")) return false;
    res.setHeader(
      "Content-Security-Policy",
      route === "/spk-local/pwa.html" || route === "/spk-local/pwa"
        ? pwaPolicy
        : policy,
    );
    res.setHeader(
      "Cache-Control",
      route.startsWith("/spk-local/vendor/")
        ? "public, max-age=86400, immutable"
        : "no-store",
    );
    res.setHeader("X-Content-Type-Options", "nosniff");
    const sendBuf = (status, contentType, rawBuf) => {
      const buf = Buffer.isBuffer(rawBuf) ? rawBuf : Buffer.from(rawBuf, "utf8");
      const acceptsGzip = /\bgzip\b/i.test(String(req.headers["accept-encoding"] || ""));
      const shouldGzip = acceptsGzip && buf.length >= 1024 && /json|javascript|text\/|svg/.test(contentType);
      const out = shouldGzip ? zlib.gzipSync(buf) : buf;
      const headers = {
        "Content-Type": contentType,
        "Content-Length": out.length,
      };
      if (shouldGzip) {
        headers["Content-Encoding"] = "gzip";
        headers["Vary"] = "Accept-Encoding";
      }
      res.writeHead(status, headers);
      res.end(req.method === "HEAD" ? undefined : out);
    };
    const json = (status, data) => {
      sendBuf(status, "application/json; charset=utf-8", JSON.stringify(data));
    };
    if (route === "/spk-local/api/state" && req.method === "GET") {
      const reqUrl = new URL(req.url, "http://localhost");
      const versionParam = reqUrl.searchParams.get("version");
      const curVer = store.read().version;
      if (versionParam !== null && Number(versionParam) === curVer) {
        res.writeHead(204);
        res.end();
        return true;
      }
      const isLite = reqUrl.searchParams.get("lite") === "1";
      const curSync = syncStatus.read();
      const cacheKey = `${isLite ? "lite" : "full"}:${curSync.last_sync_at || ""}`;
      if (handler._stateCacheVer !== curVer) {
        handler._stateCacheVer = curVer;
        handler._stateCache = {};
      }
      if (!handler._stateCache[cacheKey]) {
        const viewData = store.view();
        const payload = isLite
          ? {
              ...viewData,
              syncStatus: curSync,
              jobs: (viewData.jobs || []).map((j) =>
                j?.qc?.photoDataUrl &&
                String(j.qc.photoDataUrl).startsWith("data:")
                  ? { ...j, qc: { ...j.qc, photoDataUrl: "__has_photo__" } }
                  : j,
              ),
            }
          : { ...viewData, syncStatus: curSync };
        const raw = Buffer.from(JSON.stringify(payload), "utf8");
        handler._stateCache[cacheKey] = {
          raw,
          gz: zlib.gzipSync(raw),
        };
      }
      const entry = handler._stateCache[cacheKey];
      const acceptsGzip = /\bgzip\b/i.test(String(req.headers["accept-encoding"] || ""));
      const out = acceptsGzip ? entry.gz : entry.raw;
      const headers = {
        "Content-Type": "application/json; charset=utf-8",
        "Content-Length": out.length,
      };
      if (acceptsGzip) {
        headers["Content-Encoding"] = "gzip";
        headers["Vary"] = "Accept-Encoding";
      }
      res.writeHead(200, headers);
      res.end(req.method === "HEAD" ? undefined : out);
      return true;
    }
    if (route === "/spk-local/api/sync-status" && req.method === "GET") {
      json(200, { ok: true, ...syncStatus.read() });
      return true;
    }
    if (route === "/spk-local/api/auto-import/health" && req.method === "GET") {
      if (!keysMatch(req.headers["x-spk-agent-key"], resolvedAgentKey)) {
        json(401, { ok: false, error: "API key agent tidak valid." });
        return true;
      }
      syncStatus.record("spk", { source: "health", ok: true });
      const s = store.read();
      json(200, {
        ok: true,
        mode: "local-sqlite",
        version: s.version,
        ordersCount: (s.orders || []).length,
        last_sync_at: syncStatus.read().last_sync_at,
      });
      return true;
    }
    if (route === "/spk-local/api/auto-import" && req.method === "POST") {
      if (!keysMatch(req.headers["x-spk-agent-key"], resolvedAgentKey)) {
        json(401, { ok: false, error: "API key agent tidak valid." });
        return true;
      }
      const chunks = [];
      let size = 0;
      req.setTimeout(30000, () => req.destroy());
      try {
        for await (const chunk of req) {
          size += chunk.length;
          if (size > 10 * 1024 * 1024) {
            json(413, { ok: false, error: "Ukuran file maksimal 10 MB." });
            return true;
          }
          chunks.push(chunk);
        }
        const rawBody = Buffer.concat(chunks);
        if (!rawBody.length) {
          json(400, { ok: false, error: "Body file kosong." });
          return true;
        }
        const contentType = String(req.headers["content-type"] || "").toLowerCase();
        const reqUrl = new URL(req.url, "http://localhost");
        let fileBuffer = rawBody;
        let filename =
          reqUrl.searchParams.get("filename") ||
          String(req.headers["x-filename"] || "");
        let designerName =
          reqUrl.searchParams.get("designer") ||
          String(req.headers["x-designer-name"] || "");
        try {
          if (filename) filename = decodeURIComponent(filename);
        } catch {}
        try {
          if (designerName) designerName = decodeURIComponent(designerName);
        } catch {}

        if (contentType.includes("application/json")) {
          const parsedBody = JSON.parse(rawBody.toString("utf8"));
          if (!parsedBody || typeof parsedBody.contentBase64 !== "string") {
            json(400, { ok: false, error: "Field contentBase64 wajib diisi." });
            return true;
          }
          filename = parsedBody.filename || filename || "spk.xlsx";
          designerName = parsedBody.designerName || designerName || "";
          fileBuffer = Buffer.from(parsedBody.contentBase64, "base64");
        } else {
          filename = filename || "spk.xlsx";
        }

        const result = importExcelBuffer(store, fileBuffer, filename, {
          designerName,
        });
        syncStatus.record("spk", {
          source: "auto-import",
          filename,
          importedCount: Array.isArray(result.imported) ? result.imported.length : 0,
          updatedCount: Array.isArray(result.updated) ? result.updated.length : 0,
          ok: Boolean(result.ok),
        });
        json(result.status || 200, result);
      } catch (e) {
        json(e.status || 400, { ok: false, error: e.message });
      }
      return true;
    }
    if (route === "/spk-local/api/command" && req.method === "POST") {
      if (req.headers["x-spk-token"] !== token) {
        json(403, { error: "Sesi lokal tidak valid; muat ulang halaman." });
        return true;
      }
      if (req.headers.origin) {
        let originHost = "";
        try {
          originHost = new URL(req.headers.origin).host;
        } catch {}
        const forwardedHost = String(req.headers["x-forwarded-host"] || "")
          .split(",")[0]
          .trim();
        const allowedHosts = new Set(
          [req.headers.host, forwardedHost].filter(Boolean),
        );
        if (!originHost || !allowedHosts.has(originHost)) {
          json(403, { error: "Origin tidak sesuai" });
          return true;
        }
      }
      let body = "",
        size = 0;
      req.setTimeout(15000, () => req.destroy());
      try {
        for await (const chunk of req) {
          size += chunk.length;
          if (size > 10 * 1024 * 1024) {
            json(413, { error: "Batch maksimal 10 MB" });
            return true;
          }
          body += chunk;
        }
        const data = JSON.parse(body);
        if (
          data?.action === "qcUpdate" &&
          typeof data?.payload?.photoDataUrl === "string" &&
          data.payload.photoDataUrl.startsWith("data:image/")
        ) {
          data.payload = {
            ...data.payload,
            photoDataUrl: photoStore.externalizeDataUrl(
              data.payload.photoDataUrl,
              { jobId: data.payload.jobId },
            ),
          };
        }
        const nextView = store.command(data.action, data.payload, data.version);
        json(200, { ...nextView, syncStatus: syncStatus.read() });
      } catch (e) {
        json(e.status || 400, { error: e.message });
      }
      return true;
    }
    if (route === "/spk-local/api/qc-photos" && req.method === "POST") {
      if (req.headers["x-spk-token"] !== token) {
        json(403, { ok: false, error: "Sesi lokal tidak valid; muat ulang halaman." });
        return true;
      }
      if (req.headers.origin) {
        let originHost = "";
        try {
          originHost = new URL(req.headers.origin).host;
        } catch {}
        const forwardedHost = String(req.headers["x-forwarded-host"] || "")
          .split(",")[0]
          .trim();
        const allowedHosts = new Set(
          [req.headers.host, forwardedHost].filter(Boolean),
        );
        if (!originHost || !allowedHosts.has(originHost)) {
          json(403, { ok: false, error: "Origin tidak sesuai" });
          return true;
        }
      }
      let body = "",
        size = 0;
      req.setTimeout(30000, () => req.destroy());
      try {
        for await (const chunk of req) {
          size += chunk.length;
          if (size > 8 * 1024 * 1024) {
            json(413, { ok: false, error: "Ukuran payload foto maksimal 8 MB." });
            return true;
          }
          body += chunk;
        }
        const data = JSON.parse(body || "{}");
        const saved = photoStore.savePhotoDataUrl(data.dataUrl, {
          jobId: data.jobId,
        });
        json(200, { ok: true, ...saved });
      } catch (e) {
        json(e.status || 400, { ok: false, error: e.message });
      }
      return true;
    }
    if (
      route.startsWith(PHOTO_URL_PREFIX) &&
      ["GET", "HEAD"].includes(req.method)
    ) {
      const relPath = route.slice(PHOTO_URL_PREFIX.length);
      const found = photoStore.resolvePhotoPath(relPath);
      if (!found) {
        res.writeHead(404);
        res.end("Tidak ditemukan");
        return true;
      }
      const rawBuf = fs.readFileSync(found.absPath);
      res.writeHead(200, {
        "Content-Type": found.mime,
        "Content-Length": rawBuf.length,
        "Cache-Control": "private, max-age=86400, immutable",
      });
      res.end(req.method === "HEAD" ? undefined : rawBuf);
      return true;
    }
    if (route === "/spk-local/api/ocr/health" && req.method === "GET") {
      try {
        const health = ocrHealthChecker
          ? await ocrHealthChecker()
          : await checkOcrHealth();
        json(200, health);
      } catch (e) {
        json(500, { ok: false, engine: "offline", reason: e.message });
      }
      return true;
    }
    if (route === "/spk-local/api/ocr/extract" && req.method === "POST") {
      if (req.headers["x-spk-token"] !== token) {
        json(403, { ok: false, error: "Sesi lokal tidak valid; muat ulang halaman." });
        return true;
      }
      if (req.headers.origin) {
        let originHost = "";
        try {
          originHost = new URL(req.headers.origin).host;
        } catch {}
        const forwardedHost = String(req.headers["x-forwarded-host"] || "")
          .split(",")[0]
          .trim();
        const allowedHosts = new Set(
          [req.headers.host, forwardedHost].filter(Boolean),
        );
        if (!originHost || !allowedHosts.has(originHost)) {
          json(403, { ok: false, error: "Origin tidak sesuai" });
          return true;
        }
      }
      let body = "",
        size = 0;
      req.setTimeout(90000, () => req.destroy());
      try {
        for await (const chunk of req) {
          size += chunk.length;
          if (size > 16 * 1024 * 1024) {
            json(413, { ok: false, error: "Ukuran payload maksimal 16 MB." });
            return true;
          }
          body += chunk;
        }
        const data = JSON.parse(body || "{}");
        const rawName = path.basename(String(data.filename || "sj-scan.jpg"));
        const ext = path.extname(rawName).toLowerCase();
        if (![".jpg", ".jpeg", ".png", ".webp", ".pdf"].includes(ext)) {
          json(400, {
            ok: false,
            error: "Format tidak didukung. Gunakan JPG, PNG, WEBP, atau PDF.",
          });
          return true;
        }
        if (typeof data.contentBase64 !== "string" || !data.contentBase64.trim()) {
          json(400, { ok: false, error: "File scan wajib diunggah." });
          return true;
        }
        const base64Str = data.contentBase64.replace(/^data:[^;]+;base64,/, "");
        const fileBuf = Buffer.from(base64Str, "base64");
        if (!fileBuf.length || fileBuf.length > 12 * 1024 * 1024) {
          json(400, {
            ok: false,
            error: "Ukuran file harus antara 1 byte hingga 12 MB.",
          });
          return true;
        }
        fs.mkdirSync(ocrUploadDir, { recursive: true });
        const fileId = `ocr_${Date.now()}_${randomBytes(4).toString("hex")}${ext}`;
        const savedPath = path.join(ocrUploadDir, fileId);
        fs.writeFileSync(savedPath, fileBuf);

        const docType = String(data.docType || "supplier_receipt");
        const ocrRaw = ocrRunner
          ? await ocrRunner(savedPath, { docType })
          : await runOcrOnFile(savedPath, { docType });
        const mapped = parseSupplierReceipt(ocrRaw);
        const blocks = Array.isArray(ocrRaw?.pages?.[0]?.blocks)
          ? ocrRaw.pages[0].blocks
          : [];
        json(200, {
          ok: true,
          engine: String(ocrRaw?.engine || "ocr"),
          fileId,
          filename: rawName,
          previewUrl: `/spk-local/api/ocr/files/${fileId}`,
          blocks,
          ...mapped,
        });
      } catch (e) {
        json(e.status || 400, { ok: false, error: e.message });
      }
      return true;
    }
    if (route.startsWith("/spk-local/api/ocr/files/") && ["GET", "HEAD"].includes(req.method)) {
      const fileId = route.slice("/spk-local/api/ocr/files/".length);
      if (!/^ocr_[a-zA-Z0-9_-]+\.(jpg|jpeg|png|webp|pdf)$/i.test(fileId)) {
        res.writeHead(404);
        res.end("Tidak ditemukan");
        return true;
      }
      const target = path.join(ocrUploadDir, fileId);
      if (!fs.existsSync(target)) {
        res.writeHead(404);
        res.end("Tidak ditemukan");
        return true;
      }
      const ext = path.extname(fileId).toLowerCase();
      const mimeMap = {
        ".jpg": "image/jpeg",
        ".jpeg": "image/jpeg",
        ".png": "image/png",
        ".webp": "image/webp",
        ".pdf": "application/pdf",
      };
      const rawBuf = fs.readFileSync(target);
      res.writeHead(200, {
        "Content-Type": mimeMap[ext] || "application/octet-stream",
        "Content-Length": rawBuf.length,
        "Cache-Control": "private, max-age=3600",
      });
      res.end(req.method === "HEAD" ? undefined : rawBuf);
      return true;
    }
    if (route === "/spk-local/api/backup" && req.method === "GET") {
      res.setHeader(
        "Content-Disposition",
        'attachment; filename="spk-local-backup.json"',
      );
      json(200, store.read());
      return true;
    }
    if (!files[route] || !["GET", "HEAD"].includes(req.method)) {
      res.writeHead(404);
      res.end("Tidak ditemukan");
      return true;
    }
    const file = path.join(root, files[route]);
    let content = fs.readFileSync(file);
    const ext = path.extname(file);
    if (ext === ".html") {
      const bust = Date.now();
      content = content
        .toString()
        .replace("__SPK_TOKEN__", token)
        .replace(
          /((?:src|href)="\/spk-local\/(?:app\.css|app\.js|print\.js|dialogs\.js|plan-assign\.js|ocr-inbound\.js|i18n\.js|pages\/[^"]+))"/g,
          `$1?v=${bust}"`,
        );
    }
    const mime =
      {
        ".html": "text/html; charset=utf-8",
        ".js": "text/javascript; charset=utf-8",
        ".json": "application/manifest+json; charset=utf-8",
        ".css": "text/css; charset=utf-8",
        ".woff2": "font/woff2",
        ".jpg": "image/jpeg",
        ".jpeg": "image/jpeg",
        ".png": "image/png",
        ".svg": "image/svg+xml",
        ".xlsx":
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      }[ext] || "application/octet-stream";
    sendBuf(200, mime, content);
    return true;
  };
  handler.close = () => store.close();
  handler.agentKey = resolvedAgentKey;
  handler.photoStore = photoStore;
  handler.syncStatus = syncStatus;
  return handler;
}
module.exports = { createSpkRoutes };
