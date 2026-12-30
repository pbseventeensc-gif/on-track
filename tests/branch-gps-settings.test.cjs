const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const PasarMingguScope = require('../js/pasar_minggu_scope.js');

const ROOT = path.resolve(__dirname, '..');

function slice(src, start, end) {
    const s = src.indexOf(start);
    const e = src.indexOf(end, s);
    assert.ok(s >= 0 && e > s, `Failed slicing ${start}..${end}`);
    return src.slice(s, e);
}

function deepMerge(target, source) {
    const out = { ...target };
    for (const [k, v] of Object.entries(source || {})) {
        if (v && typeof v === 'object' && !Array.isArray(v) && !(v instanceof Date) && !v._isTs) {
            out[k] = deepMerge(out[k] && typeof out[k] === 'object' ? out[k] : {}, v);
        } else {
            out[k] = v;
        }
    }
    return out;
}

test('updateConfig strictly isolates Cikokol, Pasar Minggu, and Pusat without cross-branch overwrite and decouples minDistance=20m', async () => {
    const appJs = fs.readFileSync(path.join(ROOT, 'js/app.js'), 'utf8');
    let storedDoc = {
        intervalMs: 1800000,
        geofenceRadius: 300,
        minDistance: 20,
        branches: {
            pusat: { intervalMs: 1800000, geofenceRadius: 300, trackingMinDistance: 20 }
        }
    };
    const writes = [];
    const inputs = {
        'cfg-interval': { value: '1' },
        'cfg-geofence': { value: '350' },
        'header-branch-filter': { value: 'cikokol' },
    };

    const ctx = vm.createContext({
        window: { PasarMingguScope, _lastTrackingConfigDoc: storedDoc },
        document: { getElementById: (id) => inputs[id] || null },
        firebase: { firestore: { Timestamp: { now: () => ({ _isTs: true, seconds: 1767000000 }) } } },
        console,
        currentUserRole: 'super_admin',
        currentUserBranchId: 'pusat',
        currentUserUid: 'super_uid',
        currentUserEmail: 'super@wellenprint.com',
        isKawanLamaUser: () => false,
        isPurchasingUser: () => false,
        getCurrentUserEmail: () => ctx.currentUserEmail,
        showToast: () => {},
        alert: (m) => { throw new Error(m); },
        confirm: () => true,
        getDb: () => ({
            collection: () => ({
                doc: () => ({
                    set: async (payload, opts) => {
                        assert.equal(opts?.merge, true);
                        writes.push(payload);
                        storedDoc = deepMerge(storedDoc, payload);
                    }
                })
            })
        })
    });
    ctx.window = ctx;
    ctx.window.PasarMingguScope = PasarMingguScope;

    vm.runInContext([
        slice(appJs, 'function isPasarMingguAdmin(', 'function escapeCourierText('),
        slice(appJs, 'function normalizeAppBranchId(', 'function getTripBranch('),
        slice(appJs, 'function getTrackingConfigBranchScope()', 'function initTrackingConfigListener()'),
        slice(appJs, 'async function updateConfig()', 'async function publishUpdateAuto()')
    ].join('\n'), ctx);

    // 1. Save Cikokol (1 min / 350m) -> MUST NOT touch top-level or Pusat or Pasar Minggu
    inputs['header-branch-filter'].value = 'cikokol';
    inputs['cfg-interval'].value = '1';
    inputs['cfg-geofence'].value = '350';
    await ctx.updateConfig();

    assert.deepEqual(Object.keys(writes[0]), ['branches']);
    assert.deepEqual(Object.keys(writes[0].branches), ['cikokol']);
    assert.equal(writes[0].branches.cikokol.intervalMs, 60000);
    assert.equal(writes[0].branches.cikokol.geofenceRadius, 350);
    assert.equal(writes[0].branches.cikokol.trackingMinDistance, 20);
    assert.equal(storedDoc.intervalMs, 1800000, 'Pusat top-level intervalMs must stay untouched');
    assert.equal(storedDoc.branches.pusat.geofenceRadius, 300, 'Pusat geofenceRadius must stay untouched');

    // 2. Save Pasar Minggu (5 min / 500m) -> MUST NOT touch Cikokol or Pusat
    inputs['header-branch-filter'].value = 'pasar_minggu';
    inputs['cfg-interval'].value = '5';
    inputs['cfg-geofence'].value = '500';
    await ctx.updateConfig();

    assert.deepEqual(Object.keys(writes[1]), ['branches']);
    assert.deepEqual(Object.keys(writes[1].branches), ['pasar_minggu']);
    assert.equal(storedDoc.branches.cikokol.intervalMs, 60000, 'Cikokol must stay untouched');
    assert.equal(storedDoc.branches.cikokol.geofenceRadius, 350, 'Cikokol geofence must stay untouched');
    assert.equal(storedDoc.branches.pasar_minggu.intervalMs, 300000);
    assert.equal(storedDoc.branches.pasar_minggu.geofenceRadius, 500);

    // 3. Save Pusat (10 min / 250m) -> decouples minDistance=20, leaves Cikokol & Pasar Minggu untouched
    inputs['header-branch-filter'].value = 'pusat';
    inputs['cfg-interval'].value = '10';
    inputs['cfg-geofence'].value = '250';
    await ctx.updateConfig();

    assert.equal(writes[2].intervalMs, 600000);
    assert.equal(writes[2].geofenceRadius, 250);
    assert.equal(writes[2].minDistance, 20, 'Android legacy minDistance must stay decoupled at 20m');
    assert.equal(writes[2].trackingMinDistance, 20);
    assert.deepEqual(Object.keys(writes[2].branches), ['pusat']);
    assert.equal(storedDoc.branches.cikokol.geofenceRadius, 350);
    assert.equal(storedDoc.branches.pasar_minggu.geofenceRadius, 500);

    // 4. applyTrackingConfigToForm reads decoupled geofenceRadius=250 (NOT minDistance=20)
    inputs['header-branch-filter'].value = 'pusat';
    ctx.applyTrackingConfigToForm(storedDoc);
    assert.equal(inputs['cfg-interval'].value, 10);
    assert.equal(inputs['cfg-geofence'].value, 250);
});

test('kurir.html resolves per-branch geofenceRadius and intervalMs without leaking Pusat config to Cikokol/Pasar Minggu', () => {
    const kurirHtml = fs.readFileSync(path.join(ROOT, 'kurir.html'), 'utf8');
    const fnBlock = slice(kurirHtml, 'function normalizeCourierBranchKey(', 'function initAdminTrackingConfigListener(');
    const setConfigs = [];
    const ctx = vm.createContext({
        window: {
            CourierWeb: {
                setTrackingConfig: (cfg) => setConfigs.push(cfg),
            }
        },
        gpsConfig: { radius: 200 },
        gpsConfigSyncedFromServer: false,
        lastAdminTrackingConfigData: {
            intervalMs: 1800000,
            geofenceRadius: 400,
            minDistance: 20,
            branches: {
                pusat: { intervalMs: 1800000, geofenceRadius: 400, trackingMinDistance: 20 },
                cikokol: { intervalMs: 60000, geofenceRadius: 250, trackingMinDistance: 20 },
            }
        },
        currentCourier: { branchId: 'cikokol' },
        updateGpsUi: () => {},
    });
    vm.runInContext(fnBlock, ctx);

    // Cikokol reads its own branch config (1 min / 250m)
    ctx.applyAdminTrackingConfigForCurrentCourier();
    assert.equal(ctx.gpsConfig.radius, 250);
    assert.equal(ctx.gpsConfig.intervalMs, 60000);
    assert.equal(setConfigs.at(-1).intervalMs, 60000);

    // Pasar Minggu (not configured yet) defaults to 200m & 60s — does NOT inherit Pusat's 400m / 30 min!
    ctx.currentCourier = { branchId: 'pasar_minggu' };
    ctx.applyAdminTrackingConfigForCurrentCourier();
    assert.equal(ctx.gpsConfig.radius, 200);
    assert.equal(ctx.gpsConfig.intervalMs, 60000);
    assert.equal(setConfigs.at(-1).intervalMs, 60000);

    // Pusat reads Pusat config (30 min / 400m, NOT minDistance=20)
    ctx.currentCourier = { branchId: 'pusat' };
    ctx.applyAdminTrackingConfigForCurrentCourier();
    assert.equal(ctx.gpsConfig.radius, 400);
    assert.equal(ctx.gpsConfig.intervalMs, 1800000);
});

test('per-branch online GPS dot window adapts independently per branch and maps auto-center by branch', () => {
    const appJs = fs.readFileSync(path.join(ROOT, 'js/app.js'), 'utf8');
    const mapsJs = fs.readFileSync(path.join(ROOT, 'js/maps.js'), 'utf8');

    const now = 1_767_000_000_000;
    const faturUid = 'VMYFPqygNbQr59w0C6oTjn1m62M2';
    const ahmadUid = '9dhFtf5QTQW8zmb8cZW5YFgZfmH3';

    // Load getCourierBranchId + getCourierGpsOnlineWindowMs + resolveBranchTrackingConfig from app.js
    const appCtx = vm.createContext({
        window: {},
        MASTER_COURIERS: [
            { canonicalId: 'ahmad', displayName: 'Ahmad', branchId: 'pusat', defaultUid: ahmadUid, matchTokens: ['ahmad'] },
            { canonicalId: 'faturahman', displayName: 'Faturahman', branchId: 'cikokol', defaultUid: faturUid, matchTokens: ['faturahman'] },
        ],
        registeredUsers: { [ahmadUid]: 'Ahmad', [faturUid]: 'Faturahman' },
        registeredUsersObjects: {},
        normalizeAppBranchId: (v, fb = 'pusat') => String(v || fb).toLowerCase().trim() || fb,
    });
    appCtx.window = appCtx;
    appCtx._lastTrackingConfigDoc = {
        branches: {
            pusat: { intervalMs: 15 * 60 * 1000 }, // 15 min -> 17 min online window
            cikokol: { intervalMs: 1 * 60 * 1000 }, // 1 min -> 5 min online window
        }
    };
    vm.runInContext([
        slice(appJs, 'function resolveBranchTrackingConfig(', 'function applyTrackingConfigToForm('),
        slice(appJs, 'function getCourierBranchId(', 'function isCourierOnline(')
    ].join('\n'), appCtx);

    assert.equal(appCtx.getCourierGpsOnlineWindowMs(faturUid), 5 * 60 * 1000);
    assert.equal(appCtx.getCourierGpsOnlineWindowMs(ahmadUid), 17 * 60 * 1000);

    // Both couriers updated 10 minutes ago:
    // - Ahmad (Pusat, 15m sync interval -> 17m window): ONLINE (green dot ON)
    // - Faturahman (Cikokol, 1m sync interval -> 5m window): OFFLINE (green dot OFF, pin still lit)
    const addedToDash = new Set();
    const makeLayer = (store) => ({ addLayer: m => store.add(m), removeLayer: m => store.delete(m), hasLayer: m => store.has(m), clearLayers: () => store.clear(), addTo() { return this; } });
    const dashLayer = makeLayer(addedToDash);
    const makeMarker = (pos, opts) => {
        const m = { pos, icon: opts.icon, zIndexOffset: opts.zIndexOffset, addTo(l) { l.addLayer(m); return m; }, setLatLng(p) { m.pos = p; }, setIcon(ic) { m.icon = ic; }, setPopupContent(h) { m.popup = h; }, bindPopup(h) { m.popup = h; return m; }, on() { return m; } };
        return m;
    };
    class FakeDate extends Date {
        constructor(...a) { if (a.length === 0) super(now); else super(...a); }
        static now() { return now; }
    }
    const mapCtx = {
        console,
        Date: FakeDate,
        addEventListener: () => {},
        setTimeout, clearTimeout, setInterval: () => 0,
        document: { hidden: false, querySelector: () => ({ id: 'view-dashboard' }), getElementById: () => null, createElement: () => ({ style: {}, innerHTML: '' }) },
        getComputedStyle: () => ({ position: 'relative' }),
        L: { layerGroup: () => makeLayer(new Set()), divIcon: c => c, marker: makeMarker },
        currentOnlineCouriers: {
            [ahmadUid]: { lat: -6.2, lng: 106.8, lastUpdated: now - 10 * 60 * 1000 },
            [faturUid]: { lat: -6.19, lng: 106.63, lastUpdated: now - 10 * 60 * 1000 },
        },
        registeredUsers: { [ahmadUid]: 'Ahmad', [faturUid]: 'Faturahman' },
        allCurrentTrips: [],
        normalizeCourierIdentity: id => ({ canonicalId: id, displayName: id }),
        getCourierDisplayName: id => id,
        isRecognizedCourier: () => true,
        isCourierInActiveBranch: () => true,
        getCourierGpsOnlineWindowMs: appCtx.getCourierGpsOnlineWindowMs,
        showToast: () => {},
    };
    mapCtx.window = mapCtx;
    mapCtx.window.getCourierPhoto = (id, name) => `/assets/couriers/${name}.jpeg`;
    vm.runInNewContext(mapsJs, mapCtx);
    vm.runInNewContext('tripMarkersLayer = globalThis._dashLayer;', Object.assign(mapCtx, { _dashLayer: dashLayer }));

    mapCtx.updateMapMarkers();
    const byId = Object.fromEntries([...addedToDash].map(m => [m.courierId, m]));
    assert.match(byId[ahmadUid].icon.html, /data-gps-online="true"/, 'Pusat courier within 15m+2m window must show green online dot');
    assert.doesNotMatch(byId[faturUid].icon.html, /data-gps-online="true"/, 'Cikokol courier past 5m window must not show green dot');

    // Branch auto-centering coordinates
    assert.deepEqual(Array.from(mapCtx.getBranchMapView('cikokol').coords), [-6.205, 106.635]);
    assert.deepEqual(Array.from(mapCtx.getBranchMapView('pasar_minggu').coords), [-6.285, 106.845]);
    assert.deepEqual(Array.from(mapCtx.getBranchMapView('pusat').coords), [-6.2088, 106.8456]);
});

test('CourierWeb.setTrackingConfig applies per-branch interval to watchPosition while reportFix stays responsive', async () => {
    const faturUid = 'VMYFPqygNbQr59w0C6oTjn1m62M2';
    let fakeNow = 1_767_000_000_000;
    const writes = [];
    let watchCb;
    const auth = { currentUser: { uid: faturUid, isAnonymous: false } };
    const ref = { once: async () => ({ val: () => ({ totalDistanceKm: 0 }) }), update: async v => writes.push(v) };
    const database = () => ({ ref: () => ref });
    database.ServerValue = { TIMESTAMP: { '.sv': 'timestamp' } };
    const document = { hidden: false, addEventListener() {}, getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], documentElement: { classList: { add() {} } } };
    const window = {
        location: { pathname: '/kurir.html', search: '' },
        document,
        localStorage: { getItem: () => null, setItem() {} },
        addEventListener() {},
        navigator: { geolocation: { watchPosition: cb => { watchCb = cb; return 1; }, clearWatch() {} } },
        firebase: { database },
        courierFirebaseApp: { name: 'wtrack-courier' },
    };
    class FakeDate extends Date {
        static now() { return fakeNow; }
    }
    vm.runInNewContext(fs.readFileSync(path.join(ROOT, 'js/courier_web.js'), 'utf8'), { window, URLSearchParams, console, Date: FakeDate });

    window.CourierWeb.connect({ authUid: faturUid, uid: faturUid }, auth);
    window.CourierWeb.setTrackingConfig({ intervalMs: 60000 }); // 1 minute

    await watchCb({ coords: { latitude: -6.19, longitude: 106.63, accuracy: 20 } });
    assert.equal(writes.length, 1);

    // 30s later -> throttled by 60s branch interval
    fakeNow += 30000;
    await watchCb({ coords: { latitude: -6.191, longitude: 106.631, accuracy: 20 } });
    assert.equal(writes.length, 1);

    // Explicit reportFix (e.g. proof photo) succeeds after 10s
    await window.CourierWeb.reportFix({ coords: { latitude: -6.192, longitude: 106.632, accuracy: 20 } });
    assert.equal(writes.length, 2);

    // 61s later -> watchPosition sends again
    fakeNow += 61000;
    await watchCb({ coords: { latitude: -6.193, longitude: 106.633, accuracy: 20 } });
    assert.equal(writes.length, 3);
});
