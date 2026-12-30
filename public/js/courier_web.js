/* A lightweight browser entry using the same courier screens and credentials. */
(function (root) {
    'use strict';
    const SCOPED_ACCOUNTS = {
        eri: {
            id: 'eri',
            name: 'Eri',
            email: 'erimotor04@gmail.com',
            uid: 'CkRWbGxehCfVOi4iMWvnm66W9NM2',
            manifest: '/manifest-eri.json',
            pref: 'wtrack_web_gps_eri',
            aliases: ['eri', 'erimotor', 'erimotor04', 'erimotor4']
        },
        baihaqi: {
            id: 'baihaqi',
            name: 'Baihaqi',
            email: 'muhamadbayhaqi0@gmail.com',
            uid: 'xONhqVSNSYcEcGCZyW2cLGJWQt92',
            manifest: '/manifest-baihaqi.json',
            pref: 'wtrack_web_gps_baihaqi',
            aliases: ['baihaqi', 'baikaqi', 'bayhaqi', 'baykaqi', 'muhamadbayhaqi0']
        }
    };
    const pathMatch = String(root.location?.pathname || '').match(/^\/kurir-([a-z0-9_-]+?)(?:\.html)?\/?$/i);
    const queryCourier = new URLSearchParams(root.location?.search || '').get('courier')?.toLowerCase() || '';
    const scopedKey = (pathMatch && SCOPED_ACCOUNTS[pathMatch[1].toLowerCase()])
        ? pathMatch[1].toLowerCase()
        : (SCOPED_ACCOUNTS[queryCourier] ? queryCourier : '');
    const target = scopedKey ? SCOPED_ACCOUNTS[scopedKey] : null;
    const EMAIL = target?.email || '', UID = target?.uid || '';
    const scoped = Boolean(target);
    let account = null, auth = null, activeUid = UID, watch = null, wake = null, generation = 0;
    let enabled = false, last = null, lastSent = 0, km = 0, writing = false, battery = null, kmLoaded = false;
    let configuredIntervalMs = 20000;
    const pref = target?.pref || 'wtrack_web_gps';
    function resolveActiveUid(profile, authObj) {
        if (scoped) return UID;
        return String(authObj?.currentUser?.uid || profile?.authUid || profile?.uid || '').trim();
    }
    function allows(user) {
        if (!scoped) return true;
        if (!user || user.isAnonymous) return false;
        const uidMatch = user.uid === UID || user.authUid === UID;
        if (!uidMatch) return false;
        const email = String(user.email || user.providerData?.[0]?.email || '').trim().toLowerCase();
        return !email || email === EMAIL;
    }
    function isAllowedSession(profile, authObj) {
        if (scoped) return allows(profile) && allows(authObj?.currentUser);
        if (!profile || profile.isAnonymous) return false;
        if (authObj?.currentUser?.isAnonymous) return false;
        return Boolean(resolveActiveUid(profile, authObj));
    }
    function status(text) { const el = root.document?.getElementById('web-gps-status'); if (el) el.textContent = text; }
    function configure() {
        if (!scoped || !target) return;
        root.document.documentElement.classList.add('courier-lite');
        root.document.querySelector('link[rel="manifest"]')?.setAttribute('href', target.manifest);
        const input = root.document.getElementById('login-input-email');
        if (input) { input.value = EMAIL; input.readOnly = true; }
        const keepBox = root.document.getElementById('keep-signed-in');
        if (keepBox && root.localStorage?.getItem('wtrack_keep_signed_in') !== 'false') keepBox.checked = true;
        root.document.querySelectorAll('[onclick="handleGoogleLogin()"]').forEach(el => el.style.setProperty('display', 'none', 'important'));
        const title = root.document.querySelector('.login-form-title'); if (title) title.textContent = `Masuk sebagai ${target.name}`;
        root.updateLoginCourierPreview?.();
        const home = root.document.getElementById('screen-home');
        if (home && !root.document.getElementById('web-gps-panel')) {
            const panel = root.document.createElement('div'); panel.id = 'web-gps-panel';
            panel.style.cssText = 'margin:12px;padding:12px;border:1px solid #e2e8f0;border-radius:12px;background:white;font-size:12px';
            panel.innerHTML = '<div id="web-gps-status" role="status">GPS web berjalan selama halaman ini terbuka.</div><button type="button" id="web-gps-enable" class="btn btn-sm btn-outline-primary mt-2">Aktifkan GPS</button>';
            panel.querySelector('button').addEventListener('click', () => { enabled = true; try {root.localStorage.setItem(pref, 'true');} catch (_) {} startTracking(); });
            home.prepend(panel);
        }
    }
    function tripQuery(db, profile) {
        const collection = db.collection('trips');
        if (!scoped || !target) return collection;
        if (!allows(profile)) throw Error(`Halaman ini khusus akun ${target.name}.`);
        return collection.where('courierId', 'in', [...new Set([UID, UID.toLowerCase(), EMAIL, ...target.aliases])]);
    }
    function distance(a, b) {
        const rad = value => value * Math.PI / 180;
        const lat = rad(b.latitude - a.latitude), lng = rad(b.longitude - a.longitude);
        const value = Math.sin(lat / 2) ** 2 + Math.cos(rad(a.latitude)) * Math.cos(rad(b.latitude)) * Math.sin(lng / 2) ** 2;
        return 6371000 * 2 * Math.atan2(Math.sqrt(value), Math.sqrt(Math.max(0, 1 - value)));
    }
    function release() { try { wake?.release(); } catch (_) {} wake = null; }
    async function keepAwake() {
        if (wake || !root.navigator?.wakeLock || root.document?.hidden) return;
        const version = generation;
        try { const acquired = await root.navigator.wakeLock.request('screen'); if (version !== generation || root.document?.hidden) acquired.release(); else wake = acquired; } catch (_) {}
    }
    function pause() { generation++; writing = false; if (watch !== null) root.navigator?.geolocation?.clearWatch(watch); watch = null; release(); }
    function stop() { pause(); account = null; auth = null; activeUid = scoped ? UID : ''; enabled = false; last = null; lastSent = 0; writing = false; kmLoaded = false; }
    function connect(user, courierAuth) {
        if (scoped && !allows(user)) { stop(); return; }
        const nextUid = resolveActiveUid(user, courierAuth);
        if (!nextUid || courierAuth?.currentUser?.isAnonymous || user?.isAnonymous) { stop(); return; }
        if (activeUid === nextUid && auth === courierAuth && account) return;
        stop(); account = user; auth = courierAuth; activeUid = nextUid;
        if (scoped) {
            configure();
            try { enabled = root.localStorage.getItem(pref) === 'true'; } catch (_) {}
        } else {
            enabled = true;
        }
        root.navigator?.getBattery?.().then(value => { battery = value; }).catch(() => {});
        if (enabled) startTracking();
    }
    async function publishPosition(position, force = false) {
        const version = generation;
        if (!isAllowedSession(account, auth) || !activeUid || writing) return;
        const c = position?.coords;
        if (!c || !Number.isFinite(c.latitude) || !Number.isFinite(c.longitude)) return;
        const now = Date.now();
        const maxAcc = scoped ? 75 : 150;
        if (Number.isFinite(c.accuracy) && c.accuracy > maxAcc) {
            if (scoped) status('Sinyal GPS belum akurat. Pindah ke area terbuka.');
            return;
        }
        const minInterval = force ? 10000 : configuredIntervalMs;
        if (lastSent && now - lastSent < minInterval) return;
        if (typeof root.firebase?.database !== 'function') return;
        const targetUid = activeUid;
        const meters = last ? distance(last, c) : 0;
        writing = true;
        try {
            const reference = root.firebase.database(root.courierFirebaseApp).ref('courier_live_location/' + targetUid);
            if (!kmLoaded) {
                const snapshot = await reference.once('value');
                if (version !== generation || !isAllowedSession(account, auth) || activeUid !== targetUid) return;
                km = Number(snapshot.val()?.totalDistanceKm) || 0; kmLoaded = true;
            }
            const nextKm = km + (meters >= 15 && meters <= 2000 ? meters * 1.18 / 1000 : 0);
            await reference.update({
                courierId: targetUid, lat: c.latitude, lng: c.longitude, accuracy: c.accuracy || 0,
                batteryLevel: battery ? Math.round(battery.level * 100) : null,
                lastUpdated: root.firebase.database.ServerValue?.TIMESTAMP || now,
                totalDistanceKm: nextKm, source: scoped ? 'courier-web' : 'kurir-web'
            });
            if (version !== generation) return;
            last = {latitude: c.latitude, longitude: c.longitude}; lastSent = now; km = nextKm;
            if (scoped) status('GPS aktif · tetap buka halaman saat bertugas.');
        } catch (_) {
            if (version === generation && scoped) status('Lokasi belum terkirim. Periksa koneksi internet.');
        } finally {
            if (version === generation) writing = false;
        }
    }
    function startTracking() {
        if (!enabled || !isAllowedSession(account, auth) || !activeUid || watch !== null || root.document?.hidden) return;
        if (!root.navigator?.geolocation) { if (scoped) status('GPS belum tersedia di browser ini.'); return; }
        const version = generation;
        keepAwake(); if (scoped) status('Meminta lokasi GPS…');
        watch = root.navigator.geolocation.watchPosition(position => {
            if (version !== generation) return;
            return publishPosition(position, false);
        }, error => {
            if (version !== generation) return;
            if (scoped) status(error.code === 1 ? 'Izin lokasi belum diberikan. Ketuk Aktifkan GPS untuk mencoba lagi.' : 'Lokasi belum terbaca. Periksa GPS dan koneksi.');
            if (error.code === 1) pause();
        }, {enableHighAccuracy: true, maximumAge: 15000, timeout: 20000});
    }
    function setTrackingConfig(cfg) {
        const ms = Number(cfg?.intervalMs);
        if (Number.isFinite(ms) && ms > 0) {
            configuredIntervalMs = Math.max(15000, Math.min(60 * 60 * 1000, ms));
        }
    }
    function reportFix(position) {
        return publishPosition(position, true);
    }
    root.CourierWeb = {scoped, account: target, allows, configure, tripQuery, connect, stop, startTracking, reportFix, setTrackingConfig};
    root.document?.addEventListener('DOMContentLoaded', configure);
    root.document?.addEventListener('visibilitychange', () => { if (root.document.hidden) pause(); else if (enabled) startTracking(); });
    root.addEventListener?.('pagehide', pause);
    root.addEventListener?.('pageshow', () => { if (enabled) startTracking(); });
})(typeof window !== 'undefined' ? window : globalThis);
