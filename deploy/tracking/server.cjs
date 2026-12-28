'use strict';

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const MAX_BODY_BYTES = 5 * 1024 * 1024;

const REWRITES = new Map([
  ['/', '/index.html'],
  ['/dashboard', '/index.html'],
  ['/kawan-lama', '/index.html'],
  ['/kurir', '/kurir.html'],
  ['/kurir-eri', '/kurir.html'],
  ['/kurir-baihaqi', '/kurir.html'],
]);

const ALLOWED_TOP_FILES = new Set([
  'index.html',
  'kurir.html',
  'kurir-eri.html',
  'kurir-baihaqi.html',
  'kurir-sw.js',
  'download.html',
  'privacy-policy.html',
  'manifest.json',
  'manifest-dashboard.json',
  'manifest-eri.json',
  'manifest-baihaqi.json',
]);

const ALLOWED_TOP_DIRS = new Set(['js', 'css', 'assets', 'public']);

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.apk': 'application/vnd.android.package-archive',
};

function enhanceResponse(res) {
  res.status = function status(code) {
    res.statusCode = code;
    return res;
  };
  res.json = function json(payload) {
    if (!res.headersSent) {
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
    }
    res.end(JSON.stringify(payload));
    return res;
  };
  return res;
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on('data', (chunk) => {
      total += chunk.length;
      if (total > MAX_BODY_BYTES) {
        const err = new Error('Payload too large');
        err.statusCode = 413;
        reject(err);
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      const raw = Buffer.concat(chunks).toString('utf8').trim();
      if (!raw) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch {
        const err = new Error('Invalid JSON body');
        err.statusCode = 400;
        reject(err);
      }
    });
    req.on('error', reject);
  });
}

function resolveStaticPath(rootDir, pathname) {
  let decoded;
  try {
    decoded = decodeURIComponent(pathname);
  } catch {
    return null;
  }

  if (decoded.includes('\0') || decoded.includes('\\')) return null;

  const rewritten = REWRITES.get(decoded) || decoded;
  if (!rewritten.startsWith('/')) return null;

  const rel = rewritten.replace(/^\/+/, '');
  if (!rel) return null;

  const segments = rel.split('/');
  if (segments.some((seg) => !seg || seg === '.' || seg === '..')) return null;

  const top = segments[0];
  let candidateRel = rel;

  if (segments.length === 1) {
    if (ALLOWED_TOP_FILES.has(top)) {
      candidateRel = top;
    } else if (!path.posix.extname(top) && ALLOWED_TOP_FILES.has(`${top}.html`)) {
      candidateRel = `${top}.html`;
    } else {
      return null;
    }
  } else if (!ALLOWED_TOP_DIRS.has(top)) {
    return null;
  }

  const resolvedRoot = path.resolve(rootDir);
  const fullPath = path.resolve(resolvedRoot, candidateRel);
  if (!fullPath.startsWith(resolvedRoot + path.sep)) return null;

  return { fullPath, pathname: `/${candidateRel}` };
}

function setStaticHeaders(res, pathname, ext) {
  if (pathname === '/assets/app-version.json') {
    res.setHeader('Cache-Control', 'no-store, max-age=0');
  } else if (pathname === '/kurir-sw.js') {
    res.setHeader('Cache-Control', 'public, max-age=0, must-revalidate');
    res.setHeader('Service-Worker-Allowed', '/');
  } else if (ext === '.html' || pathname.startsWith('/js/') || pathname.startsWith('/css/')) {
    res.setHeader('Cache-Control', 'public, max-age=0, must-revalidate');
  } else {
    res.setHeader('Cache-Control', 'public, max-age=86400');
  }
}

function createTrackingServer({ rootDir = path.resolve(__dirname, '../..') } = {}) {
  const cjsRoutes = {
    '/api/delete-courier': () => require(path.join(rootDir, 'api/delete-courier.js')),
    '/api/fleet-service': () => require(path.join(rootDir, 'api/fleet-service.js')),
    '/api/proof-photo': () => require(path.join(rootDir, 'api/proof-photo.js')),
    '/api/receipt-photo': () => require(path.join(rootDir, 'api/receipt-photo.js')),
  };

  let dailyReportHandlerPromise = null;
  async function getDailyReportHandler() {
    if (!dailyReportHandlerPromise) {
      const fileUrl = pathToFileURL(path.join(rootDir, 'api/send-daily-report.js')).href;
      dailyReportHandlerPromise = import(fileUrl).then((mod) => mod.default);
    }
    return dailyReportHandlerPromise;
  }

  return http.createServer(async (req, res) => {
    enhanceResponse(res);

    let urlObj;
    try {
      urlObj = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
    } catch {
      return res.status(400).json({ error: 'Invalid URL' });
    }

    const { pathname } = urlObj;

    if (pathname === '/healthz') {
      return res.status(200).json({
        ok: true,
        service: 'wtrack-tracking',
        uptime: Math.round(process.uptime()),
      });
    }

    // API routes (Vercel Serverless adapter)
    if (pathname in cjsRoutes || pathname === '/api/send-daily-report') {
      req.query = Object.fromEntries(urlObj.searchParams.entries());
      if (['POST', 'PUT', 'PATCH'].includes(req.method)) {
        try {
          req.body = await readJsonBody(req);
        } catch (err) {
          return res.status(err.statusCode || 400).json({ error: err.message });
        }
      } else {
        req.body = {};
      }

      try {
        const handler =
          pathname === '/api/send-daily-report'
            ? await getDailyReportHandler()
            : cjsRoutes[pathname]();
        return await handler(req, res);
      } catch (err) {
        console.error('API route error:', pathname, err && err.message);
        if (!res.headersSent) {
          return res.status(500).json({ error: 'Internal server error' });
        }
        return res.end();
      }
    }

    // Static assets (GET/HEAD only)
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      return res.status(405).json({ error: 'Method not allowed' });
    }

    const resolved = resolveStaticPath(rootDir, pathname);
    if (!resolved) {
      return res.status(404).end('Not Found');
    }

    let stat;
    try {
      stat = await fs.promises.stat(resolved.fullPath);
    } catch {
      return res.status(404).end('Not Found');
    }

    if (!stat.isFile()) {
      return res.status(404).end('Not Found');
    }

    const ext = path.extname(resolved.fullPath).toLowerCase();
    res.statusCode = 200;
    res.setHeader('Content-Type', MIME_TYPES[ext] || 'application/octet-stream');
    res.setHeader('Content-Length', stat.size);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    setStaticHeaders(res, resolved.pathname, ext);

    if (req.method === 'HEAD') {
      return res.end();
    }

    const stream = fs.createReadStream(resolved.fullPath);
    stream.on('error', () => {
      if (!res.headersSent) res.status(500).end('Internal Server Error');
      else res.destroy();
    });
    stream.pipe(res);
  });
}

if (require.main === module) {
  const host = process.env.HOST || '127.0.0.1';
  const port = Number(process.env.PORT || 3200);
  const server = createTrackingServer();
  server.listen(port, host, () => {
    console.log(`[wtrack-tracking] Listening on http://${host}:${port}`);
  });
}

module.exports = { createTrackingServer };
