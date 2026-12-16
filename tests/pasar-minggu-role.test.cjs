const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const PasarMingguScope = require('../js/pasar_minggu_scope.js');
const DeliveryIdentity = require('../js/delivery_identity.js');

const ROOT = path.resolve(__dirname, '..');

test('isPasarMingguAdminRole recognizes Pasar Minggu role aliases and branch_admin + pasar_minggu', () => {
    assert.equal(PasarMingguScope.isPasarMingguAdminRole('admin_pasar_minggu', ''), true);
    assert.equal(PasarMingguScope.isPasarMingguAdminRole('admin_pasar_minggu_faktur', ''), true);
    assert.equal(PasarMingguScope.isPasarMingguAdminRole('admin_pasar_minggu_barang', ''), true);
    assert.equal(PasarMingguScope.getPasarMingguTaskScope('admin_pasar_minggu'), 'all');
    assert.equal(PasarMingguScope.getPasarMingguTaskScope('admin_pasar_minggu_faktur'), 'tukar_faktur');
    assert.equal(PasarMingguScope.getPasarMingguTaskScope('admin_pasar_minggu_barang'), 'barang');
    assert.equal(PasarMingguScope.isPasarMingguAdminRole('pasar_minggu_admin', ''), true);
    assert.equal(PasarMingguScope.isPasarMingguAdminRole('branch_admin', 'pasar_minggu'), true);
    assert.equal(PasarMingguScope.isPasarMingguAdminRole('branch', 'Pasar Minggu'), true);

    assert.equal(PasarMingguScope.isPasarMingguAdminRole('branch_admin', 'cikokol'), false);
    assert.equal(PasarMingguScope.isPasarMingguAdminRole('super_admin', 'pusat'), false);
    assert.equal(PasarMingguScope.isPasarMingguAdminRole('kawan_lama', ''), false);
});

test('inferRoleAndBranchFromEmail detects Pasar Minggu admin emails', () => {
    const res1 = PasarMingguScope.inferRoleAndBranchFromEmail('admin.pasarminggu@wellenprint.com');
    assert.deepEqual(res1, {
        role: 'admin_pasar_minggu',
        branchId: 'pasar_minggu',
        branchName: 'Pasar Minggu',
        taskTypeScope: 'all'
    });

    const res2 = PasarMingguScope.inferRoleAndBranchFromEmail('kurir.pasming@wellenprint.com');
    assert.equal(res2?.branchId, 'pasar_minggu');

    const res3 = PasarMingguScope.inferRoleAndBranchFromEmail('adminfinance@gmail.com');
    assert.equal(res3?.role, 'admin_pasar_minggu_faktur');
    assert.equal(res3?.branchId, 'pasar_minggu');
    assert.equal(res3?.taskTypeScope, 'tukar_faktur');

    const res4 = PasarMingguScope.inferRoleAndBranchFromEmail('adminlogistic@gmail.com');
    assert.equal(res4?.role, 'admin_pasar_minggu_barang');
    assert.equal(res4?.branchId, 'pasar_minggu');
    assert.equal(res4?.taskTypeScope, 'barang');

    assert.equal(PasarMingguScope.inferRoleAndBranchFromEmail('admin.cikokol@wellenprint.com'), null);
    assert.equal(PasarMingguScope.inferRoleAndBranchFromEmail('superadmin@wellenprint.com'), null);
});

test('isTabAllowedForPasarMinggu allows only the 6 Pasar Minggu tabs (including pod-archive) and denies all others', () => {
    for (const allowed of ['dashboard', 'monitor', 'dispatch', 'courier-audit', 'pod-archive', 'settings']) {
        assert.equal(PasarMingguScope.isTabAllowedForPasarMinggu(allowed), true, `Expected ${allowed} to be allowed`);
    }
    for (const denied of ['pool', 'customers', 'material-usage', 'import-sj', 'chat', 'fleet-inventory', 'fleet', 'reports', 'branch-workstation', 'spk', 'import-spk']) {
        assert.equal(PasarMingguScope.isTabAllowedForPasarMinggu(denied), false, `Expected ${denied} to be denied`);
    }
    assert.equal(PasarMingguScope.isTabAllowedForPasarMinggu('settings', 'admin_pasar_minggu'), true);
    assert.equal(PasarMingguScope.isTabAllowedForPasarMinggu('settings', 'admin_pasar_minggu_faktur'), false);
    assert.equal(PasarMingguScope.isTabAllowedForPasarMinggu('settings', 'admin_pasar_minggu_barang'), false);
    assert.equal(PasarMingguScope.isTabAllowedForPasarMinggu('pod-archive', 'admin_pasar_minggu_faktur'), true);
    assert.equal(PasarMingguScope.isTabAllowedForPasarMinggu('pod-archive', 'admin_pasar_minggu_barang'), true);
});

test('normalizeCourierType, normalizeTaskType, and isCrossAssignment handle barang vs tukar_faktur', () => {
    assert.equal(PasarMingguScope.normalizeCourierType({ role: 'kurir' }), 'barang');
    assert.equal(PasarMingguScope.normalizeCourierType({ courierType: 'tukar_faktur' }), 'tukar_faktur');
    assert.equal(PasarMingguScope.normalizeCourierType({ 'courier Type': 'tukar_faktur' }), 'tukar_faktur');
    assert.equal(PasarMingguScope.normalizeCourierType({ role: 'kurir_faktur' }), 'tukar_faktur');

    assert.equal(PasarMingguScope.normalizeTaskType({}), 'barang');
    assert.equal(PasarMingguScope.normalizeTaskType({ taskType: 'tukar_faktur' }), 'tukar_faktur');

    assert.equal(PasarMingguScope.isCrossAssignment({ courierType: 'barang' }, 'tukar_faktur'), true);
    assert.equal(PasarMingguScope.isCrossAssignment({ courierType: 'tukar_faktur' }, 'barang'), true);
    assert.equal(PasarMingguScope.isCrossAssignment({ courierType: 'tukar_faktur' }, 'tukar_faktur'), false);

    assert.equal(PasarMingguScope.matchesTaskTypeFilter({ taskType: 'tukar_faktur' }, 'all'), true);
    assert.equal(PasarMingguScope.matchesTaskTypeFilter({ taskType: 'tukar_faktur' }, 'tukar_faktur'), true);
    assert.equal(PasarMingguScope.matchesTaskTypeFilter({ taskType: 'tukar_faktur' }, 'barang'), false);
    assert.equal(PasarMingguScope.matchesTaskTypeFilter({}, 'barang'), true);
});

test('index.html, app.js, courier_audit.js, kurir.html and public/ mirrors have required Pasar Minggu wiring', () => {
    const files = [
        'index.html',
        'public/index.html',
        'js/app.js',
        'public/js/app.js',
        'js/courier_audit.js',
        'public/js/courier_audit.js',
        'kurir.html',
        'public/kurir.html'
    ];
    for (const rel of files) {
        assert.equal(fs.existsSync(path.join(ROOT, rel)), true, `Missing ${rel}`);
    }

    const indexHtml = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
    assert.ok(indexHtml.includes('value="pasar_minggu"'));
    assert.ok(indexHtml.includes('id="recent-task-type-filter"'));
    assert.ok(indexHtml.includes('id="audit-task-type-filter"'));
    assert.ok(indexHtml.includes('id="task-type-faktur"'));
    assert.ok(indexHtml.includes('pasar_minggu_scope.js'));

    const appJs = fs.readFileSync(path.join(ROOT, 'js/app.js'), 'utf8');
    assert.ok(appJs.includes('isPasarMingguAdmin'));
    assert.ok(appJs.includes('function normalizeTripTaskType'));
    assert.ok(appJs.includes("return 'Super Admin';"));
    assert.ok(appJs.includes('Kurir Tukar Faktur'));
    assert.ok(appJs.includes('onDispatchTaskTypeChange'));
    assert.ok(appJs.includes("setProperty('display', 'none', 'important')"));
    assert.ok(appJs.includes("if (activeBranch === 'pasar_minggu')"));

    const auditJs = fs.readFileSync(path.join(ROOT, 'js/courier_audit.js'), 'utf8');
    assert.ok(auditJs.includes('audit-task-type-filter'));

    const kurirHtml = fs.readFileSync(path.join(ROOT, 'kurir.html'), 'utf8');
    assert.ok(kurirHtml.includes('upload-modal-doc-label'));
    assert.ok(kurirHtml.includes('Foto Tanda Terima Tukar Faktur'));
    assert.ok(kurirHtml.includes('syncCourierProfileFromFirestore'));
});

test('Pasar Minggu submitPendingReport keeps courierId assigned (Option A) and does not requeue to pool', async () => {
    const html = fs.readFileSync(path.join(ROOT, 'kurir.html'), 'utf8');
    const tripDoc = {
        id: 'TRIP_PM_TEST_1',
        tripId: 'TRIP_PM_TEST_1',
        branchId: 'pasar_minggu',
        taskType: 'barang',
        status: 'in_progress',
        courierId: 'GiTRB56t5Gd6tsavKWQ7fdRaBN83',
        courierName: 'Gunawan',
        destinations: [
            { deliveryId: 'del-1', stopIndex: 1, locationName: 'Toko A', address: 'Jl. A', status: 'in_progress' },
            { deliveryId: 'del-2', stopIndex: 2, locationName: 'Toko B', address: 'Jl. B', status: 'in_progress' }
        ]
    };
    const target = {
        id: 'TRIP_PM_TEST_1_STOP_0',
        rootTripId: 'TRIP_PM_TEST_1',
        deliveryId: 'del-1',
        stopIndex: 1,
        noSJ: '#SJ-PM-1',
        branchId: 'pasar_minggu',
        status: 'in-transit'
    };
    let updatedPayload = null;
    let createdRequeue = false;
    let lastToast = '';
    const fields = {
        'pending-reason-input': { value: 'Toko / Klien Tutup' },
        'pending-note-input': { value: 'Tutup jam 17:00' }
    };
    const ctx = vm.createContext({
        window: {},
        currentPendingTripId: target.id,
        currentPendingPhoto: '',
        currentCourier: { uid: 'GiTRB56t5Gd6tsavKWQ7fdRaBN83', branchId: 'pasar_minggu' },
        masterShipments: [target],
        DeliveryIdentity,
        firestoreDb: {
            collection: () => ({
                doc: docId => ({ id: docId })
            }),
            runTransaction: async fn => {
                await fn({
                    get: async () => ({ exists: true, data: () => tripDoc }),
                    update: (_ref, data) => { updatedPayload = data; },
                    set: () => { createdRequeue = true; }
                });
            }
        },
        document: { getElementById: id => fields[id] || {} },
        renderHomeScreen() {},
        renderShipmentsScreen() {},
        showToast(msg) { lastToast = msg; },
        bootstrap: { Modal: { getInstance: () => null } },
        console
    });
    vm.runInContext(
        html.slice(html.indexOf('    async function submitPendingReport('), html.indexOf("    let currentSJPhoto = ''")),
        ctx
    );
    await ctx.submitPendingReport();

    assert.equal(createdRequeue, false);
    assert.ok(updatedPayload);
    assert.equal(updatedPayload.courierId, 'GiTRB56t5Gd6tsavKWQ7fdRaBN83');
    assert.equal(updatedPayload.courierName, 'Gunawan');
    assert.equal(updatedPayload.status, 'in_progress');
    assert.equal(updatedPayload.destinations.length, 2);
    assert.equal(updatedPayload.destinations[0].status, 'pending_approval');
    assert.equal(updatedPayload.destinations[0].pendingReason, 'Toko / Klien Tutup');
    assert.equal(updatedPayload.destinations[1].status, 'in_progress');
    assert.equal(ctx.masterShipments.length, 1);
    assert.equal(ctx.masterShipments[0].isPendingReported, true);
    assert.match(lastToast, /terkirim ke Admin/);
});

test('Dashboard alerts & notification bell scope Pasar Minggu pending_approval by branch/sub-role and reject clears pendingReason', async () => {
    const appJs = fs.readFileSync(path.join(ROOT, 'js/app.js'), 'utf8');
    const slice = (startMarker, endMarker) => {
        const s = appJs.indexOf(startMarker);
        const e = appJs.indexOf(endMarker, s);
        assert.ok(s >= 0 && e > s, `Failed slicing ${startMarker}..${endMarker}`);
        return appJs.slice(s, e);
    };

    const todayIso = new Date().toISOString();
    const trips = [
        {
            id: 'TRIP_PM_BARANG',
            branchId: 'pasar_minggu',
            taskType: 'barang',
            status: 'in_progress',
            courierId: 'GiTRB56t5Gd6tsavKWQ7fdRaBN83',
            courierName: 'Gunawan',
            date: todayIso,
            destinations: [{ stopIndex: 1, locationName: 'Wellen Cikokol', status: 'pending_approval', pendingReason: 'Toko / Klien Tutup', pendingAt: todayIso }]
        },
        {
            id: 'TRIP_PUSAT_LEAK',
            branchId: 'pusat',
            taskType: 'barang',
            status: 'in_progress',
            courierId: '9dhFtf5QTQW8zmb8cZW5YFgZfmH3',
            courierName: 'Ahmad',
            date: todayIso,
            destinations: [{ stopIndex: 1, locationName: 'Klien Pusat', status: 'pending_approval', pendingReason: 'Tutup Pusat', pendingAt: todayIso }]
        }
    ];

    const elements = {
        'priority-alerts': { innerHTML: '' },
        'notif-list-container': { innerHTML: '' },
        'notif-badge': { innerText: '', classList: { add() {}, remove() {} } },
        'notif-count-text': { innerText: '' }
    };
    let rejectedUpdate = null;

    const ctx = vm.createContext({
        window: { PasarMingguScope },
        document: { getElementById: id => elements[id] || null },
        console,
        Date,
        Set,
        setInterval: () => 0,
        currentUserRole: 'admin_pasar_minggu_barang',
        currentUserBranchId: 'pasar_minggu',
        allCurrentTrips: trips,
        registeredUsers: {
            GiTRB56t5Gd6tsavKWQ7fdRaBN83: 'Gunawan',
            orS9eYipFvhkcaSSaPlEVSljHEP2: 'Athori',
            '9dhFtf5QTQW8zmb8cZW5YFgZfmH3': 'Ahmad'
        },
        registeredUsersObjects: {
            GiTRB56t5Gd6tsavKWQ7fdRaBN83: { name: 'Gunawan', role: 'kurir', courierType: 'barang', branchId: 'pasar_minggu' },
            orS9eYipFvhkcaSSaPlEVSljHEP2: { name: 'Athori', role: 'kurir', courierType: 'barang', branchId: 'pasar_minggu' },
            '9dhFtf5QTQW8zmb8cZW5YFgZfmH3': { name: 'Ahmad', role: 'kurir', courierType: 'barang', branchId: 'pusat' }
        },
        MASTER_COURIERS: [],
        deletedCourierUids: new Set(),
        notificationItems: [],
        lastNotifCount: 0,
        isNotificationRead: false,
        getScopedTrips: list => list,
        isKawanLamaUser: () => false,
        isPurchasingUser: () => false,
        canManageShipments: () => true,
        getCourierDisplayName: id => ({ GiTRB56t5Gd6tsavKWQ7fdRaBN83: 'Gunawan', orS9eYipFvhkcaSSaPlEVSljHEP2: 'Athori', '9dhFtf5QTQW8zmb8cZW5YFgZfmH3': 'Ahmad' }[id] || ''),
        getLocalTodayDateString: () => {
            const n = new Date();
            return `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, '0')}-${String(n.getDate()).padStart(2, '0')}`;
        },
        showToast() {},
        alert(msg) { throw new Error(msg); },
        getDb: () => ({
            collection: () => ({
                doc: id => ({
                    get: async () => ({ exists: true, data: () => trips.find(t => t.id === id) }),
                    update: async payload => { rejectedUpdate = payload; }
                })
            })
        })
    });

    const code = [
        slice('function isPasarMingguAdmin(', 'function escapeCourierText('),
        slice('function syncDynamicFirebaseCouriers(', 'function syncCourierNames('),
        slice('function normalizeAppBranchId(', 'function switchBranchFilter('),
        slice('let currentActiveAlertDay =', 'function toggleSidebar(')
    ].join('\n');
    vm.runInContext(code, ctx);

    // 1. Admin Barang Pasar Minggu sees Gunawan's barang pending alert, NOT Pusat's
    ctx.updateDynamicAlerts();
    assert.ok(elements['priority-alerts'].innerHTML.includes('Wellen Cikokol'));
    assert.ok(elements['priority-alerts'].innerHTML.includes('Gunawan'));
    assert.ok(!elements['priority-alerts'].innerHTML.includes('Klien Pusat'));

    // 2. Admin Finance (tukar_faktur) does NOT see barang pending alert
    ctx.currentUserRole = 'admin_pasar_minggu_faktur';
    ctx.updateDynamicAlerts();
    assert.ok(!elements['priority-alerts'].innerHTML.includes('Wellen Cikokol'));

    // 3. Superadmin Pasar Minggu sees Gunawan's alert, NOT Pusat's
    ctx.currentUserRole = 'admin_pasar_minggu';
    ctx.updateDynamicAlerts();
    assert.ok(elements['priority-alerts'].innerHTML.includes('Wellen Cikokol'));
    assert.ok(!elements['priority-alerts'].innerHTML.includes('Klien Pusat'));

    // 4. Rejecting clears pendingReason and sets status to arrived
    await ctx.rejectDestinationPending('TRIP_PM_BARANG', 1);
    assert.ok(rejectedUpdate);
    assert.equal(rejectedUpdate.destinations[0].status, 'arrived');
    assert.equal(rejectedUpdate.destinations[0].pendingReason, '');
    assert.equal(rejectedUpdate.pendingReason, '');

    // 5. Dynamic courier sync registers Athori under Pasar Minggu barang scope
    ctx.syncDynamicFirebaseCouriers([
        {
            id: 'orS9eYipFvhkcaSSaPlEVSljHEP2',
            data: () => ({
                name: 'Athori',
                email: 'athori@gmail.com',
                role: 'kurir',
                vehicleType: 'motor',
                courierType: 'barang',
                branchId: 'pasar_minggu'
            })
        }
    ]);
    const athori = ctx.MASTER_COURIERS.find(c => c.defaultUid === 'orS9eYipFvhkcaSSaPlEVSljHEP2');
    assert.ok(athori);
    assert.equal(athori.displayName, 'Athori');
    assert.equal(athori.branchId, 'pasar_minggu');
    assert.equal(athori.courierType, 'barang');
    ctx.currentUserRole = 'admin_pasar_minggu_barang';
    assert.equal(ctx.isCourierInActiveBranch('orS9eYipFvhkcaSSaPlEVSljHEP2'), true);
    ctx.currentUserRole = 'admin_pasar_minggu_faktur';
    assert.equal(ctx.isCourierInActiveBranch('orS9eYipFvhkcaSSaPlEVSljHEP2'), false);
});

test('database.rules.json includes Athori and Gunawan UIDs in both .read and $node/.write', () => {
    const rules = JSON.parse(fs.readFileSync(path.join(ROOT, 'database.rules.json'), 'utf8'));
    for (const uid of ['orS9eYipFvhkcaSSaPlEVSljHEP2', 'GiTRB56t5Gd6tsavKWQ7fdRaBN83']) {
        assert.ok(rules.rules['.read'].includes(`auth.uid === '${uid}'`), `Missing ${uid} in .read`);
        assert.ok(rules.rules['$node']['.write'].includes(`auth.uid === '${uid}'`), `Missing ${uid} in $node/.write`);
    }
});

test('Dashboard mobile notification bell dropdown and iOS/Android PWA manifest & PNG icons are wired and mirrored', () => {
    for (const rel of ['index.html', 'public/index.html']) {
        const html = fs.readFileSync(path.join(ROOT, rel), 'utf8');
        assert.ok(html.includes('href="/manifest-dashboard.json"'), `${rel} missing manifest-dashboard.json`);
        assert.ok(html.includes('href="/assets/apple-touch-icon.png"'), `${rel} missing PNG apple-touch-icon`);
        assert.ok(html.includes('name="apple-mobile-web-app-title"'), `${rel} missing apple-mobile-web-app-title`);
        assert.ok(html.includes('name="apple-mobile-web-app-status-bar-style" content="default"'), `${rel} should use default iOS status bar style`);
    }
    for (const rel of ['manifest-dashboard.json', 'public/manifest-dashboard.json']) {
        const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, rel), 'utf8'));
        assert.equal(manifest.display, 'standalone');
        assert.ok(manifest.icons.some(i => i.src === '/assets/pwa-icon-192.png' && i.type === 'image/png'));
        assert.ok(manifest.icons.some(i => i.src === '/assets/pwa-icon-512.png' && i.type === 'image/png'));
    }
    for (const iconRel of [
        'assets/apple-touch-icon.png', 'public/assets/apple-touch-icon.png',
        'assets/pwa-icon-192.png', 'public/assets/pwa-icon-192.png',
        'assets/pwa-icon-512.png', 'public/assets/pwa-icon-512.png'
    ]) {
        const stat = fs.statSync(path.join(ROOT, iconRel));
        assert.ok(stat.size > 1000, `${iconRel} should be a valid non-empty PNG`);
    }
    for (const rel of ['css/style.css', 'public/css/style.css']) {
        const css = fs.readFileSync(path.join(ROOT, rel), 'utf8');
        assert.ok(css.includes('position: fixed !important;'), `${rel} missing fixed mobile #notif-dropdown`);
        assert.ok(css.includes('left: 12px !important;'), `${rel} missing left: 12px for mobile #notif-dropdown`);
        assert.ok(css.includes('right: 12px !important;'), `${rel} missing right: 12px for mobile #notif-dropdown`);
    }
});

test('Pasar Minggu fleet-inventory is restricted strictly to adminpasming@gmail.com', () => {
    assert.equal(PasarMingguScope.canAccessPasarMingguFleetInventory('adminpasming@gmail.com'), true);
    assert.equal(PasarMingguScope.canAccessPasarMingguFleetInventory('ADMINPASMING@GMAIL.COM '), true);
    assert.equal(PasarMingguScope.canAccessPasarMingguFleetInventory('adminfinance@gmail.com'), false);
    assert.equal(PasarMingguScope.canAccessPasarMingguFleetInventory('adminlogistic@gmail.com'), false);
    assert.equal(PasarMingguScope.canAccessPasarMingguFleetInventory('admin.pasarminggu@wellenprint.com'), false);
    assert.equal(PasarMingguScope.canAccessPasarMingguFleetInventory(''), false);

    assert.equal(PasarMingguScope.isTabAllowedForPasarMinggu('fleet-inventory', 'admin_pasar_minggu', 'adminpasming@gmail.com'), true);
    assert.equal(PasarMingguScope.isTabAllowedForPasarMinggu('fleet-inventory', 'admin_pasar_minggu', 'admin.pasarminggu@wellenprint.com'), false);
    assert.equal(PasarMingguScope.isTabAllowedForPasarMinggu('fleet-inventory', 'admin_pasar_minggu_faktur', 'adminfinance@gmail.com'), false);
    assert.equal(PasarMingguScope.isTabAllowedForPasarMinggu('fleet-inventory', 'admin_pasar_minggu_barang', 'adminlogistic@gmail.com'), false);
});

test('arihermansyah is recognized as Driver Mobil (mobil / 🚚) in Dashboard and kurir.html', () => {
    const appJs = fs.readFileSync(path.join(ROOT, 'js/app.js'), 'utf8');
    const slice = (startMarker, endMarker) => {
        const s = appJs.indexOf(startMarker);
        const e = appJs.indexOf(endMarker, s);
        assert.ok(s >= 0 && e > s, `Failed slicing ${startMarker}..${endMarker}`);
        return appJs.slice(s, e);
    };
    const ctx = vm.createContext({
        window: { PasarMingguScope },
        console,
        Set,
        RegExp,
        MASTER_COURIERS: [],
        COURIER_FLEET_MAPPING: { mobil: [], motor: [] },
        deletedCourierUids: new Set(),
        registeredUsers: {},
        registeredUsersObjects: {}
    });
    vm.runInContext([
        slice('function syncDynamicFirebaseCouriers(', 'function syncCourierNames('),
        slice('function normalizeCourierIdentity(', 'function isRecognizedCourier(')
    ].join('\n'), ctx);

    ctx.syncDynamicFirebaseCouriers([
        {
            id: 'uid-ari-pm',
            data: () => ({
                name: 'Ari Hermansyah',
                email: 'arihermansyah@gmail.com',
                role: 'kurir',
                branchId: 'pasar_minggu'
            })
        }
    ]);
    const ari = ctx.MASTER_COURIERS.find(c => c.defaultUid === 'uid-ari-pm');
    assert.ok(ari);
    assert.equal(ari.role, 'driver');
    assert.equal(ari.vehicleType, 'mobil');
    assert.equal(ari.branchId, 'pasar_minggu');

    const norm = ctx.normalizeCourierIdentity('arihermansyah@gmail.com', 'Ari Hermansyah');
    assert.equal(norm.vehicleType, 'mobil');
    assert.equal(norm.role, 'driver');

    const kurirHtml = fs.readFileSync(path.join(ROOT, 'kurir.html'), 'utf8');
    const fnStart = kurirHtml.indexOf('    function isCourierMobil(c)');
    const fnEnd = kurirHtml.indexOf('    // Master Fleet Identity Mapping', fnStart);
    assert.ok(fnStart >= 0 && fnEnd > fnStart);
    const kCtx = vm.createContext({});
    vm.runInContext(kurirHtml.slice(fnStart, fnEnd), kCtx);
    assert.equal(kCtx.isCourierMobil({ email: 'arihermansyah@gmail.com', name: 'Ari Hermansyah', role: 'Kurir Motor', vehicleType: 'motor' }), true);
    assert.equal(kCtx.isCourierMobil({ email: 'ahmadmotor03@gmail.com', name: 'Ahmad', role: 'Kurir Motor', vehicleType: 'motor' }), false);
});

test('purchasing role (UID pHWTAEX1SpXx879UQITljiho35x1) is scoped strictly to Athori courier', () => {
    assert.equal(PasarMingguScope.isPurchasingRole('purchasing'), true);
    assert.equal(PasarMingguScope.isPurchasingRole('', 'pHWTAEX1SpXx879UQITljiho35x1'), true);
    assert.equal(PasarMingguScope.isPurchasingRole('admin_pasar_minggu', ''), false);
    assert.equal(PasarMingguScope.isPasarMingguAdminRole('purchasing', ''), true);

    for (const allowed of ['dashboard', 'monitor', 'dispatch', 'courier-audit', 'pod-archive']) {
        assert.equal(PasarMingguScope.isTabAllowedForPasarMinggu(allowed, 'purchasing'), true, `Expected ${allowed} allowed for purchasing`);
    }
    for (const denied of ['settings', 'fleet-inventory', 'pool', 'import-sj']) {
        assert.equal(PasarMingguScope.isTabAllowedForPasarMinggu(denied, 'purchasing'), false, `Expected ${denied} denied for purchasing`);
    }

    const rules = JSON.parse(fs.readFileSync(path.join(ROOT, 'database.rules.json'), 'utf8'));
    assert.ok(rules.rules['.read'].includes("auth.uid === 'pHWTAEX1SpXx879UQITljiho35x1'"));
    assert.ok(rules.rules['$node']['.write'].includes("auth.uid === 'pHWTAEX1SpXx879UQITljiho35x1'"));

    const appJs = fs.readFileSync(path.join(ROOT, 'js/app.js'), 'utf8');
    const slice = (startMarker, endMarker) => {
        const s = appJs.indexOf(startMarker);
        const e = appJs.indexOf(endMarker, s);
        assert.ok(s >= 0 && e > s, `Failed slicing ${startMarker}..${endMarker}`);
        return appJs.slice(s, e);
    };

    const trips = [
        { id: 'T_ATHORI', courierId: 'orS9eYipFvhkcaSSaPlEVSljHEP2', courierName: 'Athori', branchId: 'pasar_minggu' },
        { id: 'T_GUNAWAN', courierId: 'GiTRB56t5Gd6tsavKWQ7fdRaBN83', courierName: 'Gunawan', branchId: 'pasar_minggu' },
        { id: 'T_AHMAD', courierId: '9dhFtf5QTQW8zmb8cZW5YFgZfmH3', courierName: 'Ahmad', branchId: 'pusat' }
    ];

    const ctx = vm.createContext({
        window: { PasarMingguScope },
        document: { getElementById: () => null },
        console,
        Set,
        RegExp,
        isKawanLamaUser: () => false,
        currentUserRole: 'purchasing',
        currentUserUid: 'pHWTAEX1SpXx879UQITljiho35x1',
        currentUserEmail: 'purchasing@gmail.com',
        currentUserBranchId: 'pasar_minggu',
        allCurrentTrips: trips,
        MASTER_COURIERS: [
            { canonicalId: 'athori', displayName: 'Athori', role: 'kurir', branchId: 'pasar_minggu', defaultUid: 'orS9eYipFvhkcaSSaPlEVSljHEP2', matchTokens: ['athori'] },
            { canonicalId: 'gunawan', displayName: 'Gunawan', role: 'kurir', branchId: 'pasar_minggu', defaultUid: 'GiTRB56t5Gd6tsavKWQ7fdRaBN83', matchTokens: ['gunawan'] },
            { canonicalId: 'ahmad', displayName: 'Ahmad', role: 'kurir', branchId: 'pusat', defaultUid: '9dhFtf5QTQW8zmb8cZW5YFgZfmH3', matchTokens: ['ahmad'] }
        ],
        registeredUsers: {
            orS9eYipFvhkcaSSaPlEVSljHEP2: 'Athori',
            GiTRB56t5Gd6tsavKWQ7fdRaBN83: 'Gunawan',
            '9dhFtf5QTQW8zmb8cZW5YFgZfmH3': 'Ahmad'
        },
        registeredUsersObjects: {
            orS9eYipFvhkcaSSaPlEVSljHEP2: { name: 'Athori', role: 'kurir', branchId: 'pasar_minggu' },
            GiTRB56t5Gd6tsavKWQ7fdRaBN83: { name: 'Gunawan', role: 'kurir', branchId: 'pasar_minggu' },
            '9dhFtf5QTQW8zmb8cZW5YFgZfmH3': { name: 'Ahmad', role: 'kurir', branchId: 'pusat' }
        }
    });

    vm.runInContext([
        slice('function isPurchasingUser(', 'function isKawanLamaUser('),
        slice('function getScopedTrips(', '// =========================================='),
        slice('function isPasarMingguAdmin(', 'function escapeCourierText('),
        slice('function canManageShipments(', 'function switchBranchFilter(')
    ].join('\n'), ctx);

    assert.equal(ctx.canManageShipments('purchasing'), true);
    assert.equal(ctx.isCourierInActiveBranch('orS9eYipFvhkcaSSaPlEVSljHEP2'), true);
    assert.equal(ctx.isCourierInActiveBranch('GiTRB56t5Gd6tsavKWQ7fdRaBN83'), false);
    assert.equal(ctx.isCourierInActiveBranch('9dhFtf5QTQW8zmb8cZW5YFgZfmH3'), false);
    assert.equal(ctx.isTripInActiveBranch(trips[0]), true);
    assert.equal(ctx.isTripInActiveBranch(trips[1]), false);
    assert.equal(ctx.isTripInActiveBranch(trips[2]), false);
    const scoped = ctx.getScopedTrips(trips);
    assert.equal(scoped.length, 1);
    assert.equal(scoped[0].id, 'T_ATHORI');
});
