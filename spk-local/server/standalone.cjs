"use strict";
const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const zlib = require("node:zlib");
const {
  createHmac,
  randomBytes,
  scryptSync,
  timingSafeEqual,
} = require("node:crypto");
const { createSpkRoutes } = require("./http.cjs");
const { decorateShell } = require("./shell.cjs");
const { createSJRoutes } = require("../../sj-local/server.cjs");
const { loadEnvFile } = require("./env.cjs");
const { createPhotoStore } = require("./photo-store.cjs");
const { createSyncStatusStore } = require("./sync-status.cjs");

const SPK_LOCAL_ROOT = path.resolve(__dirname, "..");
const REPO_ROOT = path.resolve(SPK_LOCAL_ROOT, "..");
const COOKIE_NAME = "spk_session";
const SESSION_MAX_AGE_SEC = 7 * 24 * 60 * 60; // 7 days

const PUBLIC_ASSET_MAP = {
  "/js/vendor/lottie.min.js": {
    rel: "js/vendor/lottie.min.js",
    mime: "text/javascript; charset=utf-8",
  },
  "/js/useanimations_icons.js": {
    rel: "js/useanimations_icons.js",
    mime: "text/javascript; charset=utf-8",
  },
  "/js/material_seed.js": {
    rel: "js/material_seed.js",
    mime: "text/javascript; charset=utf-8",
  },
  "/assets/wellen-wall-mark.svg": {
    rel: "assets/wellen-wall-mark.svg",
    mime: "image/svg+xml",
  },
};

const UNAUTH_SPK_STATIC = new Set([
  "/spk-local/vendor/wellen-print-logo.jpg",
  "/spk-local/manifest.json",
  "/spk-local/sw.js",
]);

function resolveDefaultDataDir() {
  if (process.env.SPK_DATA_DIR) {
    return path.resolve(process.env.SPK_DATA_DIR);
  }
  const localDataDir = path.join(REPO_ROOT, ".local-data");
  if (fs.existsSync(localDataDir)) {
    return path.join(localDataDir, "spk-local");
  }
  return path.join(process.cwd(), "data");
}

function resolveStaticAsset(rel) {
  const candidates = [
    path.join(SPK_LOCAL_ROOT, "vendor-assets", rel),
    path.join(REPO_ROOT, rel),
  ];
  for (const file of candidates) {
    if (fs.existsSync(file) && fs.statSync(file).isFile()) {
      return file;
    }
  }
  return null;
}

function hashPassword(password) {
  const salt = randomBytes(16).toString("hex");
  const hash = scryptSync(String(password), salt, 64).toString("hex");
  return `scrypt$${salt}$${hash}`;
}

function verifyPassword(password, stored) {
  if (typeof stored !== "string" || !stored.startsWith("scrypt$")) return false;
  const parts = stored.split("$");
  if (parts.length !== 3) return false;
  const [, salt, hexHash] = parts;
  try {
    const expected = Buffer.from(hexHash, "hex");
    const actual = scryptSync(String(password), salt, expected.length);
    return expected.length === actual.length && timingSafeEqual(expected, actual);
  } catch {
    return false;
  }
}

function loadOrCreateSessionSecret(dataDir, explicitSecret) {
  const fromEnv = String(
    explicitSecret || process.env.SPK_SESSION_SECRET || "",
  ).trim();
  if (fromEnv) return fromEnv;
  if (!dataDir) return randomBytes(32).toString("hex");
  const secretFile = path.join(dataDir, "session-secret.txt");
  try {
    const existing = fs.readFileSync(secretFile, "utf8").trim();
    if (existing.length >= 32) return existing;
  } catch {}
  const generated = randomBytes(32).toString("hex");
  fs.mkdirSync(dataDir, { recursive: true });
  fs.writeFileSync(secretFile, generated + "\n", { mode: 0o600 });
  return generated;
}

function readAuthUsers(authFile) {
  try {
    const raw = JSON.parse(fs.readFileSync(authFile, "utf8"));
    if (raw && Array.isArray(raw.users)) return raw.users;
  } catch {}
  return [];
}

function writeAuthUsers(authFile, users) {
  fs.mkdirSync(path.dirname(authFile), { recursive: true });
  const tmp = authFile + ".tmp";
  fs.writeFileSync(tmp, JSON.stringify({ users }, null, 2) + "\n", {
    mode: 0o600,
  });
  fs.renameSync(tmp, authFile);
}

const DEFAULT_ROLE_ACCOUNTS = [
  { username: "admin", role: "super_admin" },
  { username: "leader", role: "leader_production" },
  { username: "produksi", role: "production" },
  { username: "operator", role: "operator" },
  { username: "qc", role: "qc" },
  { username: "checker", role: "checker" },
  { username: "warehouse", role: "warehouse" },
  { username: "purchasing", role: "purchasing" },
];

function resolveLockedRole(sessionRole) {
  const r = String(sessionRole || "").trim().toLowerCase();
  if (!r || r === "admin" || r === "super_admin") return null;
  return r;
}

function ensureAuthUsers(authFile, { adminUser, adminPass } = {}) {
  let users = readAuthUsers(authFile);
  const defaultPassword = String(
    adminPass || process.env.SPK_ADMIN_PASS || "wellen2026",
  );
  const primaryAdmin = String(
    adminUser || process.env.SPK_ADMIN_USER || "admin",
  ).trim();
  const createdDefault = users.length === 0;
  let changed = false;

  const existingNames = new Set(
    users.map((u) => String(u?.username || "").toLowerCase()),
  );
  const seedList = DEFAULT_ROLE_ACCOUNTS.map((acct) =>
    acct.username === "admin" ? { ...acct, username: primaryAdmin } : acct,
  );
  for (const acct of seedList) {
    if (!existingNames.has(acct.username.toLowerCase())) {
      users.push({
        username: acct.username,
        role: acct.role,
        passwordHash: hashPassword(defaultPassword),
        updatedAt: new Date().toISOString(),
      });
      existingNames.add(acct.username.toLowerCase());
      changed = true;
    }
  }

  if (changed) {
    writeAuthUsers(authFile, users);
  }
  return {
    users,
    createdDefault,
    addedDefaultRoles: changed && !createdDefault,
    defaultUser: primaryAdmin,
  };
}

function signSession(payload, secret) {
  const data = Buffer.from(JSON.stringify(payload), "utf8").toString(
    "base64url",
  );
  const sig = createHmac("sha256", secret).update(data).digest("base64url");
  return `${data}.${sig}`;
}

function verifySession(token, secret) {
  if (!token || typeof token !== "string") return null;
  const dot = token.indexOf(".");
  if (dot <= 0) return null;
  const data = token.slice(0, dot);
  const sig = token.slice(dot + 1);
  const expectedSig = createHmac("sha256", secret)
    .update(data)
    .digest("base64url");
  const a = Buffer.from(sig, "utf8");
  const b = Buffer.from(expectedSig, "utf8");
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(data, "base64url").toString("utf8"));
    if (!parsed || typeof parsed.u !== "string" || typeof parsed.exp !== "number") {
      return null;
    }
    if (Date.now() > parsed.exp) return null;
    return { username: parsed.u, role: parsed.r || "user" };
  } catch {
    return null;
  }
}

function parseCookies(header) {
  const out = {};
  if (!header || typeof header !== "string") return out;
  for (const part of header.split(";")) {
    const idx = part.indexOf("=");
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    try {
      out[key] = decodeURIComponent(val);
    } catch {
      out[key] = val;
    }
  }
  return out;
}

function isHttpsRequest(req) {
  const xfProto = String(req.headers["x-forwarded-proto"] || "")
    .split(",")[0]
    .trim()
    .toLowerCase();
  return xfProto === "https";
}

function buildCookieHeader(value, { req, maxAge }) {
  const parts = [
    `${COOKIE_NAME}=${encodeURIComponent(value)}`,
    "HttpOnly",
    "SameSite=Lax",
    "Path=/",
    `Max-Age=${maxAge}`,
  ];
  if (isHttpsRequest(req)) parts.push("Secure");
  return parts.join("; ");
}

const SHELL_CSP = [
  "default-src 'none'",
  "script-src 'self' 'unsafe-inline' https://cdn.sheetjs.com https://cdn.jsdelivr.net https://cdnjs.cloudflare.com https://unpkg.com",
  "style-src 'self' 'unsafe-inline' https://cdn.jsdelivr.net https://unpkg.com https://fonts.googleapis.com",
  "font-src 'self' data: https://fonts.gstatic.com https://cdn.jsdelivr.net",
  "img-src 'self' data: blob: https://ui-avatars.com",
  "connect-src 'self'",
  "form-action 'self'",
  "frame-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "worker-src 'none'",
].join("; ");

const STATIC_MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".json": "application/json; charset=utf-8",
  ".csv": "text/csv; charset=utf-8",
  ".woff2": "font/woff2",
  ".woff": "font/woff",
};

const REMOVED_SHIPPING_NAV_IDS = [
  "nav-import-spk",
  "nav-import-sj",
  "nav-monitor",
  "nav-dispatch",
  "nav-fleet-inventory",
  "nav-reports",
  "nav-courier-audit",
  "nav-fleet",
  "nav-pod-archive",
  "nav-chat",
  "nav-volume-comparison",
  "nav-analytics-efficiency",
  "nav-analytics-waste",
  "nav-analytics-cost",
  "nav-customers",
];

function decorateProductionShell(rawHtml, localToken, session = null) {
  let html = rawHtml.replace(
    /<script\b[^>]*src=["']https:\/\/(?:www\.gstatic\.com\/firebasejs|maps\.googleapis\.com)[^"']*["'][^>]*>\s*<\/script>/gi,
    "",
  );
  html = decorateShell(html);
  for (const navId of REMOVED_SHIPPING_NAV_IDS) {
    html = html.replace(
      new RegExp(`<a[^>]*id="${navId}"[\\s\\S]*?<\\/a>`, "gi"),
      "",
    );
  }
  const lockedRole = resolveLockedRole(session?.role);
  const authUserJson = JSON.stringify({
    username: session?.username || "",
    role: session?.role || "super_admin",
  }).replaceAll("<", "\\u003c");
  const lockedRoleJson = JSON.stringify(lockedRole).replaceAll("<", "\\u003c");

  // Ensure Production Master Data items are visible for Super Admin (and respect role lock for scoped roles)
  for (const masterId of [
    "nav-material-master",
    "nav-machine-master",
    "nav-operator-master",
    "nav-branch-master",
  ]) {
    html = html.replace(
      new RegExp(
        `(<a[^>]*id="${masterId}"[^>]*?)\\s*data-access-hidden="1"\\s*style="display:\\s*none;"`,
        "gi",
      ),
      "$1",
    );
  }
  const masterDataOverrideScript = `<script id="production-master-data-override">
(function () {
  const MASTER_IDS = [
    "nav-material-master",
    "nav-sku-barang-jadi",
    "nav-machine-master",
    "nav-operator-master",
    "nav-branch-master",
  ];
  function showProductionMasterData() {
    const isLocked = Boolean(window.WTRACK_LOCKED_ROLE);
    const group = document.querySelector('.sidebar-accordion-group[data-group="master-data"]');
    if (group && !isLocked) {
      group.removeAttribute("data-access-hidden");
      group.style.removeProperty("display");
    }
    for (const id of MASTER_IDS) {
      const el = document.getElementById(id);
      if (!el) continue;
      if (isLocked && el.classList.contains("wtrack-role-hidden")) continue;
      el.removeAttribute("data-access-hidden");
      el.style.removeProperty("display");
    }
    if (group && isLocked) {
      const anyVisible = Array.from(group.querySelectorAll("a.sub-nav-item")).some(
        function (a) { return !a.classList.contains("wtrack-role-hidden"); }
      );
      if (anyVisible) {
        group.removeAttribute("data-access-hidden");
        group.style.removeProperty("display");
      }
    }
  }
  function fixGroupTitles() {
    const prodTitle = document.querySelector('.sidebar-accordion-group[data-group="production"] .group-title');
    if (prodTitle) prodTitle.textContent = "Production";
    const sjTitle = document.querySelector('.sidebar-accordion-group[data-group="qc-shipping"] .group-title');
    if (sjTitle) sjTitle.textContent = "Surat Jalan (SJ)";
  }
  window.syncMasterDataSidebarVisibility = showProductionMasterData;
  showProductionMasterData();
  fixGroupTitles();
  document.addEventListener("DOMContentLoaded", function () {
    showProductionMasterData();
    fixGroupTitles();
    setTimeout(function () { showProductionMasterData(); fixGroupTitles(); }, 0);
    setTimeout(function () { showProductionMasterData(); fixGroupTitles(); }, 400);
  });
})();
</script>`;
  html = html.replace("</body>", masterDataOverrideScript + "\n</body>");
  html = html.replace(
    /<\/nav>/i,
    `<div style="margin-top:12px;padding:10px 8px 4px;border-top:1px solid #eaecf0;display:grid;gap:2px;"><a href="/pwa" target="_blank" rel="noopener" class="sub-nav-item" id="nav-install-pwa" style="color:#cc6100;"><i class="bi bi-phone sub-icon" style="color:#cc6100;"></i><span>Install App HP (QC &amp; Checker)</span></a><a href="/logout" class="sub-nav-item" id="nav-logout" style="color:#b42318;"><i class="bi bi-box-arrow-right sub-icon" style="color:#b42318;"></i><span>Keluar (Logout)</span></a></div></nav>`,
  );
  const authScript = `<script>window.WTRACK_AUTH_USER = ${authUserJson}; window.WTRACK_LOCKED_ROLE = ${lockedRoleJson};</script>\n`;
  const startupStyle =
    '<style id="local-dashboard-startup">#login-screen{display:none!important}#main-wrapper{display:flex!important}#local-sandbox-banner{display:none!important}</style>\n';
  html = html.replace(
    "<head>",
    `<head>\n${authScript}<script src="/local-sandbox-runtime.js" data-shared="true" data-persistent-sj="true" data-session-token="${localToken}"></script>\n${startupStyle}`,
  );
  return html;
}

function sendCompressedBuffer(req, res, status, contentType, rawBuf, cacheControl = "no-store") {
  const buf = Buffer.isBuffer(rawBuf) ? rawBuf : Buffer.from(rawBuf, "utf8");
  const acceptsGzip = /\bgzip\b/i.test(String(req.headers["accept-encoding"] || ""));
  const compressible =
    buf.length >= 1024 && /html|javascript|css|json|svg|csv/.test(contentType);
  const body = acceptsGzip && compressible ? zlib.gzipSync(buf) : buf;
  const headers = {
    "Content-Type": contentType,
    "Content-Length": body.length,
    "Cache-Control": cacheControl,
  };
  if (acceptsGzip && compressible) {
    headers["Content-Encoding"] = "gzip";
    headers["Vary"] = "Accept-Encoding";
  }
  res.writeHead(status, headers);
  res.end(req.method === "HEAD" ? undefined : body);
}

function sanitizeNextPath(next) {
  const s = String(next || "").trim();
  if (!s || !s.startsWith("/") || s.startsWith("//") || s.includes("\\")) {
    return "/";
  }
  if (s === "/" || s === "/pwa" || s === "/pwa/" || s.startsWith("/spk-local")) return s;
  return "/";
}

function escapeHtml(str) {
  return String(str || "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function renderLoginHtml({ error = "", next = "/", username = "" } = {}) {
  const safeNext = sanitizeNextPath(next);
  return `<!doctype html>
<html lang="id">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Login • Wellen Production</title>
  <link rel="icon" href="data:," />
  <style>
    *, *::before, *::after { box-sizing: border-box; }
    body {
      margin: 0;
      min-height: 100vh;
      display: grid;
      place-items: center;
      padding: 24px 16px;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Inter", sans-serif;
      background: #f4f5f7;
      color: #101828;
    }
    .card {
      width: 100%;
      max-width: 400px;
      background: #ffffff;
      border: 1px solid #e4e7ec;
      border-radius: 14px;
      padding: 28px 24px 24px;
      box-shadow: 0 8px 30px rgba(16, 24, 40, 0.06);
    }
    .brand {
      display: flex;
      align-items: center;
      gap: 12px;
      margin-bottom: 18px;
    }
    .brand img {
      height: 36px;
      width: auto;
      border-radius: 6px;
      object-fit: contain;
    }
    .brand-title {
      font-size: 18px;
      font-weight: 800;
      letter-spacing: -0.02em;
      color: #101828;
      line-height: 1.15;
    }
    .brand-sub {
      font-size: 12.5px;
      color: #667085;
      margin-top: 2px;
    }
    .err {
      background: #fef3f2;
      color: #b42318;
      border: 1px solid #fecdca;
      border-radius: 8px;
      padding: 10px 12px;
      font-size: 13px;
      font-weight: 500;
      margin-bottom: 14px;
    }
    label {
      display: block;
      font-size: 13px;
      font-weight: 600;
      color: #344054;
      margin-bottom: 6px;
    }
    input[type="text"], input[type="password"] {
      width: 100%;
      padding: 10px 12px;
      border: 1px solid #d0d5dd;
      border-radius: 8px;
      font-size: 14px;
      color: #101828;
      outline: none;
      margin-bottom: 14px;
      transition: border-color 0.15s, box-shadow 0.15s;
    }
    input:focus {
      border-color: #cc6100;
      box-shadow: 0 0 0 3px rgba(204, 97, 0, 0.14);
    }
    button {
      width: 100%;
      border: 0;
      border-radius: 8px;
      padding: 11px 16px;
      font-size: 14px;
      font-weight: 700;
      color: #ffffff;
      background: #cc6100;
      cursor: pointer;
      transition: background 0.15s;
    }
    button:hover { background: #b35500; }
    .foot {
      margin-top: 16px;
      font-size: 11.5px;
      color: #98a2b3;
      text-align: center;
    }
  </style>
</head>
<body>
  <main class="card">
    <div class="brand">
      <img src="/spk-local/vendor/wellen-print-logo.jpg" alt="Wellen Print" />
      <div>
        <div class="brand-title">Wellen Production</div>
        <div class="brand-sub">SPK, PPIC, Warehouse &amp; QC</div>
      </div>
    </div>
    ${error ? `<div class="err" role="alert">${escapeHtml(error)}</div>` : ""}
    <form method="post" action="/login">
      <input type="hidden" name="next" value="${escapeHtml(safeNext)}" />
      <label for="username">Username</label>
      <input id="username" name="username" type="text" autocomplete="username" required autofocus value="${escapeHtml(username)}" placeholder="Masukkan username" />
      <label for="password">Password</label>
      <input id="password" name="password" type="password" autocomplete="current-password" required placeholder="Masukkan password" />
      <button type="submit">Masuk</button>
    </form>
    <div class="foot">Modul Produksi Internal &bull; produksi.wellen.id</div>
  </main>
</body>
</html>`;
}

async function readRequestBody(req, maxBytes = 64 * 1024) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > maxBytes) {
      const err = new Error("Payload terlalu besar.");
      err.status = 413;
      throw err;
    }
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString("utf8");
}

function sendJson(res, status, data, extraHeaders = {}) {
  const body = Buffer.from(JSON.stringify(data), "utf8");
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Content-Length": body.length,
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
    ...extraHeaders,
  });
  res.end(body);
}

function formatJakartaDate(date) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

function ensureWatcherConfig({ agentDir, serverUrl, apiKey }) {
  const cfgPath = path.join(agentDir, "config.json");
  if (fs.existsSync(cfgPath)) return { path: cfgPath, created: false };
  const nowDate = new Date();
  const plus2 = new Date(nowDate.getTime() + 2 * 24 * 60 * 60 * 1000);
  const importFromDate = formatJakartaDate(nowDate);
  const importToDate = formatJakartaDate(plus2);
  const config = {
    serverUrl,
    apiKey,
    pollIntervalSeconds: 5,
    stabilitySeconds: 5,
    firstRunMode: "importExisting",
    maxFilesPerCycle: 10,
    retryBaseSeconds: 10,
    requestTimeoutSeconds: 30,
    sources: [
      {
        documentType: "spk",
        watchFolder: "\\\\192.168.1.21\\NASHWELLENDM\\Data_Spk\\SPK DM",
        includeSubfolders: false,
        importFromDate,
        importToDate,
      },
      {
        documentType: "sj",
        watchFolder: "\\\\192.168.1.21\\NASHWELLENDM\\DATA SURAT JALAN",
        includeSubfolders: true,
        importFromDate,
        importToDate,
      },
    ],
  };
  fs.mkdirSync(agentDir, { recursive: true });
  fs.writeFileSync(cfgPath, JSON.stringify(config, null, 2) + "\n", {
    mode: 0o600,
  });
  return {
    path: cfgPath,
    created: true,
    importFromDate,
    importToDate,
  };
}

function createStandaloneServer({
  dataDir,
  database,
  agentKey,
  sessionSecret,
  authFile,
  adminUser,
  adminPass,
  ocrRunner,
  ocrHealthChecker,
  readyStockAll,
  autoGenerateWatcherConfig = false,
  watcherServerUrl = "http://127.0.0.1:3100",
} = {}) {
  const useMemory = database === ":memory:";
  const resolvedDataDir = useMemory
    ? dataDir || ""
    : path.resolve(dataDir || resolveDefaultDataDir());
  if (resolvedDataDir) {
    fs.mkdirSync(resolvedDataDir, { recursive: true });
  }
  const dbPath = useMemory
    ? ":memory:"
    : database || path.join(resolvedDataDir, "workspace.sqlite");
  const resolvedAuthFile = authFile
    ? path.resolve(authFile)
    : resolvedDataDir
      ? path.join(resolvedDataDir, "auth-users.json")
      : "";

  const secret = loadOrCreateSessionSecret(resolvedDataDir, sessionSecret);

  let memoryUsers = null;
  let authInitInfo = { createdDefault: false };
  if (resolvedAuthFile) {
    authInitInfo = ensureAuthUsers(resolvedAuthFile, { adminUser, adminPass });
  } else {
    const defaultPw = String(adminPass || process.env.SPK_ADMIN_PASS || "wellen2026");
    const primaryAdmin = String(adminUser || process.env.SPK_ADMIN_USER || "admin").trim();
    memoryUsers = DEFAULT_ROLE_ACCOUNTS.map((acct) => ({
      username: acct.username === "admin" ? primaryAdmin : acct.username,
      role: acct.role,
      passwordHash: hashPassword(defaultPw),
    }));
  }

  const getUsers = () =>
    resolvedAuthFile ? readAuthUsers(resolvedAuthFile) : memoryUsers;

  const resolvedReadyStockAll =
    readyStockAll !== undefined
      ? Boolean(readyStockAll)
      : process.env.SPK_READY_STOCK_ALL !== "0";
  const syncStatusStore = createSyncStatusStore({
    statusFile: useMemory || !resolvedDataDir
      ? ""
      : path.join(resolvedDataDir, "sync-status.json"),
  });
  const photosDir = useMemory || !resolvedDataDir
    ? ""
    : path.join(resolvedDataDir, "photos");
  const spkHandler = createSpkRoutes({
    database: dbPath,
    agentKey,
    ocrRunner,
    ocrHealthChecker,
    readyStockAll: resolvedReadyStockAll,
    photosDir,
    syncStatusStore,
  });

  const sjDbPath = useMemory
    ? ":memory:"
    : path.join(resolvedDataDir, "sj-workspace.sqlite");
  const sjHandler = createSJRoutes({
    database: sjDbPath,
    agentKey: spkHandler.agentKey,
    syncStatusStore,
  });
  const localSandboxToken = randomBytes(24).toString("hex");

  const disableWatcherAutogen =
    process.env.SPK_DISABLE_WATCHER_AUTOGEN === "1" ||
    process.env.NODE_ENV === "production";
  let watcherConfigInfo = { created: false };
  if (autoGenerateWatcherConfig && !useMemory && !disableWatcherAutogen) {
    watcherConfigInfo = ensureWatcherConfig({
      agentDir: path.join(SPK_LOCAL_ROOT, "agent"),
      serverUrl: watcherServerUrl,
      apiKey: spkHandler.agentKey,
    });
  }

  const server = http.createServer(async (req, res) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Referrer-Policy", "same-origin");
    let parsedUrl;
    let route;
    try {
      parsedUrl = new URL(req.url, "http://localhost");
      route = decodeURIComponent(parsedUrl.pathname);
    } catch {
      res.writeHead(400);
      res.end("Bad request");
      return;
    }

    // 1. Unauthenticated health check
    if (route === "/healthz" && ["GET", "HEAD"].includes(req.method)) {
      sendJson(res, 200, { ok: true, service: "wellen-produksi" });
      return;
    }

    // 2. Login / Logout endpoints
    if (route === "/login" && ["GET", "HEAD"].includes(req.method)) {
      const next = sanitizeNextPath(parsedUrl.searchParams.get("next"));
      const html = renderLoginHtml({ next });
      res.writeHead(200, {
        "Content-Type": "text/html; charset=utf-8",
        "Cache-Control": "no-store",
        "Content-Security-Policy":
          "default-src 'self'; style-src 'unsafe-inline'; img-src 'self' data:; form-action 'self'; frame-ancestors 'none'",
      });
      res.end(req.method === "HEAD" ? undefined : html);
      return;
    }

    if (route === "/login" && req.method === "POST") {
      try {
        const raw = await readRequestBody(req);
        const contentType = String(req.headers["content-type"] || "").toLowerCase();
        const wantsJson = contentType.includes("application/json");
        let username = "";
        let password = "";
        let next = "/spk-local/";
        if (wantsJson) {
          const data = JSON.parse(raw || "{}");
          username = String(data.username || "").trim();
          password = String(data.password || "");
          next = sanitizeNextPath(data.next);
        } else {
          const params = new URLSearchParams(raw);
          username = String(params.get("username") || "").trim();
          password = String(params.get("password") || "");
          next = sanitizeNextPath(params.get("next"));
        }

        const user = getUsers().find(
          (u) => u && String(u.username || "").toLowerCase() === username.toLowerCase(),
        );
        if (!user || !verifyPassword(password, user.passwordHash)) {
          if (wantsJson) {
            sendJson(res, 401, { ok: false, error: "Username atau password salah." });
          } else {
            const html = renderLoginHtml({
              error: "Username atau password salah.",
              next,
              username,
            });
            res.writeHead(401, {
              "Content-Type": "text/html; charset=utf-8",
              "Cache-Control": "no-store",
            });
            res.end(html);
          }
          return;
        }

        const sessionToken = signSession(
          {
            u: user.username,
            r: user.role || "admin",
            exp: Date.now() + SESSION_MAX_AGE_SEC * 1000,
          },
          secret,
        );
        const cookie = buildCookieHeader(sessionToken, {
          req,
          maxAge: SESSION_MAX_AGE_SEC,
        });
        if (wantsJson) {
          sendJson(
            res,
            200,
            { ok: true, user: { username: user.username, role: user.role || "admin" } },
            { "Set-Cookie": cookie },
          );
        } else {
          res.writeHead(302, {
            Location: next,
            "Set-Cookie": cookie,
            "Cache-Control": "no-store",
          });
          res.end();
        }
      } catch (e) {
        sendJson(res, e.status || 400, { ok: false, error: e.message });
      }
      return;
    }

    if (route === "/logout" && ["GET", "POST"].includes(req.method)) {
      const clearCookie = buildCookieHeader("", { req, maxAge: 0 });
      res.writeHead(302, {
        Location: "/login",
        "Set-Cookie": clearCookie,
        "Cache-Control": "no-store",
      });
      res.end();
      return;
    }

    // 3. Watcher auto-import bypasses browser login (uses X-SPK-Agent-Key)
    if (
      (route === "/spk-local/api/auto-import" && req.method === "POST") ||
      (route === "/spk-local/api/auto-import/health" && req.method === "GET")
    ) {
      await spkHandler(req, res, route);
      return;
    }
    if (
      (route === "/sj-local/api/auto-import" && req.method === "POST") ||
      (route === "/sj-local/api/auto-import/health" && req.method === "GET")
    ) {
      await sjHandler(req, res, route);
      return;
    }

    // 4. Static assets needed by the login page & PWA manifest
    if (UNAUTH_SPK_STATIC.has(route) && ["GET", "HEAD"].includes(req.method)) {
      await spkHandler(req, res, route);
      return;
    }

    // 5. Authenticate session cookie
    const cookies = parseCookies(req.headers.cookie);
    const session = verifySession(cookies[COOKIE_NAME], secret);

    if (route === "/api/auth/me" && req.method === "GET") {
      if (!session) {
        sendJson(res, 401, { ok: false, error: "Silakan login terlebih dahulu." });
        return;
      }
      sendJson(res, 200, {
        ok: true,
        username: session.username,
        role: session.role,
      });
      return;
    }

    // 6. Strictly reject courier/kurir routes; allow production shell + PWA shortcut + SJ pool + static assets
    const isRoot = route === "/" || route === "/index.html";
    const isPwaShortcut = route === "/pwa" || route === "/pwa/";
    const isSpk = route === "/spk-local" || route.startsWith("/spk-local/");
    const isRuntime = route === "/local-sandbox-runtime.js";
    const isLocalState = route === "/local-sandbox/state";
    const isSjState = route === "/sj-local/api/state";
    const isStatic = /^\/(js|css|assets)\/[\w./ -]+$/.test(route);
    if (
      !isRoot &&
      !isPwaShortcut &&
      !isSpk &&
      !isRuntime &&
      !isLocalState &&
      !isSjState &&
      !isStatic
    ) {
      res.writeHead(404, {
        "Content-Type": "text/plain; charset=utf-8",
        "Cache-Control": "no-store",
      });
      res.end("Not found");
      return;
    }

    if (!session) {
      if (
        route.startsWith("/spk-local/api/") ||
        route.startsWith("/sj-local/api/") ||
        isLocalState
      ) {
        sendJson(res, 401, {
          ok: false,
          error: "Silakan login terlebih dahulu.",
        });
        return;
      }
      const nextRaw = isPwaShortcut ? "/spk-local/pwa.html" : route + parsedUrl.search;
      const targetNext = encodeURIComponent(sanitizeNextPath(nextRaw));
      res.writeHead(302, {
        Location: `/login?next=${targetNext}`,
        "Cache-Control": "no-store",
      });
      res.end();
      return;
    }

    if (isPwaShortcut) {
      res.writeHead(302, {
        Location: "/spk-local/pwa.html",
        "Cache-Control": "no-store",
      });
      res.end();
      return;
    }

    if (isLocalState) {
      if (req.headers["x-wtrack-local-token"] !== localSandboxToken) {
        sendJson(res, 403, { error: "Sesi lokal tidak valid. Muat ulang halaman." });
        return;
      }
      const saved = sjHandler.store.read();
      const state = { version: saved.version, trips: saved.trips };
      if (req.method === "GET") {
        const version = parsedUrl.searchParams.get("version");
        if (version !== null && Number(version) === state.version) {
          res.writeHead(204);
          res.end();
          return;
        }
        sendJson(res, 200, state);
        return;
      }
      if (req.method !== "POST") {
        sendJson(res, 405, { error: "Method tidak tersedia." });
        return;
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
          sendJson(res, 403, { error: "Origin ditolak." });
          return;
        }
      }
      try {
        const raw = await readRequestBody(req, 16 * 1024 * 1024);
        const incoming = JSON.parse(raw || "{}");
        if (incoming.version !== state.version) {
          sendJson(res, 409, {
            ...state,
            error: "Data berubah dari PC lain. Periksa data terbaru lalu ulangi tindakan.",
          });
          return;
        }
        const replaced = sjHandler.store.replace(incoming);
        sendJson(res, 200, replaced);
      } catch (e) {
        const latest = sjHandler.store.read();
        sendJson(res, e.status || 400, {
          version: latest.version,
          trips: latest.trips,
          error: e.message,
        });
      }
      return;
    }

    if (isSjState) {
      if (!["GET", "HEAD"].includes(req.method)) {
        sendJson(res, 405, { ok: false, error: "Method not allowed" });
        return;
      }
      sendJson(res, 200, sjHandler.store.read());
      return;
    }

    if (isRoot) {
      if (!["GET", "HEAD"].includes(req.method)) {
        res.writeHead(405);
        res.end("Method not allowed");
        return;
      }
      const indexFile = path.join(REPO_ROOT, "index.html");
      if (!fs.existsSync(indexFile)) {
        res.writeHead(302, { Location: "/spk-local/", "Cache-Control": "no-store" });
        res.end();
        return;
      }
      const html = decorateProductionShell(
        fs.readFileSync(indexFile, "utf8"),
        localSandboxToken,
        session,
      );
      res.setHeader("Content-Security-Policy", SHELL_CSP);
      sendCompressedBuffer(req, res, 200, "text/html; charset=utf-8", html, "no-store");
      return;
    }

    if (isRuntime) {
      if (!["GET", "HEAD"].includes(req.method)) {
        res.writeHead(405);
        res.end("Method not allowed");
        return;
      }
      const rtFile = path.join(REPO_ROOT, "scripts", "local-sandbox-runtime.js");
      if (!fs.existsSync(rtFile)) {
        res.writeHead(404);
        res.end("Not found");
        return;
      }
      sendCompressedBuffer(
        req,
        res,
        200,
        "text/javascript; charset=utf-8",
        fs.readFileSync(rtFile),
        "no-store",
      );
      return;
    }

    if (isStatic) {
      if (!["GET", "HEAD"].includes(req.method)) {
        res.writeHead(405);
        res.end("Method not allowed");
        return;
      }
      if (route.split("/").includes("..")) {
        res.writeHead(403);
        res.end();
        return;
      }
      let targetFile = path.resolve(REPO_ROOT, "." + route);
      if (!targetFile.startsWith(REPO_ROOT + path.sep) || !fs.existsSync(targetFile)) {
        const asset = PUBLIC_ASSET_MAP[route];
        const fallback = asset ? resolveStaticAsset(asset.rel) : null;
        if (!fallback) {
          res.writeHead(404);
          res.end("Asset not found");
          return;
        }
        targetFile = fallback;
      }
      const ext = path.extname(targetFile).toLowerCase();
      const mime = STATIC_MIME[ext] || "application/octet-stream";
      const cache = [".js", ".css"].includes(ext)
        ? "no-store"
        : "public, max-age=86400";
      sendCompressedBuffer(req, res, 200, mime, fs.readFileSync(targetFile), cache);
      return;
    }

    // 7. Delegate authenticated /spk-local/* requests to SPK handler
    const handled = await spkHandler(req, res, route);
    if (!handled) {
      res.writeHead(404);
      res.end("Not found");
    }
  });

  server.keepAliveTimeout = 65000;
  server.headersTimeout = 66000;
  server.on("close", () => {
    spkHandler.close();
    sjHandler.close();
  });
  server.agentKey = spkHandler.agentKey;
  server.dataDir = resolvedDataDir;
  server.authFile = resolvedAuthFile;
  server.createdDefaultAdmin = authInitInfo.createdDefault;
  server.defaultAdminUser = authInitInfo.defaultUser;
  server.watcherConfigInfo = watcherConfigInfo;
  return server;
}

function runCli(argv) {
  const dataDir = resolveDefaultDataDir();
  const authFile = path.join(dataDir, "auth-users.json");

  if (argv[0] === "--list-users") {
    ensureAuthUsers(authFile);
    const users = readAuthUsers(authFile);
    for (const u of users) {
      console.log(`${u.username}\t${u.role || "admin"}\t${u.updatedAt || ""}`);
    }
    return true;
  }

  if (argv[0] === "--set-all-passwords") {
    const password = String(argv[1] || "");
    if (password.length < 6) {
      console.error(
        "Pemakaian: node spk-local/server/standalone.cjs --set-all-passwords <password-min-6-karakter>",
      );
      process.exitCode = 1;
      return true;
    }
    ensureAuthUsers(authFile);
    const users = readAuthUsers(authFile);
    const nowIso = new Date().toISOString();
    for (const u of users) {
      u.passwordHash = hashPassword(password);
      u.updatedAt = nowIso;
    }
    writeAuthUsers(authFile, users);
    console.log(
      `Password untuk ${users.length} user berhasil diubah bersamaan di ${authFile}`,
    );
    return true;
  }

  if (argv[0] === "--set-password") {
    const username = String(argv[1] || "").trim();
    const password = String(argv[2] || "");
    const role = String(argv[3] || "admin").trim() || "admin";
    if (!username || password.length < 6) {
      console.error(
        "Pemakaian: node spk-local/server/standalone.cjs --set-password <username> <password-min-6-karakter> [role]",
      );
      process.exitCode = 1;
      return true;
    }
    fs.mkdirSync(dataDir, { recursive: true });
    const users = readAuthUsers(authFile);
    const existingIdx = users.findIndex(
      (u) => u && String(u.username || "").toLowerCase() === username.toLowerCase(),
    );
    const record = {
      username,
      role,
      passwordHash: hashPassword(password),
      updatedAt: new Date().toISOString(),
    };
    if (existingIdx >= 0) users[existingIdx] = record;
    else users.push(record);
    writeAuthUsers(authFile, users);
    console.log(`Password untuk user "${username}" (${role}) berhasil disimpan di ${authFile}`);
    return true;
  }

  if (argv[0] === "--migrate-photos") {
    const { DatabaseSync } = require("node:sqlite");
    const dbPath = path.join(dataDir, "workspace.sqlite");
    if (!fs.existsSync(dbPath)) {
      console.log(`Database tidak ditemukan di ${dbPath}`);
      return true;
    }
    const photoStore = createPhotoStore({
      photosDir: path.join(dataDir, "photos"),
    });
    const db = new DatabaseSync(dbPath);
    let migrated = 0;
    let skipped = 0;
    try {
      const row = db.prepare("SELECT data FROM workspace WHERE id=1").get();
      if (!row || !row.data) {
        console.log("Workspace kosong; tidak ada foto untuk dimigrasikan.");
        return true;
      }
      const state = JSON.parse(row.data);
      const jobs = Array.isArray(state.jobs) ? state.jobs : [];
      for (const job of jobs) {
        const current = job?.qc?.photoDataUrl;
        if (typeof current === "string" && current.startsWith("data:image/")) {
          try {
            job.qc.photoDataUrl = photoStore.externalizeDataUrl(current, {
              jobId: job.id,
            });
            migrated++;
          } catch (e) {
            console.warn(`Lewati foto job ${job.id}: ${e.message}`);
            skipped++;
          }
        }
      }
      if (migrated > 0) {
        state.version = (Number(state.version) || 0) + 1;
        db.prepare("UPDATE workspace SET data=? WHERE id=1").run(
          JSON.stringify(state),
        );
        db.exec("VACUUM");
      }
      console.log(
        `Migrasi foto selesai: ${migrated} dipindahkan ke ${photoStore.photosDir}, ${skipped} dilewati.`,
      );
    } finally {
      db.close();
    }
    return true;
  }

  return false;
}

if (require.main === module) {
  loadEnvFile();
  if (!runCli(process.argv.slice(2))) {
    const host = process.env.HOST || "127.0.0.1";
    const port = Number(process.env.PORT || 3100);
    const server = createStandaloneServer({
      autoGenerateWatcherConfig: true,
      watcherServerUrl: `http://${host === "0.0.0.0" ? "127.0.0.1" : host}:${port}`,
    });
    server.listen(port, host, () => {
      console.log("========================================");
      console.log("  Wellen Production Server (Standalone) ");
      console.log("========================================");
      console.log(`URL Lokal  : http://${host}:${port}/spk-local/`);
      console.log(`Data Dir   : ${server.dataDir}`);
      console.log(`Agent Key  : ${path.join(server.dataDir, "agent-key.txt")}`);
      if (server.watcherConfigInfo?.created) {
        console.log(
          `Watcher    : config.json dibuat (${server.watcherConfigInfo.importFromDate} s/d ${server.watcherConfigInfo.importToDate})`,
        );
      }
      if (server.createdDefaultAdmin) {
        console.log(
          `Akun Awal  : ${server.defaultAdminUser} / wellen2026 (SEGERA GANTI via GANTI-PASSWORD.bat)`,
        );
      }
      console.log("Auto-Import: SPK + SJ AKTIF (UI Kurir NONAKTIF)");
      console.log("Tekan Ctrl+C untuk menghentikan server.");
    });
  }
}

module.exports = {
  createStandaloneServer,
  hashPassword,
  verifyPassword,
  sanitizeNextPath,
  loadEnvFile,
};
