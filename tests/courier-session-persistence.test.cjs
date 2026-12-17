const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

function extractBlock(source, startMarker, endMarker) {
    const start = source.indexOf(startMarker);
    const end = source.indexOf(endMarker, start);
    assert.ok(start >= 0 && end > start, `Missing block: ${startMarker}`);
    return source.slice(start, end);
}

test('resolveCourierProfile preserves Firebase authUid so loadSavedSession succeeds when auth UID differs from defaultUid', () => {
    const source = fs.readFileSync('kurir.html', 'utf8');
    const storage = new Map();
    const auth = {currentUser: {uid: 'migrated-firebase-uid-999', email: 'ahmadmotor03@gmail.com', isAnonymous: false}};
    const firebase = {apps: [{name: 'wtrack-courier'}], app: () => ({name: 'wtrack-courier'}), auth: () => auth};
    const c = vm.createContext({
        firebase,
        currentCourier: null,
        window: {},
        localStorage: {
            getItem: k => storage.get(k) ?? null,
            setItem: (k, v) => storage.set(k, String(v))
        },
        resolveOfficialAvatar: p => p?.avatar || ''
    });
    for (const [s, e] of [
        ['    const MASTER_COURIERS_LIST = [', '    const COMPANY_FLEET_VEHICLES'],
        ['    function resolveCourierProfile(', '    function getNormalizedAvatarUrl('],
        ['    function loadSavedSession(', '    function completeCourierLogin(']
    ]) {
        vm.runInContext(extractBlock(source, s, e), c);
    }

    const profile = c.resolveCourierProfile('ahmadmotor03@gmail.com', 'migrated-firebase-uid-999');
    assert.equal(profile.canonicalId, 'ahmad');
    assert.equal(profile.uid, '9dhFtf5QTQW8zmb8cZW5YFgZfmH3');
    assert.equal(profile.authUid, 'migrated-firebase-uid-999');

    storage.set('wtrack_saved_courier', JSON.stringify(profile));
    assert.equal(c.loadSavedSession(), true);
});

test('kurir.html waits for Firebase auth restoration instead of immediately navigating to login when a saved courier hint exists', () => {
    const source = fs.readFileSync('kurir.html', 'utf8');
    assert.match(source, /function hasSavedCourierHint\(/);
    assert.match(source, /courierAuthResolved/);
    assert.match(source, /__wtrackAuthRestoring/);
});

test('courier_updates.js defers reload while auth session is still restoring', async () => {
    const events = new Map();
    let reloads = 0;
    const window = {
        __wtrackAuthRestoring: true,
        location: {protocol: 'https:', reload() { reloads++; }},
        navigator: {onLine: true},
        document: {
            hidden: false,
            currentScript: {dataset: {build: 'old'}},
            activeElement: null,
            querySelector: selector => selector === '.app-screen.active' ? {id: 'screen-home'} : null,
            addEventListener: (name, fn) => events.set(name, fn)
        },
        sessionStorage: {getItem: () => null, setItem() {}},
        addEventListener: (name, fn) => events.set(name, fn),
        setInterval() {},
        async fetch() { return {ok: true, json: async () => ({courier: 'new'})}; }
    };
    vm.runInNewContext(fs.readFileSync('js/courier_updates.js', 'utf8'), {window});
    await events.get('pageshow')();
    assert.equal(reloads, 0);
});

test('vercel.json allows WebView revalidated caching for kurir.html while keeping app-version.json no-store', () => {
    const config = JSON.parse(fs.readFileSync('vercel.json', 'utf8'));
    const bySource = new Map(config.headers.map(h => [h.source, h.headers.find(x => x.key === 'Cache-Control')?.value]));
    for (const route of ['/kurir.html', '/kurir', '/kurir-eri']) {
        assert.match(bySource.get(route) || '', /must-revalidate/);
        assert.doesNotMatch(bySource.get(route) || '', /no-store/);
    }
    assert.match(bySource.get('/assets/app-version.json') || '', /no-store/);
});

test('kurir.html uses relative js/ paths for courier scripts so offline fallback does not 404', () => {
    const source = fs.readFileSync('kurir.html', 'utf8');
    assert.doesNotMatch(source, /<script src="\/js\/(browser_session|courier_web|courier_route|courier_updates)\.js/);
});

test('kurir.html never calls signInAnonymously so persisted courier sessions cannot be overwritten', () => {
    const source = fs.readFileSync('kurir.html', 'utf8');
    assert.doesNotMatch(source, /signInAnonymously\s*\(/);
});

test('resolveCourierProfile resolves erimotor / eri / Eri UID to erimotor04@gmail.com so CourierWeb.allows accepts Eri', () => {
    const source = fs.readFileSync('kurir.html', 'utf8');
    const c = vm.createContext({window: {}});
    for (const [s, e] of [
        ['    const MASTER_COURIERS_LIST = [', '    const COMPANY_FLEET_VEHICLES'],
        ['    function resolveCourierProfile(', '    function getNormalizedAvatarUrl(']
    ]) {
        vm.runInContext(extractBlock(source, s, e), c);
    }
    const eriUid = 'CkRWbGxehCfVOi4iMWvnm66W9NM2';
    for (const [input, uid] of [['eri', eriUid], ['erimotor', ''], ['erimotor04', ''], [eriUid, eriUid]]) {
        const prof = c.resolveCourierProfile(input, uid);
        assert.equal(prof.canonicalId, 'eri');
        assert.equal(prof.uid, eriUid);
        assert.equal(prof.email, 'erimotor04@gmail.com');
    }

    const cwWindow = {
        location: {pathname: '/kurir-eri', search: ''},
        document: {hidden: false, addEventListener() {}, getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], documentElement: {classList: {add() {}}}},
        localStorage: {getItem: () => null, setItem() {}},
        addEventListener() {}
    };
    vm.runInNewContext(fs.readFileSync('js/courier_web.js', 'utf8'), {window: cwWindow, URLSearchParams, console});
    assert.equal(cwWindow.CourierWeb.allows(c.resolveCourierProfile('eri', eriUid)), true);
});

test('pre-hydration null on /kurir-eri with saved Eri hint does not kick out, offline dip preserves session, and manual logout signs out', async () => {
    const source = fs.readFileSync('kurir.html', 'utf8');
    const eriUid = 'CkRWbGxehCfVOi4iMWvnm66W9NM2';
    const eriEmail = 'erimotor04@gmail.com';
    const eriUser = {uid: eriUid, email: eriEmail, isAnonymous: false};
    const storage = new Map([
        ['wtrack_keep_signed_in', 'true'],
        ['wtrack_saved_courier', JSON.stringify({id: eriUid, uid: eriUid, authUid: eriUid, canonicalId: 'eri', email: eriEmail, name: 'Eri'})]
    ]);
    const screens = [];
    const toasts = [];
    const authCbs = [];
    const emitAuth = u => authCbs.forEach(cb => cb(u));
    let signOutCalls = 0;
    let courierWebStopped = 0;
    const timers = [];
    const navigatorMock = {onLine: true};
    const authInst = {
        currentUser: null,
        onAuthStateChanged(cb) { authCbs.push(cb); },
        authStateReady: () => Promise.resolve(),
        signOut() { signOutCalls++; authInst.currentUser = null; }
    };
    const firebase = {
        apps: [],
        initializeApp: (cfg, name) => { const app = {name}; firebase.apps.push(app); return app; },
        app: name => firebase.apps.find(a => a.name === name),
        auth: () => authInst,
        firestore: () => ({
            settings() {},
            collection: () => ({doc: () => ({get: () => Promise.resolve({exists: false})})})
        }),
        storage: () => ({})
    };
    const windowObj = {
        BrowserSession: {prepare: () => Promise.resolve(true)},
        CourierWeb: {
            scoped: true,
            account: {id: 'eri', name: 'Eri', email: eriEmail, uid: eriUid},
            allows: u => !!(u && !u.isAnonymous && (u.uid === eriUid || u.authUid === eriUid) && (!u.email || String(u.email).toLowerCase() === eriEmail)),
            stop() { courierWebStopped++; },
            connect() {}
        }
    };
    const c = vm.createContext({
        window: windowObj,
        navigator: navigatorMock,
        firebase,
        firebaseConfig: {},
        console,
        document: {
            body: {appendChild() {}},
            getElementById: () => null,
            querySelector: sel => sel === '.app-screen.active' ? {id: 'screen-' + (screens.at(-1) || 'login')} : null,
            createElement: () => ({style: {}, setAttribute() {}, remove() {}})
        },
        localStorage: {
            getItem: k => storage.get(k) ?? null,
            setItem: (k, v) => storage.set(k, String(v)),
            removeItem: k => storage.delete(k)
        },
        setTimeout: fn => { timers.push(fn); return timers.length; },
        clearTimeout() {},
        currentCourier: null,
        masterShipments: [],
        resolveOfficialAvatar: p => p?.avatar || '',
        applyCourierProfile() {},
        syncFirestoreTrips() {},
        syncLocalImportedTrips() {},
        navigateToScreen: s => screens.push(s),
        showToast: m => toasts.push(m)
    });
    for (const [s, e] of [
        ['    const MASTER_COURIERS_LIST = [', '    const COMPANY_FLEET_VEHICLES'],
        ['    function resolveCourierProfile(', '    function getNormalizedAvatarUrl('],
        ['    function hasSavedCourierHint(', '    // Login Handlers:'],
        ['    function confirmCourierLogout()', '    // GPS State:'],
        ['    let firestoreDb = null;', '    async function uploadProofPhotoOnline']
    ]) {
        vm.runInContext(extractBlock(source, s, e), c);
    }

    assert.ok(authCbs.length >= 1);

    // 1. Pre-hydration null on cold start with saved Eri hint must NOT kick to login
    emitAuth(null);
    assert.deepEqual(screens, []);
    assert.equal(windowObj.__wtrackAuthRestoring, true);
    assert.equal(courierWebStopped, 0);

    // 2. IndexedDB finishes hydrating Eri -> enters home seamlessly
    authInst.currentUser = eriUser;
    emitAuth(eriUser);
    assert.equal(screens.at(-1), 'home');
    assert.equal(windowObj.__wtrackAuthRestoring, false);
    assert.equal(c.currentCourier.email, eriEmail);

    // 3. Transient offline null while already signed in must NOT log Eri out
    navigatorMock.onLine = false;
    emitAuth(null);
    assert.equal(screens.at(-1), 'home');
    assert.equal(courierWebStopped, 0);
    assert.equal(c.currentCourier.canonicalId, 'eri');

    // 4. Explicit manual logout clears session and navigates to login
    navigatorMock.onLine = true;
    c.confirmCourierLogout();
    assert.equal(signOutCalls, 1);
    assert.equal(screens.at(-1), 'login');
    assert.equal(storage.has('wtrack_saved_courier'), false);
});

test('synced courier files and service worker match across root, public, and Android assets', () => {
    const rootKurir = fs.readFileSync('kurir.html', 'utf8');
    for (const copy of [
        'kurir-eri.html',
        'kurir-baihaqi.html',
        'public/kurir.html',
        'public/kurir-eri.html',
        'public/kurir-baihaqi.html',
        'app/src/main/assets/kurir.html',
        'app/src/main/assets/kurir-eri.html',
        'app/src/main/assets/kurir-baihaqi.html'
    ]) {
        assert.equal(fs.readFileSync(copy, 'utf8'), rootKurir, `Out of sync: ${copy}`);
    }
    const rootSw = fs.readFileSync('kurir-sw.js', 'utf8');
    assert.equal(fs.readFileSync('public/kurir-sw.js', 'utf8'), rootSw);
    assert.equal(fs.readFileSync('app/src/main/assets/kurir-sw.js', 'utf8'), rootSw);
});

test('cold-boot auth awaits _delegate.authStateReady and keeps offline saved-hint session out of login', async () => {
    const source = fs.readFileSync('kurir.html', 'utf8');
    const eriUid = 'CkRWbGxehCfVOi4iMWvnm66W9NM2';
    const eriEmail = 'erimotor04@gmail.com';
    const eriUser = {uid: eriUid, email: eriEmail, isAnonymous: false};
    const storage = new Map([
        ['wtrack_keep_signed_in', 'true'],
        ['wtrack_saved_courier', JSON.stringify({id: eriUid, uid: eriUid, authUid: eriUid, canonicalId: 'eri', email: eriEmail, name: 'Eri'})]
    ]);
    const screens = [];
    const authCbs = [];
    const windowListeners = new Map();
    const timers = [];
    let resolveDelegateReady;
    const delegateReadyPromise = new Promise(resolve => { resolveDelegateReady = resolve; });
    const navigatorMock = {onLine: false};
    const authInst = {
        currentUser: null,
        _delegate: {authStateReady: () => delegateReadyPromise},
        onAuthStateChanged(cb) { authCbs.push(cb); },
        signOut() { authInst.currentUser = null; }
    };
    const firebase = {
        apps: [],
        initializeApp: (cfg, name) => { const app = {name}; firebase.apps.push(app); return app; },
        app: name => firebase.apps.find(a => a.name === name),
        auth: () => authInst,
        firestore: () => ({settings() {}, collection: () => ({doc: () => ({get: () => Promise.resolve({exists: false})})})}),
        storage: () => ({})
    };
    const windowObj = {
        BrowserSession: {prepare: () => Promise.resolve(true)},
        CourierWeb: {scoped: false, allows: () => true, stop() {}, connect() {}},
        addEventListener: (ev, fn) => windowListeners.set(ev, fn)
    };
    const c = vm.createContext({
        window: windowObj,
        navigator: navigatorMock,
        firebase,
        firebaseConfig: {},
        console,
        document: {
            body: {appendChild() {}},
            getElementById: () => null,
            querySelector: sel => sel === '.app-screen.active' ? {id: 'screen-' + (screens.at(-1) || 'login')} : null,
            createElement: () => ({style: {}, setAttribute() {}, remove() {}})
        },
        localStorage: {
            getItem: k => storage.get(k) ?? null,
            setItem: (k, v) => storage.set(k, String(v)),
            removeItem: k => storage.delete(k)
        },
        setTimeout: fn => { timers.push(fn); return timers.length; },
        clearTimeout() {},
        currentCourier: null,
        masterShipments: [],
        resolveOfficialAvatar: p => p?.avatar || '',
        applyCourierProfile() {},
        syncFirestoreTrips() {},
        syncLocalImportedTrips() {},
        navigateToScreen: s => screens.push(s),
        showToast() {}
    });
    for (const [s, e] of [
        ['    const MASTER_COURIERS_LIST = [', '    const COMPANY_FLEET_VEHICLES'],
        ['    function resolveCourierProfile(', '    function getNormalizedAvatarUrl('],
        ['    function hasSavedCourierHint(', '    // Login Handlers:'],
        ['    function confirmCourierLogout()', '    // GPS State:'],
        ['    let firestoreDb = null;', '    async function uploadProofPhotoOnline']
    ]) {
        vm.runInContext(extractBlock(source, s, e), c);
    }

    // Emit null while _delegate.authStateReady is still pending -> settle timer must not be scheduled yet
    authCbs.forEach(cb => cb(null));
    await Promise.resolve();
    assert.equal(timers.length, 0);
    assert.deepEqual(screens, []);

    // Resolve _delegate.authStateReady -> settle timer is scheduled; firing while offline must NOT kick to login
    resolveDelegateReady();
    await new Promise(r => setImmediate(r));
    assert.equal(timers.length, 1);
    timers[0]();
    assert.deepEqual(screens, []);
    assert.ok(windowListeners.has('online'));

    // When connectivity returns and auth hydrates, user enters home
    navigatorMock.onLine = true;
    authInst.currentUser = eriUser;
    windowListeners.get('online')();
    assert.equal(screens.at(-1), 'home');
});

test('assets/app-version.json courier build matches data-build across all courier HTML files', () => {
    const version = JSON.parse(fs.readFileSync('assets/app-version.json', 'utf8'));
    assert.ok(version.courier, 'Missing courier version in assets/app-version.json');
    for (const htmlFile of ['kurir.html', 'kurir-eri.html', 'kurir-baihaqi.html', 'public/kurir.html', 'public/kurir-eri.html', 'public/kurir-baihaqi.html']) {
        const html = fs.readFileSync(htmlFile, 'utf8');
        const match = html.match(/data-build="([^"]+)"/);
        assert.ok(match, `Missing data-build in ${htmlFile}`);
        assert.equal(match[1], version.courier, `Build mismatch in ${htmlFile}`);
    }
});
