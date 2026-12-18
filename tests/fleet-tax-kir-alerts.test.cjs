const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const PasarMingguScope = require('../js/pasar_minggu_scope.js');

const ROOT = path.resolve(__dirname, '..');

function sliceAppJs(appJs, startMarker, endMarker) {
    const s = appJs.indexOf(startMarker);
    const e = appJs.indexOf(endMarker, s);
    assert.ok(s >= 0 && e > s, `Failed slicing ${startMarker}..${endMarker}`);
    return appJs.slice(s, e);
}

function createFleetAndAlertHarness({
    role = 'super_admin',
    email = 'superadmin@wellenprint.com',
    branchId = 'pusat',
    vehicles = [],
    initialDay = '2026-12-18'
} = {}) {
    const storage = new Map();
    const storageKey = email.toLowerCase() === 'adminpasming@gmail.com'
        ? 'wtrack_fleet_vehicles_pasar_minggu_v1'
        : 'wtrack_fleet_vehicles_v6';
    storage.set(storageKey, JSON.stringify(vehicles));

    const fields = new Map();
    const field = id => {
        if (!fields.has(id)) {
            fields.set(id, {
                value: '',
                innerText: '',
                innerHTML: '',
                style: {
                    setProperty(prop, val) { this[prop] = val; },
                    removeProperty(prop) { delete this[prop]; }
                },
                attributes: {},
                classList: { add() {}, remove() {}, toggle() {} },
                options: [{ value: 'agung', text: 'Agung' }],
                selectedIndex: 0,
                setAttribute(k, v) { this.attributes[k] = v; },
                removeAttribute(k) { delete this.attributes[k]; }
            });
        }
        return fields.get(id);
    };
    field('view-fleet-inventory').querySelectorAll = () => [];
    field('fleet-filter-type').value = 'all';
    field('fleet-filter-status').value = 'all';
    field('fleet-filter-type').options = ['all', 'granmax', 'truck_box', 'pickup_l300', 'pickup', 'l300'].map(value => ({ value }));

    let activeDay = initialDay;
    const sharedWindow = {
        PasarMingguScope,
        currentUserRole: role,
        currentUserEmail: email,
        currentUserBranchId: branchId,
        currentUserUid: '',
        getCurrentUserEmail: () => sharedWindow.currentUserEmail
    };

    const fleetCtx = vm.createContext({
        window: sharedWindow,
        console: { log() {}, warn() {}, error() {} },
        document: {
            getElementById: field,
            addEventListener() {},
            createElement: () => ({ className: '', style: {}, innerHTML: '', remove() {} }),
            body: { appendChild() {} }
        },
        localStorage: {
            getItem: k => storage.get(k),
            setItem: (k, v) => storage.set(k, v),
            removeItem: k => storage.delete(k)
        },
        bootstrap: {
            Modal: Object.assign(
                function Modal() { return { show() {}, hide() {} }; },
                { getInstance: () => ({ hide() {} }), getOrCreateInstance: () => ({ show() {} }) }
            )
        },
        alert: msg => { throw new Error(`Unexpected alert: ${msg}`); },
        confirm: () => true,
        setTimeout: () => 0
    });
    vm.runInContext(fs.readFileSync(path.join(ROOT, 'js/fleet_vehicles.js'), 'utf8'), fleetCtx);

    const appJs = fs.readFileSync(path.join(ROOT, 'js/app.js'), 'utf8');
    const appCtx = vm.createContext({
        window: sharedWindow,
        document: { getElementById: field },
        console: { log() {}, warn() {}, error() {} },
        Date,
        Set,
        setInterval: () => 0,
        setTimeout: fn => { fn(); return 0; },
        currentUserRole: role,
        currentUserEmail: email,
        currentUserBranchId: branchId,
        currentUserUid: '',
        allCurrentTrips: [],
        currentOnlineCouriers: {},
        registeredUsers: {},
        registeredUsersObjects: {},
        MASTER_COURIERS: [],
        deletedCourierUids: new Set(),
        notificationItems: [],
        lastNotifCount: 0,
        isNotificationRead: false,
        getScopedTrips: list => list,
        isKawanLamaUser: () => false,
        isPurchasingUser: () => false,
        canManageShipments: () => true,
        getCurrentUserEmail: () => appCtx.currentUserEmail,
        getLocalTodayDateString: () => activeDay,
        showToast() {}
    });

    vm.runInContext([
        sliceAppJs(appJs, 'function canAccessFleetInventory(', 'window.setCurrentUserRole ='),
        sliceAppJs(appJs, 'function isPasarMingguAdmin(', 'function escapeCourierText('),
        sliceAppJs(appJs, 'function escapeCourierText(', 'function syncDynamicFirebaseCouriers('),
        sliceAppJs(appJs, 'function normalizeAppBranchId(', 'function switchBranchFilter('),
        sliceAppJs(appJs, 'let currentActiveAlertDay =', 'function toggleSidebar(')
    ].join('\n'), appCtx);

    // Bridge FleetModule date evaluation to simulated activeDay during day-rollover tests
    const origGetDue = sharedWindow.fleetModule.getDueTaxAndKirAlerts;
    sharedWindow.fleetModule.getDueTaxAndKirAlerts = nowOverride => origGetDue(nowOverride || new Date(`${activeDay}T09:00:00`));

    return {
        fleetApi: sharedWindow.fleetModule,
        appCtx,
        sharedWindow,
        field,
        storage,
        setDay(nextDay) {
            activeDay = nextDay;
        },
        setUser({ role: nextRole, email: nextEmail, branchId: nextBranch }) {
            appCtx.currentUserRole = nextRole;
            appCtx.currentUserEmail = nextEmail;
            appCtx.currentUserBranchId = nextBranch;
            sharedWindow.currentUserRole = nextRole;
            sharedWindow.currentUserEmail = nextEmail;
            sharedWindow.currentUserBranchId = nextBranch;
        }
    };
}

test('Login page removes MASUK MODE DEMO / LOCALHOST button and guards loginAsLocalDemoAdmin outside local sandbox', () => {
    for (const rel of ['index.html', 'public/index.html', 'app/src/main/assets/index.html']) {
        const html = fs.readFileSync(path.join(ROOT, rel), 'utf8');
        assert.equal(html.includes('MASUK MODE DEMO / LOCALHOST'), false, `${rel} still contains demo localhost button`);
        assert.equal(html.includes('onclick="loginAsLocalDemoAdmin()"'), false, `${rel} still binds onclick to loginAsLocalDemoAdmin`);
        assert.ok(html.includes('if (!window.WTRACK_LOCAL_SANDBOX) return;'), `${rel} missing sandbox guard on loginAsLocalDemoAdmin`);
    }

    const appJs = fs.readFileSync(path.join(ROOT, 'js/app.js'), 'utf8');
    const fnCode = sliceAppJs(appJs, 'function loginAsLocalDemoAdmin()', 'let adminAuthUnsubscribe =');
    const loginEl = { style: { setProperty(k, v) { this[k] = v; } } };
    const ctx = vm.createContext({
        window: { WTRACK_LOCAL_SANDBOX: false },
        document: { getElementById: id => id === 'login-screen' ? loginEl : null },
        currentUserRole: '',
        currentUserBranchId: '',
        currentUserEmail: '',
        currentUserUid: '',
        getRoleAvatarUrl: () => '',
        applyRoleAccessControl() {}
    });
    vm.runInContext(fnCode, ctx);
    ctx.loginAsLocalDemoAdmin();
    assert.equal(ctx.currentUserRole, '', 'loginAsLocalDemoAdmin must be a no-op outside WTRACK_LOCAL_SANDBOX');

    ctx.window.WTRACK_LOCAL_SANDBOX = true;
    ctx.loginAsLocalDemoAdmin();
    assert.equal(ctx.currentUserRole, 'super_admin', 'loginAsLocalDemoAdmin must still work when WTRACK_LOCAL_SANDBOX is true');
});

test('Fleet Pajak & KIR alerts trigger strictly at H-7..overdue, repeat daily after dismiss, and clear immediately once updated in Fleet Inventory', () => {
    const vehicles = [
        {
            id: 'FLT-H8-SAFE',
            plate_number: 'B 8888 SAFE',
            vehicle_category: 'granmax',
            assigned_person_name: 'Agung',
            tax_due_date: '2026-12-26', // H-8 on 2026-12-18 -> must NOT alert
            kir_due_date: null,         // Bebas KIR -> must NOT alert
            service_due_date: '2026-12-19', // Servis due soon, but Pajak/KIR alert only checks Pajak & KIR
            service_details: 'Oli',
            service_history: []
        },
        {
            id: 'FLT-H7-TAX',
            plate_number: 'B 7777 TAX',
            vehicle_category: 'granmax',
            assigned_person_name: 'Soleh',
            tax_due_date: '2026-12-25', // H-7 on 2026-12-18 -> MUST alert
            kir_due_date: '2027-06-01',
            service_due_date: '2027-06-01',
            service_details: 'Oli',
            service_history: []
        },
        {
            id: 'FLT-OVERDUE-KIR',
            plate_number: 'B 1111 KIR',
            vehicle_category: 'truck_box',
            assigned_person_name: 'Iwan',
            tax_due_date: '2027-06-01',
            kir_due_date: '2026-12-13', // Lewat 5 hari on 2026-12-18 -> MUST alert
            service_due_date: '2027-06-01',
            service_details: 'Rem',
            service_history: []
        }
    ];

    const h = createFleetAndAlertHarness({
        role: 'super_admin',
        email: 'superadmin@wellenprint.com',
        branchId: 'pusat',
        vehicles,
        initialDay: '2026-12-18'
    });

    // Day 1 (2026-12-18): H-7 Tax & Overdue KIR alert; H-8 Safe does NOT alert
    h.appCtx.updateDynamicAlerts();
    h.fleetApi.renderFleetInventoryView();

    const alertsDay1 = h.appCtx.getFleetTaxKirAlerts();
    assert.equal(alertsDay1.length, 2);
    assert.equal(alertsDay1[0].plateNumber, 'B 1111 KIR');
    assert.equal(alertsDay1[0].isOverdue, true);
    assert.equal(alertsDay1[1].plateNumber, 'B 7777 TAX');
    assert.equal(alertsDay1[1].isOverdue, false);
    assert.equal(alertsDay1.some(a => a.plateNumber === 'B 8888 SAFE'), false);

    assert.ok(h.field('priority-alerts').innerHTML.includes('B 7777 TAX'));
    assert.ok(h.field('priority-alerts').innerHTML.includes('B 1111 KIR'));
    assert.ok(!h.field('priority-alerts').innerHTML.includes('B 8888 SAFE'));
    assert.ok(h.field('notif-list-container').innerHTML.includes('B 7777 TAX'));
    assert.ok(h.field('notif-list-container').innerHTML.includes('B 1111 KIR'));
    assert.equal(h.field('fleet-tax-kir-alert-banner').style.display, 'block');
    assert.ok(h.field('fleet-tax-kir-alert-banner').innerHTML.includes('B 7777 TAX'));
    assert.ok(h.field('fleet-tax-kir-alert-banner').innerHTML.includes('B 1111 KIR'));

    // Dismissing on Day 1 snoozes for Day 1 only
    h.appCtx.clearAllPriorityAlerts();
    assert.ok(!h.field('priority-alerts').innerHTML.includes('B 7777 TAX'));

    // Day 2 (2026-12-19): alert MUST reappear automatically (and now B 8888 SAFE hits H-7 too!)
    h.setDay('2026-12-19');
    h.appCtx.checkDayRollover();
    assert.ok(h.field('priority-alerts').innerHTML.includes('B 7777 TAX'));
    assert.ok(h.field('priority-alerts').innerHTML.includes('B 1111 KIR'));
    assert.ok(h.field('priority-alerts').innerHTML.includes('B 8888 SAFE'));
    assert.ok(h.field('notif-list-container').innerHTML.includes('B 7777 TAX'));

    // Update B 7777 TAX tax_due_date to next year via saveFleetVehicle -> alert clears immediately for B 7777 TAX
    h.fleetApi.openEditFleetModal('FLT-H7-TAX');
    h.field('fleet-input-tax').value = '2027-12-25';
    h.fleetApi.saveFleetVehicle();

    assert.ok(!h.field('priority-alerts').innerHTML.includes('B 7777 TAX'));
    assert.ok(!h.field('notif-list-container').innerHTML.includes('B 7777 TAX'));
    assert.ok(!h.field('fleet-tax-kir-alert-banner').innerHTML.includes('B 7777 TAX'));
    // Unrenewed KIR vehicle MUST STILL alert
    assert.ok(h.field('priority-alerts').innerHTML.includes('B 1111 KIR'));
});

test('Fleet Pajak & KIR alerts are restricted to Fleet Inventory admins (Super Admin & adminpasming@gmail.com) and hidden from Cikokol / non-fleet roles', () => {
    const pmVehicle = {
        id: 'FLT-PM-1',
        plate_number: 'B 2026 PM',
        vehicle_category: 'granmax',
        assigned_person_name: 'Ari Hermansyah',
        tax_due_date: '2026-12-20', // H-2
        kir_due_date: '2026-12-22', // H-4
        service_due_date: '2027-06-01',
        service_details: 'Oli',
        service_history: []
    };

    const h = createFleetAndAlertHarness({
        role: 'admin_pasar_minggu',
        email: 'adminpasming@gmail.com',
        branchId: 'pasar_minggu',
        vehicles: [pmVehicle],
        initialDay: '2026-12-18'
    });

    h.appCtx.updateDynamicAlerts();
    assert.ok(h.field('priority-alerts').innerHTML.includes('B 2026 PM'));

    for (const [role, email, branchId] of [
        ['admin_cikokol', 'admincikokol@gmail.com', 'cikokol'],
        ['admin_pasar_minggu_barang', 'adminlogistic@gmail.com', 'pasar_minggu'],
        ['admin_pasar_minggu_faktur', 'adminfinance@gmail.com', 'pasar_minggu'],
        ['kawan_lama', 'klg@wellenprint.com', 'pusat'],
        ['sales_admin', 'sales@wellenprint.com', 'pusat']
    ]) {
        h.setUser({ role, email, branchId });
        h.appCtx.updateDynamicAlerts();
        assert.equal(h.appCtx.getFleetTaxKirAlerts().length, 0, `${role} (${email}) must not receive fleet alerts`);
        assert.ok(!h.field('priority-alerts').innerHTML.includes('B 2026 PM'), `${role} must not render fleet alert card`);
    }
});

test('public/ and app/src/main/assets/ mirrors match root files for index.html, js/app.js, and js/fleet_vehicles.js', () => {
    for (const rel of ['index.html', 'js/app.js', 'js/fleet_vehicles.js']) {
        const rootContent = fs.readFileSync(path.join(ROOT, rel), 'utf8');
        const publicContent = fs.readFileSync(path.join(ROOT, 'public', rel), 'utf8');
        const assetsContent = fs.readFileSync(path.join(ROOT, 'app/src/main/assets', rel), 'utf8');
        assert.equal(publicContent, rootContent, `public/${rel} out of sync with ${rel}`);
        assert.equal(assetsContent, rootContent, `app/src/main/assets/${rel} out of sync with ${rel}`);
    }
});
