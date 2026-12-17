const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const PasarMingguScope = require('../js/pasar_minggu_scope.js');

const ROOT = path.resolve(__dirname, '..');

function formatLocalDay(ms) {
    const d = new Date(ms);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

test('evaluateStationaryCouriers triggers strictly after 30 minutes and resets when courier moves > 100m', () => {
    const baseTime = new Date(2026, 11, 17, 10, 0, 0, 0).getTime();
    const todayStr = formatLocalDay(baseTime);
    const courierId = 'courier_pm_1';

    // t = 0: initial ping (online, fresh)
    let res = PasarMingguScope.evaluateStationaryCouriers({
        onlineCouriers: {
            [courierId]: { lat: -6.2845, lng: 106.8442, lastUpdated: baseTime }
        },
        nowMs: baseTime,
        todayStr
    });
    assert.equal(res.alerts.length, 0);

    // t = 29m: still under 30m -> no alert
    res = PasarMingguScope.evaluateStationaryCouriers({
        onlineCouriers: {
            [courierId]: { lat: -6.2846, lng: 106.8443, lastUpdated: baseTime + 29 * 60 * 1000 }
        },
        trackerState: res.state,
        nowMs: baseTime + 29 * 60 * 1000,
        todayStr
    });
    assert.equal(res.alerts.length, 0);

    // t = 30m00s: exactly 30m (not > 30m) -> no alert
    res = PasarMingguScope.evaluateStationaryCouriers({
        onlineCouriers: {
            [courierId]: { lat: -6.2846, lng: 106.8443, lastUpdated: baseTime + 30 * 60 * 1000 }
        },
        trackerState: res.state,
        nowMs: baseTime + 30 * 60 * 1000,
        todayStr
    });
    assert.equal(res.alerts.length, 0);

    // t = 31m: > 30m within 100m -> 1 alert
    res = PasarMingguScope.evaluateStationaryCouriers({
        onlineCouriers: {
            [courierId]: { lat: -6.2846, lng: 106.8443, lastUpdated: baseTime + 31 * 60 * 1000 }
        },
        trackerState: res.state,
        nowMs: baseTime + 31 * 60 * 1000,
        todayStr
    });
    assert.equal(res.alerts.length, 1);
    assert.equal(res.alerts[0].courierId, courierId);
    assert.equal(res.alerts[0].durationMinutes, 31);
    assert.equal(res.alerts[0].durationLabel, '31 menit');

    // t = 32m: courier moves ~500m away -> anchor resets and alert clears
    res = PasarMingguScope.evaluateStationaryCouriers({
        onlineCouriers: {
            [courierId]: { lat: -6.2890, lng: 106.8443, lastUpdated: baseTime + 32 * 60 * 1000 }
        },
        trackerState: res.state,
        nowMs: baseTime + 32 * 60 * 1000,
        todayStr
    });
    assert.equal(res.alerts.length, 0);
});

test('evaluateStationaryCouriers handles active-trip minDistance=20m silence vs offline off-duty stale coordinates', () => {
    const baseTime = new Date(2026, 11, 17, 10, 0, 0, 0).getTime();
    const todayStr = formatLocalDay(baseTime);

    // 1. Active trip today, lastUpdated was 35 minutes ago (Android stopped sending pings because courier did not move >= 20m)
    const activeRes = PasarMingguScope.evaluateStationaryCouriers({
        onlineCouriers: {
            gunawan_uid: { lat: -6.2845, lng: 106.8442, lastUpdated: baseTime - 35 * 60 * 1000 }
        },
        activeTripCourierIds: new Set(['gunawan_uid']),
        nowMs: baseTime,
        todayStr
    });
    assert.equal(activeRes.alerts.length, 1);
    assert.equal(activeRes.alerts[0].durationMinutes, 35);
    assert.equal(activeRes.alerts[0].hasActiveTrip, true);

    // 2. No active trip today, lastUpdated was 35 minutes ago (courier is offline/off-duty) -> NO false alert
    const offlineRes = PasarMingguScope.evaluateStationaryCouriers({
        onlineCouriers: {
            gunawan_uid: { lat: -6.2845, lng: 106.8442, lastUpdated: baseTime - 35 * 60 * 1000 }
        },
        activeTripCourierIds: new Set(),
        nowMs: baseTime,
        todayStr
    });
    assert.equal(offlineRes.alerts.length, 0);

    // 3. No active trip today, but courier is actively online (fresh pings within 10m) at same location > 30m -> triggers alert
    let onlineRes = PasarMingguScope.evaluateStationaryCouriers({
        onlineCouriers: {
            gunawan_uid: { lat: -6.2845, lng: 106.8442, lastUpdated: baseTime }
        },
        activeTripCourierIds: new Set(),
        nowMs: baseTime,
        todayStr
    });
    assert.equal(onlineRes.alerts.length, 0);

    onlineRes = PasarMingguScope.evaluateStationaryCouriers({
        onlineCouriers: {
            gunawan_uid: { lat: -6.2845, lng: 106.8442, lastUpdated: baseTime + 35 * 60 * 1000 }
        },
        activeTripCourierIds: new Set(),
        trackerState: onlineRes.state,
        nowMs: baseTime + 35 * 60 * 1000,
        todayStr
    });
    assert.equal(onlineRes.alerts.length, 1);
    assert.equal(onlineRes.alerts[0].durationMinutes, 35);

    // 4. Day rollover resets tracker state
    const nextDayTime = baseTime + 24 * 60 * 60 * 1000;
    const nextDayRes = PasarMingguScope.evaluateStationaryCouriers({
        onlineCouriers: {
            gunawan_uid: { lat: -6.2845, lng: 106.8442, lastUpdated: nextDayTime }
        },
        activeTripCourierIds: new Set(),
        trackerState: onlineRes.state,
        nowMs: nextDayTime,
        todayStr: formatLocalDay(nextDayTime)
    });
    assert.equal(nextDayRes.alerts.length, 0);
});

test('Dashboard alerts & notification bell show stationary > 30m alerts ONLY for Pasar Minggu roles within their scope', () => {
    const appJs = fs.readFileSync(path.join(ROOT, 'js/app.js'), 'utf8');
    const slice = (startMarker, endMarker) => {
        const s = appJs.indexOf(startMarker);
        const e = appJs.indexOf(endMarker, s);
        assert.ok(s >= 0 && e > s, `Failed slicing ${startMarker}..${endMarker}`);
        return appJs.slice(s, e);
    };

    const nowMs = Date.now();
    const todayIso = new Date(nowMs).toISOString();
    const stale35MinAgo = nowMs - 35 * 60 * 1000;

    const elements = {
        'priority-alerts': { innerHTML: '' },
        'notif-list-container': { innerHTML: '' },
        'notif-badge': { innerText: '', classList: { add() {}, remove() {} } },
        'notif-count-text': { innerText: '' }
    };

    const trips = [
        {
            id: 'TRIP_PM_BARANG',
            branchId: 'pasar_minggu',
            taskType: 'barang',
            status: 'in_progress',
            courierId: 'pm_kurir_barang',
            courierName: 'Gunawan',
            date: todayIso,
            destinations: [{ stopIndex: 1, locationName: 'Toko Pasar Minggu A', status: 'in_progress' }]
        },
        {
            id: 'TRIP_PM_DRIVER',
            branchId: 'pasar_minggu',
            taskType: 'barang',
            status: 'in_progress',
            courierId: 'pm_driver_mobil',
            courierName: 'Ari Driver',
            date: todayIso,
            destinations: [{ stopIndex: 1, locationName: 'Gudang Kemang', status: 'arrived' }]
        },
        {
            id: 'TRIP_PM_FAKTUR',
            branchId: 'pasar_minggu',
            taskType: 'tukar_faktur',
            status: 'in_progress',
            courierId: 'pm_kurir_faktur',
            courierName: 'Faktur PM',
            date: todayIso,
            destinations: [{ stopIndex: 1, locationName: 'Kantor Pajak', status: 'in_progress' }]
        },
        {
            id: 'TRIP_PM_ATHORI',
            branchId: 'pasar_minggu',
            taskType: 'barang',
            status: 'in_progress',
            courierId: 'orS9eYipFvhkcaSSaPlEVSljHEP2',
            courierName: 'Athori',
            date: todayIso,
            destinations: [{ stopIndex: 1, locationName: 'Supplier Mampang', status: 'in_progress' }]
        },
        {
            id: 'TRIP_PUSAT',
            branchId: 'pusat',
            taskType: 'barang',
            status: 'in_progress',
            courierId: 'pusat_kurir',
            courierName: 'Ahmad Pusat',
            date: todayIso,
            destinations: [{ stopIndex: 1, locationName: 'Klien Pusat', status: 'in_progress' }]
        }
    ];

    const ctx = vm.createContext({
        window: { PasarMingguScope },
        document: { getElementById: id => elements[id] || null },
        console,
        Date,
        Set,
        setInterval: () => 0,
        currentUserRole: 'admin_pasar_minggu',
        currentUserBranchId: 'pasar_minggu',
        currentUserUid: '',
        allCurrentTrips: trips,
        currentOnlineCouriers: {
            pm_kurir_barang: { lat: -6.2845, lng: 106.8442, lastUpdated: stale35MinAgo },
            pm_driver_mobil: { lat: -6.2711, lng: 106.8211, lastUpdated: stale35MinAgo - 10 * 60 * 1000 },
            pm_kurir_faktur: { lat: -6.2600, lng: 106.8300, lastUpdated: stale35MinAgo },
            orS9eYipFvhkcaSSaPlEVSljHEP2: { lat: -6.2500, lng: 106.8250, lastUpdated: stale35MinAgo },
            pusat_kurir: { lat: -6.1932, lng: 106.6383, lastUpdated: stale35MinAgo }
        },
        registeredUsers: {
            pm_kurir_barang: 'Gunawan',
            pm_driver_mobil: 'Ari Driver',
            pm_kurir_faktur: 'Faktur PM',
            orS9eYipFvhkcaSSaPlEVSljHEP2: 'Athori',
            pusat_kurir: 'Ahmad Pusat'
        },
        registeredUsersObjects: {
            pm_kurir_barang: { name: 'Gunawan', role: 'kurir', courierType: 'barang', vehicleType: 'motor', branchId: 'pasar_minggu' },
            pm_driver_mobil: { name: 'Ari Driver', role: 'driver', courierType: 'barang', vehicleType: 'mobil', branchId: 'pasar_minggu' },
            pm_kurir_faktur: { name: 'Faktur PM', role: 'kurir_faktur', courierType: 'tukar_faktur', vehicleType: 'motor', branchId: 'pasar_minggu' },
            orS9eYipFvhkcaSSaPlEVSljHEP2: { name: 'Athori', role: 'kurir', courierType: 'barang', vehicleType: 'motor', branchId: 'pasar_minggu' },
            pusat_kurir: { name: 'Ahmad Pusat', role: 'kurir', courierType: 'barang', vehicleType: 'motor', branchId: 'pusat' }
        },
        MASTER_COURIERS: [],
        deletedCourierUids: new Set(),
        notificationItems: [],
        lastNotifCount: 0,
        isNotificationRead: false,
        getScopedTrips: list => list,
        isKawanLamaUser: () => false,
        isPurchasingUser: (r, u) => {
            const roleArg = typeof r !== 'undefined' ? r : ctx.currentUserRole;
            const uidArg = typeof u !== 'undefined' ? u : ctx.currentUserUid;
            return PasarMingguScope.isPurchasingRole(roleArg, uidArg);
        },
        isAthoriIdentity: (cid, obj) => PasarMingguScope.isAthoriCourier(cid, obj),
        canManageShipments: () => true,
        getCourierDisplayName: id => ctx.registeredUsers[id] || '',
        getCourierVehicleType: id => ctx.registeredUsersObjects[id]?.vehicleType || 'motor',
        getLocalTodayDateString: () => formatLocalDay(Date.now()),
        showToast() {}
    });

    const code = [
        slice('function isPasarMingguAdmin(', 'function escapeCourierText('),
        slice('function escapeCourierText(', 'function syncDynamicFirebaseCouriers('),
        slice('function normalizeAppBranchId(', 'function switchBranchFilter('),
        slice('let currentActiveAlertDay =', 'function toggleSidebar(')
    ].join('\n');
    vm.runInContext(code, ctx);

    // 1. admin_pasar_minggu sees Pasar Minggu couriers & driver, NOT Pusat courier
    ctx.updateDynamicAlerts();
    assert.ok(elements['priority-alerts'].innerHTML.includes('Gunawan'));
    assert.ok(elements['priority-alerts'].innerHTML.includes('Ari Driver'));
    assert.ok(elements['priority-alerts'].innerHTML.includes('Driver'));
    assert.ok(elements['priority-alerts'].innerHTML.includes('Faktur PM'));
    assert.ok(!elements['priority-alerts'].innerHTML.includes('Ahmad Pusat'));
    assert.ok(elements['notif-list-container'].innerHTML.includes('Diam > 30 Menit: Gunawan'));
    assert.ok(!elements['notif-list-container'].innerHTML.includes('Ahmad Pusat'));

    // 2. admin_pasar_minggu_barang sees barang couriers/drivers, NOT tukar_faktur
    ctx.currentUserRole = 'admin_pasar_minggu_barang';
    ctx.updateDynamicAlerts();
    assert.ok(elements['priority-alerts'].innerHTML.includes('Gunawan'));
    assert.ok(elements['priority-alerts'].innerHTML.includes('Ari Driver'));
    assert.ok(!elements['priority-alerts'].innerHTML.includes('Faktur PM'));

    // 3. admin_pasar_minggu_faktur sees only tukar_faktur courier
    ctx.currentUserRole = 'admin_pasar_minggu_faktur';
    ctx.updateDynamicAlerts();
    assert.ok(elements['priority-alerts'].innerHTML.includes('Faktur PM'));
    assert.ok(!elements['priority-alerts'].innerHTML.includes('Gunawan'));

    // 4. purchasing sees only Athori
    ctx.currentUserRole = 'purchasing';
    ctx.updateDynamicAlerts();
    assert.ok(elements['priority-alerts'].innerHTML.includes('Athori'));
    assert.ok(!elements['priority-alerts'].innerHTML.includes('Gunawan'));
    assert.ok(!elements['priority-alerts'].innerHTML.includes('Faktur PM'));

    // 5. Non-Pasar Minggu roles NEVER see stationary alerts even if branch filter is pasar_minggu
    for (const [role, branch] of [['super_admin', 'pusat'], ['branch_admin', 'cikokol'], ['branch_admin', 'pusat'], ['kawan_lama', 'pusat']]) {
        ctx.currentUserRole = role;
        ctx.currentUserBranchId = branch;
        ctx.updateDynamicAlerts();
        assert.ok(!elements['priority-alerts'].innerHTML.includes('Diam &gt; 30 Menit'), `${role} (${branch}) must not see stationary alerts`);
        assert.ok(!elements['notif-list-container'].innerHTML.includes('Diam > 30 Menit'), `${role} (${branch}) must not see stationary notif`);
    }

    // 6. Dismiss single & clear all stationary alerts
    ctx.currentUserRole = 'admin_pasar_minggu';
    ctx.currentUserBranchId = 'pasar_minggu';
    ctx.updateDynamicAlerts();
    const gunawanAlert = ctx.getPasarMingguStationaryAlerts().find(a => a.courierId === 'pm_kurir_barang');
    assert.ok(gunawanAlert);
    ctx.dismissSingleAlert(gunawanAlert.alertId);
    assert.ok(!elements['priority-alerts'].innerHTML.includes('Gunawan'));
    assert.ok(elements['priority-alerts'].innerHTML.includes('Ari Driver'));

    ctx.clearAllPriorityAlerts();
    assert.ok(!elements['priority-alerts'].innerHTML.includes('Ari Driver'));
});

test('public/ and app/src/main/assets/ mirrors match root files', () => {
    for (const rel of ['js/pasar_minggu_scope.js', 'js/app.js', 'index.html']) {
        const rootContent = fs.readFileSync(path.join(ROOT, rel), 'utf8');
        const publicContent = fs.readFileSync(path.join(ROOT, 'public', rel), 'utf8');
        const assetsContent = fs.readFileSync(path.join(ROOT, 'app/src/main/assets', rel), 'utf8');
        assert.equal(publicContent, rootContent, `public/${rel} out of sync with ${rel}`);
        assert.equal(assetsContent, rootContent, `app/src/main/assets/${rel} out of sync with ${rel}`);
    }
});
