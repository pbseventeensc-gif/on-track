const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const PasarMingguScope = require('../js/pasar_minggu_scope.js');
const DeliveryIdentity = require('../js/delivery_identity.js');

const ROOT = path.resolve(__dirname, '..');

function sliceAppJs(appJs, startMarker, endMarker) {
    const s = appJs.indexOf(startMarker);
    const e = appJs.indexOf(endMarker, s);
    assert.ok(s >= 0 && e > s, `Failed slicing ${startMarker}..${endMarker}`);
    return appJs.slice(s, e);
}

test('PasarMingguScope recognizes Cikokol admin role, email, UID, and branch_admin + cikokol without colliding with Pasar Minggu', () => {
    assert.equal(PasarMingguScope.CIKOKOL_BRANCH_ID, 'cikokol');
    assert.equal(PasarMingguScope.CIKOKOL_ADMIN_ROLE, 'admin_cikokol');
    assert.equal(PasarMingguScope.CIKOKOL_ADMIN_EMAIL, 'admincikokol@gmail.com');
    assert.equal(PasarMingguScope.CIKOKOL_ADMIN_UID, 'ekWW9ot1p7Rj7YcNIHnXUz2jMH92');

    assert.equal(PasarMingguScope.isCikokolBranch('cikokol'), true);
    assert.equal(PasarMingguScope.isCikokolBranch('Cikokol'), true);
    assert.equal(PasarMingguScope.isCikokolBranch('pasar_minggu'), false);

    assert.equal(PasarMingguScope.isCikokolAdminRole('admin_cikokol', ''), true);
    assert.equal(PasarMingguScope.isCikokolAdminRole('cikokol_admin', ''), true);
    assert.equal(PasarMingguScope.isCikokolAdminRole('branch_admin', 'cikokol'), true);
    assert.equal(PasarMingguScope.isCikokolAdminRole('branch', 'Cikokol'), true);
    assert.equal(PasarMingguScope.isCikokolAdminRole('', '', 'ekWW9ot1p7Rj7YcNIHnXUz2jMH92', ''), true);
    assert.equal(PasarMingguScope.isCikokolAdminRole('admin', 'pusat', 'ekWW9ot1p7Rj7YcNIHnXUz2jMH92', 'admincikokol@gmail.com'), true);
    assert.equal(PasarMingguScope.isCikokolAdminRole('', '', '', 'ADMINCIKOKOL@GMAIL.COM'), true);

    assert.equal(PasarMingguScope.isCikokolAdminRole('super_admin', 'pusat'), false);
    assert.equal(PasarMingguScope.isCikokolAdminRole('admin_pasar_minggu', 'pasar_minggu'), false);
    assert.equal(PasarMingguScope.isCikokolAdminRole('branch_admin', 'pasar_minggu'), false);
    assert.equal(PasarMingguScope.isCikokolAdminRole('branch_admin', 'pusat'), false);
    assert.equal(PasarMingguScope.isPasarMingguAdminRole('admin_cikokol', 'cikokol'), false);
    assert.equal(PasarMingguScope.isPasarMingguAdminRole('branch_admin', 'cikokol'), false);

    const inferredByEmail = PasarMingguScope.inferCikokolRoleFromAuth('admincikokol@gmail.com', '');
    assert.deepEqual(inferredByEmail, {
        role: 'admin_cikokol',
        branchId: 'cikokol',
        branchName: 'Cikokol',
        taskTypeScope: 'barang'
    });
    const inferredByUid = PasarMingguScope.inferCikokolRoleFromAuth('', 'ekWW9ot1p7Rj7YcNIHnXUz2jMH92');
    assert.equal(inferredByUid?.role, 'admin_cikokol');
    assert.equal(inferredByUid?.branchId, 'cikokol');
    assert.equal(inferredByUid?.taskTypeScope, 'barang');

    assert.equal(PasarMingguScope.inferCikokolRoleFromAuth('superadmin@wellenprint.com', ''), null);
    assert.equal(PasarMingguScope.inferRoleAndBranchFromEmail('admincikokol@gmail.com'), null);
});

test('Cikokol allowed tabs match Pasar Minggu admin except fleet-inventory is strictly denied', () => {
    for (const allowed of ['dashboard', 'monitor', 'dispatch', 'courier-audit', 'pod-archive', 'settings']) {
        assert.equal(PasarMingguScope.isTabAllowedForCikokol(allowed), true, `Expected ${allowed} allowed for Cikokol`);
    }
    for (const denied of ['fleet-inventory', 'pool', 'customers', 'import-sj', 'import-spk', 'branch-workstation', 'spk', 'fleet', 'chat', 'reports']) {
        assert.equal(PasarMingguScope.isTabAllowedForCikokol(denied), false, `Expected ${denied} denied for Cikokol`);
    }

    const appJs = fs.readFileSync(path.join(ROOT, 'js/app.js'), 'utf8');
    const ctx = vm.createContext({
        window: { PasarMingguScope },
        document: { body: { classList: { toggle() {} } }, getElementById: () => null },
        currentUserRole: 'admin_cikokol',
        currentUserBranchId: 'cikokol',
        currentUserUid: 'ekWW9ot1p7Rj7YcNIHnXUz2jMH92',
        currentUserEmail: 'admincikokol@gmail.com',
        isKawanLamaUser: () => false,
        isPurchasingUser: () => false,
        getActiveTaskTypeScope: () => 'barang',
        getCurrentUserEmail: () => ctx.currentUserEmail
    });
    vm.runInContext([
        sliceAppJs(appJs, 'function canAccessFleetInventory(', 'window.setCurrentUserRole ='),
        sliceAppJs(appJs, 'function isPasarMingguAdmin(', 'function escapeCourierText('),
        sliceAppJs(appJs, 'function getRoleDisplayName(', 'function applyRoleAccessControl(')
    ].join('\n'), ctx);

    assert.equal(ctx.getRoleDisplayName('admin_cikokol'), 'Admin Cikokol');
    assert.equal(ctx.canAccessFleetInventory('admin_cikokol', 'admincikokol@gmail.com'), false);
    assert.equal(ctx.canAccessFleetInventory('admin', 'admincikokol@gmail.com'), false);

    for (const allowed of ['dashboard', 'monitor', 'dispatch', 'courier-audit', 'pod-archive', 'settings']) {
        assert.equal(ctx.isTabAllowedForRole('admin_cikokol', allowed), true, `Expected ${allowed} allowed in app.js`);
        assert.equal(ctx.isTabAllowedForRole('branch_admin', allowed), true, `Expected ${allowed} allowed for branch_admin + cikokol`);
    }
    for (const denied of ['fleet-inventory', 'pool', 'customers', 'import-sj', 'import-spk', 'branch-workstation', 'spk', 'fleet', 'chat', 'reports']) {
        assert.equal(ctx.isTabAllowedForRole('admin_cikokol', denied), false, `Expected ${denied} denied in app.js`);
        assert.equal(ctx.isTabAllowedForRole('branch_admin', denied), false, `Expected ${denied} denied for branch_admin + cikokol`);
    }
});

test('Admin Cikokol strictly scopes couriers and trips to cikokol + barang only and excludes Admin Cikokol from courier sync', () => {
    const appJs = fs.readFileSync(path.join(ROOT, 'js/app.js'), 'utf8');
    const trips = [
        { id: 'T_CKK_BARANG', branchId: 'cikokol', taskType: 'barang', courierId: 'ckk_kurir_1', courierName: 'Budi Cikokol' },
        { id: 'T_CKK_FAKTUR', branchId: 'cikokol', taskType: 'tukar_faktur', courierId: 'ckk_faktur_1', courierName: 'Faktur Cikokol' },
        { id: 'T_PM_BARANG', branchId: 'pasar_minggu', taskType: 'barang', courierId: 'pm_kurir_1', courierName: 'Gunawan' },
        { id: 'T_PUSAT', branchId: 'pusat', taskType: 'barang', courierId: 'pusat_kurir_1', courierName: 'Ahmad' },
        { id: 'T_ALL_LEAK', branchId: 'all', taskType: 'barang', courierId: 'pusat_kurir_1', courierName: 'Ahmad' }
    ];

    const ctx = vm.createContext({
        window: { PasarMingguScope },
        document: { getElementById: () => null },
        console,
        Set,
        RegExp,
        currentUserRole: 'admin_cikokol',
        currentUserBranchId: 'cikokol',
        currentUserUid: 'ekWW9ot1p7Rj7YcNIHnXUz2jMH92',
        currentUserEmail: 'admincikokol@gmail.com',
        isKawanLamaUser: () => false,
        isPurchasingUser: () => false,
        getCurrentUserEmail: () => ctx.currentUserEmail,
        deletedCourierUids: new Set(),
        MASTER_COURIERS: [
            { canonicalId: 'ahmad', displayName: 'Ahmad', role: 'kurir', vehicleType: 'motor', branchId: 'pusat', courierType: 'barang', defaultUid: 'pusat_kurir_1', matchTokens: ['ahmad'] }
        ],
        registeredUsers: {
            ckk_kurir_1: 'Budi Cikokol',
            ckk_faktur_1: 'Faktur Cikokol',
            pm_kurir_1: 'Gunawan',
            pusat_kurir_1: 'Ahmad'
        },
        registeredUsersObjects: {
            ckk_kurir_1: { name: 'Budi Cikokol', role: 'kurir', vehicleType: 'motor', courierType: 'barang', branchId: 'cikokol' },
            ckk_faktur_1: { name: 'Faktur Cikokol', role: 'kurir_faktur', vehicleType: 'motor', courierType: 'tukar_faktur', branchId: 'cikokol' },
            pm_kurir_1: { name: 'Gunawan', role: 'kurir', vehicleType: 'motor', courierType: 'barang', branchId: 'pasar_minggu' },
            pusat_kurir_1: { name: 'Ahmad', role: 'kurir', vehicleType: 'motor', courierType: 'barang', branchId: 'pusat' }
        }
    });

    vm.runInContext([
        sliceAppJs(appJs, 'function isPasarMingguAdmin(', 'function escapeCourierText('),
        sliceAppJs(appJs, 'function syncDynamicFirebaseCouriers(', 'function syncCourierNames('),
        sliceAppJs(appJs, 'function canManageShipments(', 'function switchBranchFilter(')
    ].join('\n'), ctx);

    // Sync Firebase users: Admin Cikokol must NOT be added as a courier, Cikokol kurir MUST be added
    ctx.syncDynamicFirebaseCouriers([
        {
            id: 'ekWW9ot1p7Rj7YcNIHnXUz2jMH92',
            data: () => ({ name: 'Admin Cikokol', email: 'admincikokol@gmail.com', role: 'kurir', branchId: 'cikokol' })
        },
        {
            id: 'ckk_kurir_1',
            data: () => ({ name: 'Budi Cikokol', email: 'budi.cikokol@gmail.com', role: 'kurir', vehicleType: 'motor', courierType: 'barang', branchId: 'cikokol' })
        }
    ]);
    assert.equal(ctx.MASTER_COURIERS.some(c => c.defaultUid === 'ekWW9ot1p7Rj7YcNIHnXUz2jMH92'), false);
    const budi = ctx.MASTER_COURIERS.find(c => c.defaultUid === 'ckk_kurir_1');
    assert.ok(budi);
    assert.equal(budi.branchId, 'cikokol');
    assert.equal(budi.courierType, 'barang');

    assert.equal(ctx.getActiveBranchId(), 'cikokol');
    assert.equal(ctx.getActiveTaskTypeScope(), 'barang');

    assert.equal(ctx.isCourierInActiveBranch('ckk_kurir_1'), true);
    assert.equal(ctx.isCourierInActiveBranch('ckk_faktur_1'), false);
    assert.equal(ctx.isCourierInActiveBranch('pm_kurir_1'), false);
    assert.equal(ctx.isCourierInActiveBranch('pusat_kurir_1'), false);

    assert.equal(ctx.isTripInActiveBranch(trips[0]), true);
    assert.equal(ctx.isTripInActiveBranch(trips[1]), false);
    assert.equal(ctx.isTripInActiveBranch(trips[2]), false);
    assert.equal(ctx.isTripInActiveBranch(trips[3]), false);
    assert.equal(ctx.isTripInActiveBranch(trips[4]), false);
});

test('Admin Cikokol sees stationary >30m and pending_approval alerts strictly for Cikokol barang couriers', () => {
    const appJs = fs.readFileSync(path.join(ROOT, 'js/app.js'), 'utf8');
    const nowMs = Date.now();
    const todayIso = new Date(nowMs).toISOString();
    const stale35MinAgo = nowMs - 35 * 60 * 1000;
    const formatLocalDay = ms => {
        const d = new Date(ms);
        return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    };

    const elements = {
        'priority-alerts': { innerHTML: '' },
        'notif-list-container': { innerHTML: '' },
        'notif-badge': { innerText: '', classList: { add() {}, remove() {} } },
        'notif-count-text': { innerText: '' }
    };

    const trips = [
        {
            id: 'TRIP_CKK_1',
            branchId: 'cikokol',
            taskType: 'barang',
            status: 'in_progress',
            courierId: 'ckk_kurir_barang',
            courierName: 'Budi Cikokol',
            date: todayIso,
            destinations: [{ stopIndex: 1, locationName: 'Toko Tangcity', status: 'pending_approval', pendingReason: 'Toko Tutup', pendingAt: todayIso }]
        },
        {
            id: 'TRIP_PM_LEAK',
            branchId: 'pasar_minggu',
            taskType: 'barang',
            status: 'in_progress',
            courierId: 'pm_kurir_barang',
            courierName: 'Gunawan PM',
            date: todayIso,
            destinations: [{ stopIndex: 1, locationName: 'Toko Pasming', status: 'pending_approval', pendingReason: 'Tutup PM', pendingAt: todayIso }]
        }
    ];

    const ctx = vm.createContext({
        window: { PasarMingguScope },
        document: { getElementById: id => elements[id] || null },
        console,
        Date,
        Set,
        setInterval: () => 0,
        currentUserRole: 'admin_cikokol',
        currentUserBranchId: 'cikokol',
        currentUserUid: 'ekWW9ot1p7Rj7YcNIHnXUz2jMH92',
        currentUserEmail: 'admincikokol@gmail.com',
        allCurrentTrips: trips,
        currentOnlineCouriers: {
            ckk_kurir_barang: { lat: -6.1932, lng: 106.6383, lastUpdated: stale35MinAgo },
            pm_kurir_barang: { lat: -6.2845, lng: 106.8442, lastUpdated: stale35MinAgo }
        },
        registeredUsers: {
            ckk_kurir_barang: 'Budi Cikokol',
            pm_kurir_barang: 'Gunawan PM'
        },
        registeredUsersObjects: {
            ckk_kurir_barang: { name: 'Budi Cikokol', role: 'kurir', courierType: 'barang', vehicleType: 'motor', branchId: 'cikokol' },
            pm_kurir_barang: { name: 'Gunawan PM', role: 'kurir', courierType: 'barang', vehicleType: 'motor', branchId: 'pasar_minggu' }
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
        getCurrentUserEmail: () => ctx.currentUserEmail,
        getCourierDisplayName: id => ctx.registeredUsers[id] || '',
        getCourierVehicleType: () => 'motor',
        getLocalTodayDateString: () => formatLocalDay(nowMs),
        showToast() {}
    });

    vm.runInContext([
        sliceAppJs(appJs, 'function isPasarMingguAdmin(', 'function escapeCourierText('),
        sliceAppJs(appJs, 'function escapeCourierText(', 'function syncDynamicFirebaseCouriers('),
        sliceAppJs(appJs, 'function normalizeAppBranchId(', 'function switchBranchFilter('),
        sliceAppJs(appJs, 'let currentActiveAlertDay =', 'function toggleSidebar(')
    ].join('\n'), ctx);

    ctx.updateDynamicAlerts();
    assert.ok(elements['priority-alerts'].innerHTML.includes('Budi Cikokol'));
    assert.ok(elements['priority-alerts'].innerHTML.includes('Toko Tangcity'));
    assert.ok(elements['priority-alerts'].innerHTML.includes('Diam &gt; 30 Menit'));
    assert.ok(!elements['priority-alerts'].innerHTML.includes('Gunawan PM'));
    assert.ok(!elements['priority-alerts'].innerHTML.includes('Toko Pasming'));
});

test('kurir.html keeps Cikokol pending report assigned (Option A) instead of dropping into hidden pool', async () => {
    const html = fs.readFileSync(path.join(ROOT, 'kurir.html'), 'utf8');
    assert.ok(html.includes("(t.originBranch === 'cikokol' || t.branchId === 'cikokol') ? 'Wellen Cikokol'"));

    const tripDoc = {
        id: 'TRIP_CKK_PENDING_1',
        tripId: 'TRIP_CKK_PENDING_1',
        branchId: 'cikokol',
        taskType: 'barang',
        status: 'in_progress',
        courierId: 'ckk_kurir_1',
        courierName: 'Budi Cikokol',
        destinations: [
            { deliveryId: 'del-ckk-1', stopIndex: 1, locationName: 'Toko Tangcity', address: 'Jl. Cikokol', status: 'in_progress' }
        ]
    };
    const target = {
        id: 'TRIP_CKK_PENDING_1_STOP_0',
        rootTripId: 'TRIP_CKK_PENDING_1',
        deliveryId: 'del-ckk-1',
        stopIndex: 1,
        noSJ: '#SJ-CKK-1',
        branchId: 'cikokol',
        status: 'in-transit'
    };
    let updatedPayload = null;
    let createdRequeue = false;
    const fields = {
        'pending-reason-input': { value: 'Toko / Klien Tutup' },
        'pending-note-input': { value: 'Tutup siang' }
    };
    const ctx = vm.createContext({
        window: {},
        currentPendingTripId: target.id,
        currentPendingPhoto: '',
        currentCourier: { uid: 'ckk_kurir_1', branchId: 'cikokol' },
        masterShipments: [target],
        DeliveryIdentity,
        firestoreDb: {
            collection: () => ({ doc: docId => ({ id: docId }) }),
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
        showToast() {},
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
    assert.equal(updatedPayload.courierId, 'ckk_kurir_1');
    assert.equal(updatedPayload.status, 'in_progress');
    assert.equal(updatedPayload.destinations[0].status, 'pending_approval');
});

test('database.rules.json includes Admin Cikokol UID, 3 Cikokol courier UIDs, and mirrors match root files', () => {
    const rules = JSON.parse(fs.readFileSync(path.join(ROOT, 'database.rules.json'), 'utf8'));
    for (const uid of [
        'ekWW9ot1p7Rj7YcNIHnXUz2jMH92',
        'VMYFPqygNbQr59w0C6oTjn1m62M2',
        'nPgv1SG689exJHC9EHxhmzzmtIx2',
        '7RMaTApPjWTPVKpSToYtWARQeor2'
    ]) {
        assert.ok(rules.rules['.read'].includes(`auth.uid === '${uid}'`), `Missing ${uid} in .read`);
        assert.ok(rules.rules['$node']['.write'].includes(`auth.uid === '${uid}'`), `Missing ${uid} in $node/.write`);
    }

    for (const rel of ['js/pasar_minggu_scope.js', 'js/app.js', 'js/courier_audit.js', 'index.html', 'kurir.html']) {
        const rootContent = fs.readFileSync(path.join(ROOT, rel), 'utf8');
        const publicContent = fs.readFileSync(path.join(ROOT, 'public', rel), 'utf8');
        const assetsContent = fs.readFileSync(path.join(ROOT, 'app/src/main/assets', rel), 'utf8');
        assert.equal(publicContent, rootContent, `public/${rel} out of sync with ${rel}`);
        assert.equal(assetsContent, rootContent, `app/src/main/assets/${rel} out of sync with ${rel}`);
    }
});

test('MASTER_COURIERS and kurir.html register Faturahman, Adit Prasetyo, and Danang under Cabang Cikokol (kurir barang motor)', () => {
    const appJs = fs.readFileSync(path.join(ROOT, 'js/app.js'), 'utf8');
    const expectedCouriers = [
        { uid: 'VMYFPqygNbQr59w0C6oTjn1m62M2', name: 'Faturahman' },
        { uid: 'nPgv1SG689exJHC9EHxhmzzmtIx2', name: 'Adit Prasetyo' },
        { uid: '7RMaTApPjWTPVKpSToYtWARQeor2', name: 'Danang' }
    ];

    const appCtx = vm.createContext({
        window: { PasarMingguScope },
        document: { getElementById: () => null },
        currentUserRole: 'admin_cikokol',
        currentUserBranchId: 'cikokol',
        currentUserUid: 'ekWW9ot1p7Rj7YcNIHnXUz2jMH92',
        currentUserEmail: 'admincikokol@gmail.com',
        isKawanLamaUser: () => false,
        isPurchasingUser: () => false,
        getCurrentUserEmail: () => appCtx.currentUserEmail,
        registeredUsers: {},
        registeredUsersObjects: {}
    });
    vm.runInContext([
        sliceAppJs(appJs, 'const MASTER_COURIERS = [', 'function escapeCourierText('),
        sliceAppJs(appJs, 'function canManageShipments(', 'function switchBranchFilter(')
    ].join('\n'), appCtx);

    for (const exp of expectedCouriers) {
        const entry = appCtx.window.MASTER_COURIERS.find(c => c.defaultUid === exp.uid);
        assert.ok(entry, `Missing ${exp.name} (${exp.uid}) in MASTER_COURIERS`);
        assert.equal(entry.displayName, exp.name);
        assert.equal(entry.branchId, 'cikokol');
        assert.equal(entry.courierType, 'barang');
        assert.equal(entry.vehicleType, 'motor');
        assert.equal(entry.role, 'kurir');
        assert.equal(appCtx.isCourierInActiveBranch(exp.uid), true, `Admin Cikokol must see ${exp.name}`);
    }

    // Admin Pasar Minggu must NOT see the 3 Cikokol couriers
    appCtx.currentUserRole = 'admin_pasar_minggu';
    appCtx.currentUserBranchId = 'pasar_minggu';
    appCtx.currentUserUid = 'KfvI7Hg7FBaZnmSNO5MSv6eTEJr2';
    appCtx.currentUserEmail = 'adminpasming@gmail.com';
    for (const exp of expectedCouriers) {
        assert.equal(appCtx.isCourierInActiveBranch(exp.uid), false, `Admin Pasar Minggu must NOT see ${exp.name}`);
    }

    // kurir.html resolveCourierProfile resolves all 3 by UID with branchId: cikokol
    const kurirHtml = fs.readFileSync(path.join(ROOT, 'kurir.html'), 'utf8');
    const kCtx = vm.createContext({ window: {} });
    vm.runInContext([
        kurirHtml.slice(kurirHtml.indexOf('    const MASTER_COURIERS_LIST = ['), kurirHtml.indexOf('    const COMPANY_FLEET_VEHICLES')),
        kurirHtml.slice(kurirHtml.indexOf('    function resolveCourierProfile('), kurirHtml.indexOf('    function getNormalizedAvatarUrl('))
    ].join('\n'), kCtx);

    for (const exp of expectedCouriers) {
        const prof = kCtx.resolveCourierProfile(`${exp.name.toLowerCase().replace(/\s+/g, '')}@gmail.com`, exp.uid);
        assert.equal(prof.uid, exp.uid);
        assert.equal(prof.name, exp.name);
        assert.equal(prof.branchId, 'cikokol');
        assert.equal(prof.courierType, 'barang');
        assert.equal(prof.vehicleType, 'motor');
    }
});

test('Daily Courier Audit shows Total KM column and computes totalKm strictly for Admin Cikokol', () => {
    const auditJs = fs.readFileSync(path.join(ROOT, 'js/courier_audit.js'), 'utf8');
    const thead = { innerHTML: '' };
    const tbody = { innerHTML: '' };
    const elements = {
        'audit-start-date': { value: '2026-12-22' },
        'audit-end-date': { value: '2026-12-22' },
        'audit-vehicle-filter': { value: 'all' },
        'audit-task-type-filter': { value: 'all' },
        'audit-courier-select': { value: '' },
        'courier-audit-table-body': tbody
    };

    const todayMs = new Date('2026-12-22T08:00:00').getTime();
    const doneMs = new Date('2026-12-22T10:30:00').getTime();

    const makeCtx = (isCikokol) => {
        const ctx = vm.createContext({
            window: { PasarMingguScope },
            document: {
                addEventListener: () => {},
                getElementById: (id) => elements[id] || null,
                querySelector: (sel) => (sel === '#view-courier-audit table thead' ? thead : null)
            },
            console,
            Date,
            Math,
            Array,
            Object,
            String,
            Number,
            isNaN,
            parseInt,
            parseFloat,
            Infinity,
            activeBranch: isCikokol ? 'cikokol' : 'pasar_minggu',
            isCikokolAdmin: () => isCikokol,
            getEffectiveActiveBranch: () => (isCikokol ? 'cikokol' : 'pasar_minggu'),
            isTripInActiveBranch: () => true,
            isCourierInActiveBranch: () => true,
            isTripInDateRange: () => true,
            registeredUsers: { ckk_1: 'Faturahman' },
            normalizeCourierIdentity: (id, name) => ({ canonicalId: id, displayName: name, vehicleType: 'motor', role: 'kurir' }),
            extractDestinationPhotos: () => ({ allUrls: ['https://example.com/pod.jpg'] }),
            resolveDestinationRegion: () => 'Tangerang',
            calculateAccurateTripKM: (trip) => (trip.id === 'TRIP_1' ? 12.4 : 7.6),
            allCurrentTrips: [
                {
                    id: 'TRIP_1',
                    courierId: 'ckk_1',
                    branchId: 'cikokol',
                    vehicleType: 'motor',
                    date: todayMs,
                    assignedTime: todayMs,
                    destinations: [{ locationName: 'Toko A', status: 'done', completedTime: doneMs, latitude: -6.2, longitude: 106.64 }]
                },
                {
                    id: 'TRIP_2',
                    courierId: 'ckk_1',
                    branchId: 'cikokol',
                    vehicleType: 'motor',
                    date: todayMs,
                    assignedTime: todayMs,
                    destinations: [{ locationName: 'Toko B', status: 'done', completedTime: doneMs, latitude: -6.21, longitude: 106.65 }]
                }
            ]
        });
        vm.runInContext(auditJs, ctx);
        return ctx;
    };

    // 1. Cikokol Admin: totalKm computed, headers include Total KM (single & range), table renders km cell & colspan=9 when empty
    const ckkCtx = makeCtx(true);
    const result = ckkCtx.calculateCourierDailyAudit('2026-12-22', '2026-12-22');
    assert.equal(result.couriers.length, 1);
    assert.equal(result.couriers[0].totalKm, 20);

    ckkCtx.updateAuditTableHeaders(true);
    assert.ok(thead.innerHTML.includes('Total KM'), 'Single-day Cikokol header must include Total KM');
    ckkCtx.updateAuditTableHeaders(false);
    assert.ok(thead.innerHTML.includes('Total KM'), 'Multi-day Cikokol header must include Total KM');

    vm.runInContext('lastCourierAuditData = []', ckkCtx);
    ckkCtx.filterCourierAuditTable();
    assert.ok(tbody.innerHTML.includes('colspan="9"'), 'Empty Cikokol table must use colspan="9"');

    vm.runInContext('lastCourierAuditData = calculateCourierDailyAudit("2026-12-22", "2026-12-22").couriers', ckkCtx);
    ckkCtx.filterCourierAuditTable();
    assert.ok(tbody.innerHTML.includes('20.0 km'), 'Cikokol table row must display formatted total KM');

    // Fallback calculation when calculateAccurateTripKM is unavailable
    ckkCtx.calculateAccurateTripKM = undefined;
    const fallbackKm = ckkCtx.computeAuditTripKM({
        id: 'TRIP_FB',
        vehicleType: 'motor',
        destinations: [{ latitude: -6.20, longitude: 106.65 }]
    }, 'motor');
    assert.ok(fallbackKm > 0, 'Fallback Haversine calculation must return positive KM');

    // 2. Non-Cikokol Admin (Pasar Minggu): Total KM column omitted & empty colspan=8
    const pmCtx = makeCtx(false);
    pmCtx.updateAuditTableHeaders(true);
    assert.ok(!thead.innerHTML.includes('Total KM'), 'Single-day non-Cikokol header must omit Total KM');
    pmCtx.updateAuditTableHeaders(false);
    assert.ok(!thead.innerHTML.includes('Total KM'), 'Multi-day non-Cikokol header must omit Total KM');

    vm.runInContext('lastCourierAuditData = []', pmCtx);
    pmCtx.filterCourierAuditTable();
    assert.ok(tbody.innerHTML.includes('colspan="8"'), 'Empty non-Cikokol table must use colspan="8"');
});
