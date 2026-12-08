const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const KawanLamaScope = require('../js/kawan_lama_scope.js');

test('isKawanLamaRole recognizes kawan_lama and aliases while rejecting other roles', () => {
    for (const role of ['kawan_lama', 'KAWAN_LAMA', 'kawanlama', 'kawan_lama_group', 'kawan_lama_grup', 'klg', 'client_kawan_lama', 'viewer_kawan_lama']) {
        assert.equal(KawanLamaScope.isKawanLamaRole(role), true, `Expected ${role} to be recognized`);
    }
    for (const role of ['super_admin', 'admin_logistik', 'admin_dm2', 'branch_admin', 'sales_admin', 'courier', '']) {
        assert.equal(KawanLamaScope.isKawanLamaRole(role), false, `Expected ${role} not to be recognized`);
    }
});

test('matchesKawanLamaText matches all 6 Kawan Lama Group pillars and avoids false positives', () => {
    const positives = [
        'PT Kawan Lama Sejahtera',
        'Kawan Lama Solution Cikarang',
        'PT Krisbow Indonesia',
        'Sensorindo Jakarta',
        'KAESER Compressors Indonesia',
        'Depo Teknik Bekasi',
        'PT Aspirasi Hidup Indonesia Tbk',
        'AZKO Margo City Mall Depok',
        'PT Ace Hardware Indonesia',
        'ACE Express Gandaria',
        'PT Home Center Indonesia',
        'Informa Living World Alam Sutera',
        'Toys Kingdom PIM',
        'PT Toys Games Indonesia',
        'Pet Kingdom BSD',
        'Selma Depok',
        'Home Galleria Kemang',
        'ATARU Grand Indonesia',
        'Pendopo Living World',
        'Eye Soul Optical',
        'NEKA Store Tangerang',
        'PT Foods Beverages Indonesia',
        'F&B ID Head Office',
        'Chatime Indonesia',
        'Cupbop Mall Taman Anggrek',
        'Gindaco',
        'Go! Go! CURRY',
        'Gouter Bakery',
        'M Stand Coffee',
        'Living World Kota Wisata',
        'Living Plaza Jababeka',
        'Anumana Hotel',
        'PT Retail Estate Solution',
        'Ruparupa.com',
        'PT Omni Digitama Internusa',
        'Danakini Finance'
    ];
    for (const text of positives) {
        assert.equal(KawanLamaScope.matchesKawanLamaText(text), true, `Expected match for: ${text}`);
    }

    const negatives = [
        'PT Bank Central Asia Tbk',
        'Toko Informasi Jaya',
        'Cafe Terrace Kemang',
        'Aneka Printing',
        'Provinsi Aceh Darussalam',
        'PT Maju Mundur Sejahtera',
        'Wellen Print Jakarta',
        'Indomaret Point'
    ];
    for (const text of negatives) {
        assert.equal(KawanLamaScope.matchesKawanLamaText(text), false, `Expected no match for: ${text}`);
    }
});

test('filterTripsForRole scopes multi-stop trips to Kawan Lama destinations only', () => {
    const mixedTrip = {
        id: 'TRIP_1',
        courierId: 'c1',
        destinations: [
            { stopIndex: 1, customer: 'PT Aspirasi Hidup Indonesia Tbk', address: 'AZKO Margo City' },
            { stopIndex: 2, customer: 'PT Sumber Makmur', address: 'Jl. Sudirman No. 10' },
            { stopIndex: 3, customer: 'Informa Alam Sutera', address: 'Living World' }
        ]
    };
    const otherTrip = {
        id: 'TRIP_2',
        courierId: 'c2',
        destinations: [
            { stopIndex: 1, customer: 'PT Maju Jaya', address: 'Jl. Gatot Subroto' }
        ]
    };

    const klTrips = KawanLamaScope.filterTripsForRole([mixedTrip, otherTrip], 'kawan_lama');
    assert.equal(klTrips.length, 1);
    assert.equal(klTrips[0].id, 'TRIP_1');
    assert.equal(klTrips[0].destinations.length, 2);
    assert.deepEqual(klTrips[0].destinations.map(d => d.stopIndex), [1, 3]);

    // Super admin sees everything untouched
    const adminTrips = KawanLamaScope.filterTripsForRole([mixedTrip, otherTrip], 'super_admin');
    assert.equal(adminTrips.length, 2);
    assert.equal(adminTrips[0].destinations.length, 3);
});

test('getAllowedCourierIdsForRole returns only couriers with Kawan Lama trips for kawan_lama role', () => {
    const trips = [
        { id: 'T1', courierId: 'c_kl', status: 'in_progress', destinations: [{ customer: 'AZKO Depok' }] },
        { id: 'T2', courierId: 'c_other', status: 'in_progress', destinations: [{ customer: 'Toko Lain' }] },
        { id: 'T3', courierId: 'c_pool', status: 'pool', destinations: [{ customer: 'Informa' }] }
    ];
    const klCouriers = KawanLamaScope.getAllowedCourierIdsForRole(trips, 'kawan_lama');
    assert.ok(klCouriers instanceof Set);
    assert.equal(klCouriers.has('c_kl'), true);
    assert.equal(klCouriers.has('c_other'), false);
    assert.equal(klCouriers.has('c_pool'), false);

    assert.equal(KawanLamaScope.getAllowedCourierIdsForRole(trips, 'super_admin'), null);
});

test('app.js enforces dashboard-only, read-only access for kawan_lama role', () => {
    const appCode = fs.readFileSync('js/app.js', 'utf8');
    // Extract and run role functions in an isolated VM context
    const matchFns = [
        appCode.match(/function isKawanLamaUser[\s\S]*?\n\}/),
        appCode.match(/function canManageShipments[\s\S]*?\n\}/),
        appCode.match(/function getRoleDisplayName[\s\S]*?\n\}/),
        appCode.match(/function isTabAllowedForRole[\s\S]*?\n\}/)
    ];
    for (const m of matchFns) {
        assert.ok(m, 'Expected role helper function to exist in js/app.js');
    }

    const context = vm.createContext({
        window: { KawanLamaScope },
        currentUserRole: 'kawan_lama'
    });
    context.window.window = context.window;
    for (const m of matchFns) {
        vm.runInContext(m[0], context);
    }

    assert.equal(context.isTabAllowedForRole('kawan_lama', 'dashboard'), true);
    for (const tab of ['monitor', 'pool', 'dispatch', 'customers', 'settings', 'import-sj', 'import-spk', 'job-intake', 'machine-master', 'fleet', 'pod-archive', 'reports', 'courier-audit', 'fleet-inventory', 'placeholder']) {
        assert.equal(context.isTabAllowedForRole('kawan_lama', tab), false, `Expected tab ${tab} to be blocked for kawan_lama`);
    }

    // Existing roles remain intact
    assert.equal(context.isTabAllowedForRole('super_admin', 'settings'), true);
    assert.equal(context.isTabAllowedForRole('sales_admin', 'monitor'), true);
    assert.equal(context.isTabAllowedForRole('admin_dm2', 'customers'), true);

    assert.equal(context.canManageShipments('kawan_lama'), false);
    assert.equal(context.canManageShipments('super_admin'), true);
    assert.equal(context.getRoleDisplayName('kawan_lama'), 'Kawan Lama Group');
});

test('erp_sidebar.js hides accordion groups and blocks placeholder navigation for kawan_lama', () => {
    const groups = [{ style: { display: '' }, classList: { add(){}, remove(){}, contains: () => false }, querySelector: () => null, querySelectorAll: () => [] }];
    const toasts = [];
    const context = vm.createContext({
        window: {
            KawanLamaScope,
            currentUserRole: 'kawan_lama',
            isTabAllowedForRole: (r, v) => v === 'dashboard',
            showToast: msg => toasts.push(msg),
            WTRACK_LOCAL_SANDBOX: true
        },
        document: {
            head: { appendChild(){} },
            createElement: () => ({ id: '', textContent: '' }),
            getElementById: () => null,
            querySelectorAll: sel => sel === '.sidebar-accordion-group' ? groups : [],
            querySelector: () => null,
            addEventListener(){}
        }
    });
    context.window.document = context.document;
    vm.runInContext(fs.readFileSync('js/erp_sidebar.js', 'utf8'), context);

    context.window.filterSidebarMenus('ship');
    assert.equal(groups[0].style.display, 'none');

    context.window.openModulePlaceholder('Test', 'Cat', null);
    assert.equal(toasts.length, 1);
    assert.match(toasts[0], /Akses dibatasi/);
});

test('isKawanLamaPresentationUrl recognizes presentation routes and ignores standard routes', () => {
    assert.equal(KawanLamaScope.isKawanLamaPresentationUrl({ pathname: '/kawan-lama', search: '' }), true);
    assert.equal(KawanLamaScope.isKawanLamaPresentationUrl({ pathname: '/kawan-lama/', search: '' }), true);
    assert.equal(KawanLamaScope.isKawanLamaPresentationUrl({ pathname: '/', search: '?presentation=kawan_lama' }), true);
    assert.equal(KawanLamaScope.isKawanLamaPresentationUrl({ pathname: '/dashboard', search: '?mode=klg' }), true);
    assert.equal(KawanLamaScope.isKawanLamaPresentationUrl({ pathname: '/', search: '?view=kawanlama' }), true);

    assert.equal(KawanLamaScope.isKawanLamaPresentationUrl({ pathname: '/', search: '' }), false);
    assert.equal(KawanLamaScope.isKawanLamaPresentationUrl({ pathname: '/dashboard', search: '?presentation=admin' }), false);
});

test('css/style.css defines scoped white sidebar theme and app.js toggles sidebar-kawan-lama-light', () => {
    const css = fs.readFileSync('css/style.css', 'utf8');
    assert.match(css, /\.sidebar\.sidebar-kawan-lama-light\s*\{[^}]*background:\s*#FFFFFF/i);
    assert.match(css, /\.sidebar\.sidebar-kawan-lama-light\s+\.klg-sidebar-brand\s*\{/);
    assert.match(css, /\.sidebar\.sidebar-kawan-lama-light\s+\.klg-sidebar-scope-card\s*\{/);

    const appCode = fs.readFileSync('js/app.js', 'utf8');
    assert.match(appCode, /sidebarEl\.classList\.toggle\('sidebar-kawan-lama-light',\s*isKawanLama\)/);
    assert.match(appCode, /function enterKawanLamaPresentationMode\(\)/);
});
