'use strict';
// Isolated test-server SJ ingestion; never connects to Firebase production.
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const crypto = require('node:crypto');
const { DatabaseSync } = require('node:sqlite');
const XLSX = require('../spk-local/vendor/xlsx.min.js');
const engineSource = fs.readFileSync(path.join(__dirname, '../js/sj_import_engine.js'), 'utf8');
const normalizeSJ = value => String(value || '').trim().toUpperCase();
const fail = (message, status = 422) => Object.assign(new Error(message), { status });

async function parseSJ(buffer, filename) {
  if (!/\.(xlsx|xls|csv)$/i.test(filename)) throw fail('Gunakan file SJ .xls, .xlsx, atau .csv.');
  const workbook = XLSX.read(buffer, { type: 'buffer' });
  const originalText = workbook.SheetNames.map(name => XLSX.utils.sheet_to_csv(workbook.Sheets[name])).join('\n').toUpperCase();
  const sandboxWindow = {};
  const context = vm.createContext({
    window: sandboxWindow, console, crypto,
    document: { getElementById: () => null, querySelector: () => null, querySelectorAll: () => [] },
    localStorage: { getItem: () => null }, XLSX,
    FileReader: class { readAsArrayBuffer() { this.onload({ target: { result: buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength) } }); } }
  });
  vm.runInContext(engineSource, context, { timeout: 5000 });
  const rows = await sandboxWindow.SJImportEngine.parseExcelFile({ name: filename });
  if (!rows.length) throw fail('Tidak ada Surat Jalan valid dalam file.');
  for (const row of rows) {
    if (!row.sjNumber || !originalText.includes(normalizeSJ(row.sjNumber))) throw fail('Nomor SJ harus tercantum di dokumen; nomor otomatis tidak diterima.');
    if (!row.clientName || row.clientName === 'Customer / Klien') throw fail('Nama customer SJ belum terbaca.');
    if (!row.address || !row.items?.length || !Number.isFinite(row.itemQuantityTotal) || row.itemQuantityTotal <= 0) throw fail('Tujuan atau item SJ belum lengkap.');
    if (row.quantityWarning) throw fail(row.quantityWarning);
  }
  return JSON.parse(JSON.stringify(rows));
}
function makeTrip(row, filename) {
  const id = 'TRIP_AUTO_' + crypto.randomUUID();
  const at = new Date().toISOString();
  const date = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' }).format(new Date(at));
  const adminSJ = row.adminSJ || row.dibuatOleh || '';
  const metadata = {
    noSJ: row.sjNumber, sjNumber: row.sjNumber, customer: row.clientName, clientName: row.clientName,
    address: row.address, storeDestination: row.storeDestination || '', invoice: row.invoice || '',
    wppKey: row.wppKey || '', spkNumber: row.spkNumber || '', fileName: row.fileName || '', poNumber: row.poNumber || '',
    adminSJ, dibuatOleh: row.dibuatOleh || '', region: row.region, items: row.items,
    sourceDocumentDate: row.sourceDocumentDate || '', sourceDocumentDateTime: row.sourceDocumentDateTime || '',
    inputSJDate: row.inputSJDate || '', shortCode: row.shortCode, uniqueCode: row.shortCode
  };
  return {
    ...metadata, id, tripId: id, clientId: row.clientName, originBranch: row.originBranch, branchId: row.originBranch,
    printLocation: row.originBranch, branchWorkflowStatus: 'ready', status: 'pool', courierId: '', vehicleType: 'motor',
    sourceFile: filename, sourceType: 'watcher-sj', importedAt: at, jobReceivedAt: at, date, dateFolder: date,
    readyStatus: 'ready', batchId: 'WATCHER_' + at, qrPayload: `WTRACK|SJ|${id}|${row.sjNumber}|${row.shortCode}`,
    sourceQuantityTotal: row.sourceQuantityTotal, itemQuantityTotal: row.itemQuantityTotal, quantityWarning: '',
    destinations: [{ ...metadata, stopIndex: 1, deliveryId: 'DELIVERY_' + id + '_1',
      locationName: row.storeDestination || row.clientName, itemsSummary: row.itemsSummary, qty: row.qty,
      latitude: null, longitude: null, status: 'pending', proofPhotoUrl: '' }]
  };
}
function createSJStore(filename) {
  if (filename !== ':memory:') fs.mkdirSync(path.dirname(filename), { recursive: true });
  const db = new DatabaseSync(filename);
  db.exec('PRAGMA journal_mode=WAL; CREATE TABLE IF NOT EXISTS workspace(id INTEGER PRIMARY KEY CHECK(id=1), data TEXT NOT NULL)');
  db.prepare('INSERT OR IGNORE INTO workspace VALUES(1,?)').run(JSON.stringify({ version: 0, trips: [], importHashes: {}, audit: [] }));
  const read = () => JSON.parse(db.prepare('SELECT data FROM workspace WHERE id=1').get().data);
  const transact = callback => {
    db.exec('BEGIN IMMEDIATE');
    try { const s = read(); const result = callback(s); db.prepare('UPDATE workspace SET data=? WHERE id=1').run(JSON.stringify(s)); db.exec('COMMIT'); return result; }
    catch (e) { db.exec('ROLLBACK'); throw e; }
  };
  return {
    read,
    replace(incoming) {
      return transact(s => {
        if (incoming.version !== s.version) throw fail('Data berubah. Muat ulang sebelum menyimpan.', 409);
        if (!Array.isArray(incoming.trips) || incoming.trips.length > 100000 || incoming.trips.some(t => !t || typeof t.id !== 'string' || !t.id) || new Set(incoming.trips.map(t => t.id)).size !== incoming.trips.length) throw fail('Daftar SJ tidak valid.', 400);
        const retained = new Set(incoming.trips.map(t => t.id));
        // Deleting trips through the test dashboard also removes stale hash registrations.
        for (const [key, value] of Object.entries(s.importHashes)) if (!retained.has(value.tripId)) delete s.importHashes[key];
        s.trips = incoming.trips; s.version++;
        return { version: s.version, trips: s.trips };
      });
    },
    ingest(rows, filename) {
      return transact(s => {
        const result = { ok: true, imported: [], updated: [], skipped: [], warnings: [], errors: [] };
        for (const row of rows) {
          const key = normalizeSJ(row.sjNumber);
          const hash = crypto.createHash('sha256').update(JSON.stringify({ ...row, shortCode: '' })).digest('hex');
          const existing = s.trips.find(t => normalizeSJ(t.noSJ || t.sjNumber) === key);
          if (existing) {
            if (s.importHashes[key]?.hash === hash) { result.skipped.push(row.sjNumber); continue; }
            const assigned = existing.courierId || existing.pickupStatus === 'collected' || existing.status !== 'pool' || existing.destinations?.some(d => d.status && d.status !== 'pending');
            if (assigned) throw fail('SJ ' + row.sjNumber + ' sudah diproses/ditugaskan. Revisi otomatis ditahan untuk pemeriksaan admin.', 409);
            const next = makeTrip(row, filename);
            Object.assign(existing, next, { id: existing.id, tripId: existing.id, importedAt: existing.importedAt,
              shortCode: existing.shortCode, uniqueCode: existing.uniqueCode, qrPayload: existing.qrPayload,
              updatedAt: new Date().toISOString(), destinations: next.destinations.map((d, i) => ({ ...d,
                deliveryId: existing.destinations?.[i]?.deliveryId || `DELIVERY_${existing.id}_${i+1}`,
                shortCode: existing.shortCode, uniqueCode: existing.uniqueCode })) });
            s.importHashes[key] = { hash, tripId: existing.id }; result.updated.push(row.sjNumber);
          } else {
            const trip = makeTrip(row, filename); s.trips.unshift(trip);
            s.importHashes[key] = { hash, tripId: trip.id }; result.imported.push(row.sjNumber);
          }
          if (row.region === 'Belum teridentifikasi') result.warnings.push(row.sjNumber + ': wilayah perlu diperiksa admin.');
        }
        if (result.imported.length || result.updated.length) {
          s.version++;
          s.audit.push({ at: new Date().toISOString(), action: 'watcherImport', filename, imported: result.imported, updated: result.updated });
        }
        return { ...result, version: s.version };
      });
    },
    close: () => db.close()
  };
}
function createSJRoutes({ database = path.join(__dirname, '../.local-data/sj-local/workspace.sqlite'), agentKey, syncStatusStore } = {}) {
  const store = createSJStore(database);
  const key = String(agentKey || process.env.SPK_AGENT_KEY || fs.readFileSync(path.join(__dirname, '../.local-data/spk-local/agent-key.txt'), 'utf8')).trim();
  const handler = async (req, res, route) => {
    if (!route.startsWith('/sj-local/api/')) return false;
    const json = (code, data) => { res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(data)); };
    const provided = Buffer.from(String(req.headers['x-spk-agent-key'] || '')), expected = Buffer.from(key);
    if (!expected.length || provided.length !== expected.length || !crypto.timingSafeEqual(provided, expected)) { json(401, { ok: false, error: 'API key agent tidak valid.' }); return true; }
    if (route === '/sj-local/api/auto-import/health' && req.method === 'GET') {
      syncStatusStore?.record('sj', { source: 'health', ok: true });
      const s = store.read();
      json(200, { ok: true, mode: 'sj-local-sqlite', version: s.version, ordersCount: s.trips.length, last_sync_at: syncStatusStore?.read()?.last_sync_at || '' });
      return true;
    }
    if (route !== '/sj-local/api/auto-import' || req.method !== 'POST') { json(404, { ok: false, error: 'Endpoint tidak tersedia.' }); return true; }
    try {
      const chunks = []; let size = 0; req.setTimeout(30000, () => req.destroy());
      for await (const chunk of req) { size += chunk.length; if (size > 10 * 1024 * 1024) throw fail('Ukuran file maksimal 10 MB.', 413); chunks.push(chunk); }
      const filename = path.basename(decodeURIComponent(String(req.headers['x-filename'] || 'sj.xls')));
      const rows = await parseSJ(Buffer.concat(chunks), filename);
      const result = store.ingest(rows, filename);
      syncStatusStore?.record('sj', {
        source: 'auto-import',
        filename,
        importedCount: Array.isArray(result.imported) ? result.imported.length : 0,
        updatedCount: Array.isArray(result.updated) ? result.updated.length : 0,
        ok: true,
      });
      json(200, result);
    } catch (e) { json(e.status || 422, { ok: false, error: e.status ? e.message : 'File SJ tidak dapat dibaca.' }); }
    return true;
  };
  handler.store = store; handler.close = () => store.close();
  return handler;
}
module.exports = { parseSJ, makeTrip, createSJStore, createSJRoutes };
