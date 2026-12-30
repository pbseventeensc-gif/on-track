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

function loadMapsHarness({
    nowMs = Date.now(),
    onlineCouriers = {},
    registeredUsers = {},
    uidToCanon = {},
    photoFn = (id, name) => `/assets/couriers/${name}.jpeg`,
    colorFn = () => '#2563EB',
    isCourierInActiveBranch = () => true,
    isRecognizedCourier = () => true,
} = {}) {
    const mapsCode = fs.readFileSync(path.join(ROOT, 'js/maps.js'), 'utf8');
    const addedToDash = new Set();
    const addedToMon = new Set();

    const makeLayerGroup = (store) => ({
        addLayer(m) { store.add(m); },
        removeLayer(m) { store.delete(m); },
        hasLayer(m) { return store.has(m); },
        clearLayers() { store.clear(); },
        addTo() { return this; },
    });

    const dashLayer = makeLayerGroup(addedToDash);
    const monLayer = makeLayerGroup(addedToMon);

    const makeMarker = (pos, opts) => {
        const m = {
            pos,
            icon: opts.icon,
            zIndexOffset: opts.zIndexOffset,
            addTo(layer) { layer.addLayer(m); return m; },
            setLatLng(p) { m.pos = p; },
            setIcon(ic) { m.icon = ic; },
            setPopupContent(html) { m.popup = html; },
            bindPopup(html) { m.popup = html; return m; },
            on() { return m; },
        };
        return m;
    };

    let currentNow = nowMs;
    class FakeDate extends Date {
        constructor(...args) {
            if (args.length === 0) super(currentNow);
            else super(...args);
        }
        static now() { return currentNow; }
    }

    const sandbox = {
        console,
        Date: FakeDate,
        addEventListener: () => {},
        setTimeout,
        clearTimeout,
        setInterval: () => 0,
        window: {},
        document: {
            hidden: false,
            querySelector: () => ({ id: 'view-dashboard' }),
            getElementById: () => null,
            createElement: () => ({ style: {}, innerHTML: '' }),
        },
        getComputedStyle: () => ({ position: 'relative' }),
        L: {
            layerGroup: () => makeLayerGroup(new Set()),
            divIcon: (cfg) => cfg,
            marker: makeMarker,
        },
        tripMarkersLayer: dashLayer,
        monitorCouriersLayer: monLayer,
        monitorMarkersLayer: makeLayerGroup(new Set()),
        draftMarkersLayer: makeLayerGroup(new Set()),
        currentOnlineCouriers: onlineCouriers,
        registeredUsers,
        allCurrentTrips: [],
        normalizeCourierIdentity: (id) => uidToCanon[id] || { canonicalId: String(id || '').toLowerCase(), displayName: registeredUsers[id] || id },
        getCourierDisplayName: (id) => uidToCanon[id]?.displayName || registeredUsers[id] || id,
        isRecognizedCourier,
        isCourierInActiveBranch,
        showToast: () => {},
    };
    sandbox.window = sandbox;
    sandbox.window.getCourierPhoto = photoFn;

    vm.runInNewContext(mapsCode, sandbox);
    if (colorFn) sandbox.window.getCourierColor = colorFn;
    vm.runInNewContext('tripMarkersLayer = globalThis._dashLayer; monitorCouriersLayer = globalThis._monLayer;', Object.assign(sandbox, {
        _dashLayer: dashLayer,
        _monLayer: monLayer,
    }));

    return {
        sandbox,
        addedToDash,
        addedToMon,
        setNow(ms) { currentNow = ms; }
    };
}

test('active GPS renders vibrant pin with small green online dot (photo and fallback pins)', () => {
    const now = 1_767_000_000_000;
    const { sandbox, addedToDash } = loadMapsHarness({
        nowMs: now,
        onlineCouriers: {
            ahmad_uid: { lat: -6.2, lng: 106.8, lastUpdated: now - 60 * 1000 },
            fallback_uid: { lat: -6.21, lng: 106.81, lastUpdated: { seconds: Math.floor((now - 120 * 1000) / 1000) } },
        },
        registeredUsers: { ahmad_uid: 'Ahmad', fallback_uid: 'Kurir Tanpa Foto' },
        photoFn: (id) => (id === 'ahmad_uid' ? '/assets/couriers/Ahmad.jpeg' : null),
        colorFn: () => '#2563EB',
    });

    sandbox.updateMapMarkers();
    assert.equal(addedToDash.size, 2);

    const byId = Object.fromEntries([...addedToDash].map(m => [m.courierId, m]));
    const photoPin = byId.ahmad_uid.icon.html;
    const fallbackPin = byId.fallback_uid.icon.html;

    // Photo pin stays vibrant with courier color glow and small green dot
    assert.match(photoPin, /box-shadow:0 0 10px #2563EB/);
    assert.match(photoPin, /data-gps-online="true"/);
    assert.match(photoPin, /background:#10B981/);
    assert.doesNotMatch(photoPin, /grayscale/);
    assert.doesNotMatch(photoPin, /opacity:0\.75/);

    // Fallback pin stays colored and ALSO has the small green dot when GPS is active
    assert.match(fallbackPin, /background:#2563EB/);
    assert.match(fallbackPin, /box-shadow:0 0 10px #2563EB/);
    assert.match(fallbackPin, /data-gps-online="true"/);
    assert.match(fallbackPin, /background:#10B981/);
});

test('stale/offline GPS keeps person pin lit up (vibrant color, no grayscale) and hides green dot', () => {
    const now = 1_767_000_000_000;
    const tenMinAgo = now - 10 * 60 * 1000;
    const { sandbox, addedToDash } = loadMapsHarness({
        nowMs: now,
        onlineCouriers: {
            ahmad_uid: { lat: -6.2, lng: 106.8, lastUpdated: tenMinAgo },
            fallback_uid: { lat: -6.21, lng: 106.81, lastUpdated: { _seconds: Math.floor(tenMinAgo / 1000) } },
        },
        registeredUsers: { ahmad_uid: 'Ahmad', fallback_uid: 'Kurir Tanpa Foto' },
        photoFn: (id) => (id === 'ahmad_uid' ? '/assets/couriers/Ahmad.jpeg' : null),
        colorFn: () => '#EA580C',
    });

    sandbox.updateMapMarkers();
    assert.equal(addedToDash.size, 2);

    const byId = Object.fromEntries([...addedToDash].map(m => [m.courierId, m]));
    const photoPin = byId.ahmad_uid.icon.html;
    const photoPopup = byId.ahmad_uid.popup;
    const fallbackPin = byId.fallback_uid.icon.html;

    // Photo pin stays vibrant ("menyala"), never dimmed/greyscaled, no green dot
    assert.match(photoPin, /box-shadow:0 0 10px #EA580C/);
    assert.doesNotMatch(photoPin, /grayscale/);
    assert.doesNotMatch(photoPin, /opacity:0\.75/);
    assert.doesNotMatch(photoPin, /#94A3B8/);
    assert.doesNotMatch(photoPin, /data-gps-online="true"/);
    assert.doesNotMatch(photoPin, /#10B981/);

    // Popup avatar also stays vibrant while still showing offline status badge
    assert.match(photoPopup, /border:1px solid #EA580C/);
    assert.doesNotMatch(photoPopup, /grayscale/);
    assert.match(photoPopup, /LOKASI TERAKHIR \(GPS OFFLINE\)/);

    // Fallback pin stays vibrant orange, not grey #64748B, and no green dot
    assert.match(fallbackPin, /background:#EA580C/);
    assert.doesNotMatch(fallbackPin, /#64748B/);
    assert.doesNotMatch(fallbackPin, /#94A3B8/);
    assert.doesNotMatch(fallbackPin, /data-gps-online="true"/);
});

test('marker transitions cleanly between GPS active and offline while staying lit up', () => {
    const startMs = 1_767_000_000_000;
    const { sandbox, addedToDash, setNow } = loadMapsHarness({
        nowMs: startMs,
        onlineCouriers: {
            ahmad_uid: { lat: -6.2, lng: 106.8, lastUpdated: startMs - 30 * 1000 },
        },
        registeredUsers: { ahmad_uid: 'Ahmad' },
        colorFn: () => '#2563EB',
    });

    sandbox.updateMapMarkers();
    const [marker] = [...addedToDash];
    assert.match(marker.icon.html, /data-gps-online="true"/);
    assert.match(marker.icon.html, /box-shadow:0 0 10px #2563EB/);

    // 6 minutes later -> GPS becomes stale: green dot removed, pin stays lit up
    setNow(startMs + 6 * 60 * 1000);
    sandbox.updateMapMarkers();
    assert.doesNotMatch(marker.icon.html, /data-gps-online="true"/);
    assert.match(marker.icon.html, /box-shadow:0 0 10px #2563EB/);
    assert.doesNotMatch(marker.icon.html, /grayscale/);

    // Fresh GPS arrives -> green dot returns
    sandbox.currentOnlineCouriers.ahmad_uid.lastUpdated = startMs + 6 * 60 * 1000 - 10 * 1000;
    sandbox.updateMapMarkers();
    assert.match(marker.icon.html, /data-gps-online="true"/);
    assert.match(marker.icon.html, /background:#10B981/);
});

test('getCourierLocationTimestampMs parses seconds, _seconds, numeric seconds/ms, and ISO strings', () => {
    const { sandbox } = loadMapsHarness();
    const expected = 1_767_000_000_000;
    assert.equal(sandbox.getCourierLocationTimestampMs({ lastUpdated: { seconds: 1_767_000_000 } }), expected);
    assert.equal(sandbox.getCourierLocationTimestampMs({ lastUpdated: { _seconds: 1_767_000_000 } }), expected);
    assert.equal(sandbox.getCourierLocationTimestampMs({ lastUpdated: 1_767_000_000 }), expected);
    assert.equal(sandbox.getCourierLocationTimestampMs({ lastUpdated: expected }), expected);
    assert.equal(sandbox.getCourierLocationTimestampMs({ lastUpdated: '1767000000' }), expected);
    assert.equal(sandbox.getCourierLocationTimestampMs({ lastUpdated: new Date(expected).toISOString() }), expected);
});

test('Pusat, Cikokol, and Pasar Minggu branch scoping preserves Cikokol master branch and refreshes dashboard map on users load', () => {
    const appJs = fs.readFileSync(path.join(ROOT, 'js/app.js'), 'utf8');

    // 1. Verify syncDynamicFirebaseCouriers preserves existing Cikokol branchId when Firestore doc omits branchId
    const ctx = vm.createContext({
        window: { PasarMingguScope },
        console,
        Set,
        currentUserRole: 'admin_cikokol',
        currentUserBranchId: 'cikokol',
        currentUserUid: 'ekWW9ot1p7Rj7YcNIHnXUz2jMH92',
        currentUserEmail: 'admincikokol@gmail.com',
        isKawanLamaUser: () => false,
        isPurchasingUser: () => false,
        getCurrentUserEmail: () => ctx.currentUserEmail,
        deletedCourierUids: new Set(),
        MASTER_COURIERS: [
            { canonicalId: 'ahmad', displayName: 'Ahmad', role: 'kurir', vehicleType: 'motor', branchId: 'pusat', courierType: 'barang', defaultUid: '9dhFtf5QTQW8zmb8cZW5YFgZfmH3', matchTokens: ['ahmad'] },
            { canonicalId: 'faturahman', displayName: 'Faturahman', role: 'kurir', vehicleType: 'motor', branchId: 'cikokol', courierType: 'barang', defaultUid: 'VMYFPqygNbQr59w0C6oTjn1m62M2', matchTokens: ['faturahman', 'vmyfp'] }
        ],
        registeredUsers: {},
        registeredUsersObjects: {}
    });

    vm.runInContext([
        slice(appJs, 'function isPasarMingguAdmin(', 'function escapeCourierText('),
        slice(appJs, 'function syncDynamicFirebaseCouriers(', 'function syncCourierNames('),
        slice(appJs, 'function normalizeAppBranchId(', 'function switchBranchFilter(')
    ].join('\n'), ctx);

    // Firestore user doc for Faturahman has NO branchId field, plus a Pasar Minggu courier doc
    ctx.syncDynamicFirebaseCouriers([
        {
            id: 'VMYFPqygNbQr59w0C6oTjn1m62M2',
            data: () => ({ name: 'Faturahman', role: 'kurir', vehicleType: 'motor' })
        },
        {
            id: 'pm_kurir_test_uid',
            data: () => ({ name: 'Kurir Pasming', role: 'kurir', vehicleType: 'motor', branchId: 'pasar_minggu', courierType: 'barang' })
        }
    ]);

    const fatur = ctx.MASTER_COURIERS.find(c => c.canonicalId === 'faturahman');
    assert.equal(fatur.branchId, 'cikokol', 'Cikokol courier must keep branchId=cikokol even if Firestore doc omits branchId');
    assert.equal(ctx.isCourierInActiveBranch('VMYFPqygNbQr59w0C6oTjn1m62M2'), true);
    assert.equal(ctx.isCourierInActiveBranch('9dhFtf5QTQW8zmb8cZW5YFgZfmH3'), false);
    assert.equal(ctx.isCourierInActiveBranch('pm_kurir_test_uid'), false);

    // Switch to Pasar Minggu admin -> Pasar Minggu dynamic courier is allowed, Pusat/Cikokol excluded
    ctx.currentUserRole = 'admin_pasar_minggu';
    ctx.currentUserBranchId = 'pasar_minggu';
    assert.equal(ctx.isCourierInActiveBranch('pm_kurir_test_uid'), true);
    assert.equal(ctx.isCourierInActiveBranch('VMYFPqygNbQr59w0C6oTjn1m62M2'), false);
    assert.equal(ctx.isCourierInActiveBranch('9dhFtf5QTQW8zmb8cZW5YFgZfmH3'), false);

    // Switch to Pusat (super_admin with pusat selected) -> Pusat courier allowed, Cikokol/Pasar Minggu excluded
    ctx.currentUserRole = 'super_admin';
    ctx.currentUserBranchId = 'pusat';
    ctx.document = { getElementById: (id) => (id === 'header-branch-filter' ? { value: 'pusat' } : null) };
    assert.equal(ctx.isCourierInActiveBranch('9dhFtf5QTQW8zmb8cZW5YFgZfmH3'), true);
    assert.equal(ctx.isCourierInActiveBranch('VMYFPqygNbQr59w0C6oTjn1m62M2'), false);
    assert.equal(ctx.isCourierInActiveBranch('pm_kurir_test_uid'), false);

    // 2. Verify initUsersSnapshot() and switchTab('dashboard') refresh map markers for view-dashboard
    const usersSnapBlock = slice(appJs, 'function initUsersSnapshot(', 'function renderManageCouriersList(');
    assert.match(usersSnapBlock, /refreshAllMonitorData\(\);\s*if \(typeof updateMapMarkers === 'function'\) updateMapMarkers\(activeFilter\);/);

    const switchTabBlock = slice(appJs, "if (viewId === 'dashboard') {", "} else if (viewId === 'monitor') {");
    assert.match(switchTabBlock, /updateMapMarkers\(activeFilter\)/);
});

    test('js/maps.js and js/app.js stay byte-for-byte synced across public and Android asset mirrors', () => {
        for (const rel of ['js/maps.js', 'js/app.js', 'js/courier_web.js', 'index.html', 'kurir.html', 'kurir-eri.html', 'kurir-baihaqi.html']) {
            const rootContent = fs.readFileSync(path.join(ROOT, rel), 'utf8');
            const publicContent = fs.readFileSync(path.join(ROOT, 'public', rel), 'utf8');
            const androidContent = fs.readFileSync(path.join(ROOT, 'app/src/main/assets', rel), 'utf8');
            assert.equal(publicContent, rootContent, `public/${rel} must match ${rel}`);
            assert.equal(androidContent, rootContent, `app/src/main/assets/${rel} must match ${rel}`);
        }
    });

test('Cikokol courier without RTDB GPS renders lit-up fallback person pin from today trip stops and upgrades to green dot when RTDB GPS arrives', () => {
    const now = 1_767_000_000_000;
    const faturUid = 'VMYFPqygNbQr59w0C6oTjn1m62M2';
    const { sandbox, addedToDash } = loadMapsHarness({
        nowMs: now,
        onlineCouriers: {},
        registeredUsers: { [faturUid]: 'Faturahman' },
        uidToCanon: { [faturUid]: { canonicalId: 'faturahman', displayName: 'Faturahman' } },
        photoFn: () => 'https://ui-avatars.com/api/?name=Faturahman&background=0f172a&color=fff&bold=true',
        colorFn: () => '#2563EB',
    });

    sandbox.allCurrentTrips = [
        {
            id: 'TRIP_CKK_TODAY',
            courierId: faturUid,
            courierName: 'Faturahman',
            branchId: 'cikokol',
            status: 'in_progress',
            destinations: [
                {
                    stopIndex: 1,
                    locationName: 'Toko Cikokol 1',
                    latitude: -6.1932,
                    longitude: 106.6383,
                    status: 'done',
                    proofPhotoUrl: 'https://example.com/pod1.jpg',
                    completedAt: new Date(now - 20 * 60 * 1000).toISOString(),
                },
                {
                    stopIndex: 2,
                    locationName: 'Toko Bitung 2',
                    latitude: -6.2241,
                    longitude: 106.5642,
                    status: 'pending',
                }
            ]
        }
    ];

    sandbox.updateMapMarkers();
    // 1 courier person pin + 2 destination stop pins on tripMarkersLayer
    const courierMarkers = [...addedToDash].filter(m => m.courierId === faturUid);
    assert.equal(courierMarkers.length, 1);
    const pin = courierMarkers[0];
    assert.deepEqual(Array.from(pin.pos), [-6.1932, 106.6383]);
    assert.equal(pin.zIndexOffset, 500);
    assert.match(pin.icon.html, /box-shadow:0 0 10px #2563EB/);
    assert.doesNotMatch(pin.icon.html, /grayscale/);
    assert.doesNotMatch(pin.icon.html, /data-gps-online="true"/);
    assert.match(pin.popup, /LOKASI TERAKHIR \(GPS OFFLINE\)/);
    assert.match(pin.popup, /Toko Cikokol 1/);

    // Now live RTDB GPS arrives for Faturahman -> overrides fallback position & shows green online dot
    sandbox.currentOnlineCouriers[faturUid] = {
        lat: -6.2105,
        lng: 106.6012,
        lastUpdated: now - 15 * 1000,
    };
    sandbox.updateMapMarkers();
    assert.deepEqual(Array.from(pin.pos), [-6.2105, 106.6012]);
    assert.match(pin.icon.html, /data-gps-online="true"/);
    assert.match(pin.icon.html, /background:#10B981/);
    assert.match(pin.popup, /LIVE GPS ON-TRACK/);
});

test('CourierWeb publishes live GPS to RTDB for unscoped /kurir.html couriers (Cikokol / Pasar Minggu) via watchPosition and reportFix', async () => {
    const faturUid = 'VMYFPqygNbQr59w0C6oTjn1m62M2';
    const events = {}, writes = [], paths = [];
    let watchCallback, clearCount = 0;
    const auth = { currentUser: { uid: faturUid, isAnonymous: false } };
    const ref = {
        once: async () => ({ val: () => ({ totalDistanceKm: 5.5 }) }),
        update: async (value) => writes.push(value),
    };
    const database = () => ({ ref: (p) => { paths.push(p); return ref; } });
    database.ServerValue = { TIMESTAMP: { '.sv': 'timestamp' } };
    const document = {
        hidden: false,
        addEventListener: (n, f) => { events[n] = f; },
        getElementById: () => null,
        querySelector: () => null,
        querySelectorAll: () => [],
        documentElement: { classList: { add() {} } },
    };
    const window = {
        location: { pathname: '/kurir.html', search: '' },
        document,
        localStorage: { getItem: () => null, setItem() {} },
        addEventListener: (n, f) => { events[n] = f; },
        navigator: {
            geolocation: {
                watchPosition: (success) => { watchCallback = success; return 7; },
                clearWatch: () => { clearCount++; },
            },
        },
        firebase: { database },
        courierFirebaseApp: { name: 'wtrack-courier' },
    };
    vm.runInNewContext(fs.readFileSync(path.join(ROOT, 'js/courier_web.js'), 'utf8'), { window, URLSearchParams, console });

    assert.equal(window.CourierWeb.scoped, false);
    window.CourierWeb.connect({ authUid: faturUid, uid: faturUid, name: 'Faturahman' }, auth);
    assert.equal(typeof watchCallback, 'function', 'unscoped /kurir.html must start watchPosition on login');

    await watchCallback({ coords: { latitude: -6.1932, longitude: 106.6383, accuracy: 25 } });
    assert.equal(writes.length, 1);
    assert.equal(paths[0], 'courier_live_location/' + faturUid);
    assert.equal(writes[0].courierId, faturUid);
    assert.equal(writes[0].source, 'kurir-web');
    assert.equal(writes[0].totalDistanceKm, 5.5);

    // Stopping clears watch and prevents further reportFix writes
    window.CourierWeb.stop();
    assert.ok(clearCount >= 1);
    await window.CourierWeb.reportFix({ coords: { latitude: -6.2, longitude: 106.64, accuracy: 20 } });
    assert.equal(writes.length, 1);
});
