/* Only loaded by local-sandbox.cjs; never included in the deployed dashboard. */
(() => {
  'use strict';
  const shared = document.currentScript?.dataset.shared === 'true';
  const sessionToken = document.currentScript?.dataset.sessionToken || '';
  let sharedVersion = null;
  let sharedTrips = [];
  const isAllowedLocalHost =
    ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname) ||
    /\.devtunnels\.ms$/i.test(location.hostname);
  if (!shared && !isAllowedLocalHost) throw new Error('Local sandbox requires loopback.');
  // A separate namespace prevents production/demo caches from entering this preview.
  const browserStorage = window.localStorage;
  const prefix = 'wtrack_sandbox_v1:';
  const masterDataKeys = new Map([
    ['wtrack_local_clients', 'wtrack_master_v1:clients'],
    ['wtrack_local_sj_admins_v1', 'wtrack_master_v1:sj_admins'],
    ['wtrack_pool_materials_v1', 'wtrack_master_v1:materials'],
    ['wtrack_material_seed_v1', 'wtrack_master_v1:material_seed']
  ]);
  const storageKey = key => masterDataKeys.get(key) || prefix + key;
  for (const [key, masterKey] of masterDataKeys) {
    const legacyValue = browserStorage.getItem(prefix + key);
    if (browserStorage.getItem(masterKey) === null && legacyValue !== null) {
      browserStorage.setItem(masterKey, legacyValue);
    }
  }
  const keys = () => Object.keys(browserStorage).filter(key => key.startsWith(prefix));
  Object.defineProperty(window, 'localStorage', {value: {
    getItem: key => shared && key === 'wtrack_local_trips' ? JSON.stringify(sharedTrips) : browserStorage.getItem(storageKey(key)),
    setItem: (key, value) => {
      if (shared && key === 'wtrack_local_trips') {
        if (sharedVersion !== null) window.persistLocalSandboxTrips(JSON.parse(value)).catch(error => alert(error.message));
        return;
      }
      browserStorage.setItem(storageKey(key), String(value));
    },
    removeItem: key => browserStorage.removeItem(storageKey(key)),
    clear: () => keys().forEach(key => browserStorage.removeItem(key)),
    key: index => keys()[index]?.slice(prefix.length) || null,
    get length() { return keys().length; }
  }});
  // SDKs are removed by the local server. Lock this global to prevent initialization.
  Object.defineProperty(window, 'firebase', {value: undefined, writable: false, configurable: false});
  window.WTRACK_LOCAL_SANDBOX = true;
  window.WTRACK_LOCAL_LAN = shared;
  const applySharedState = state => {
    if (sharedVersion !== null && state.version < sharedVersion) return;
    sharedVersion = state.version;
    sharedTrips = state.trips;
    window.refreshLocalCourier?.();
    if (window.syncAllCurrentTrips && window.UnifiedPoolUI) {
      window.allPoolTrips = sharedTrips.filter(t => !t.courierId && t.status !== 'completed');
      window.syncAllCurrentTrips(sharedTrips.filter(t => t.courierId || t.pickupStatus === 'collected'));
      window.UnifiedPoolUI.renderUnifiedPoolView();
      window.renderRecentShipments();
      window.updateGlobalStats();
    }
  };
  const stateRequest = async (method, payload) => {
    let response;
    try {
      response = await fetch('/local-sandbox/state' + (method === 'GET' && sharedVersion !== null ? '?version=' + sharedVersion : ''), {
        method, headers:{'X-WTrack-Local-Token':sessionToken, ...(method === 'POST' ? {'Content-Type':'application/json'} : {})},
        ...(payload ? {body:JSON.stringify(payload)} : {}), signal:AbortSignal.timeout(15000)
      });
    } catch { throw new Error('Server uji LAN tidak terhubung. Tindakan belum dikonfirmasi tersimpan; periksa koneksi dan muat ulang.'); }
    if (response.status === 204) return null;
    const rawText = await response.text();
    let state = null;
    try {
      state = rawText ? JSON.parse(rawText) : null;
    } catch {
      const err = new Error('Sesi sandbox lokal diperbarui. Muat ulang halaman.');
      err.staleSandbox = true;
      throw err;
    }
    if (!response.ok) {
      if (response.status === 409 && state) applySharedState(state);
      const err = new Error((state && state.error) || 'Gagal menyimpan data ke server uji LAN.');
      if (response.status === 403 || response.status === 404) err.staleSandbox = true;
      throw err;
    }
    return state;
  };
  window.persistLocalSandboxTrips = async trips => {
    if (!shared) { localStorage.setItem('wtrack_local_trips', JSON.stringify(trips)); return; }
    if (sharedVersion === null) throw new Error('Server uji LAN belum siap. Muat ulang halaman.');
    const state = await stateRequest('POST', {version:sharedVersion, trips});
    applySharedState(state);
  };
  document.addEventListener('DOMContentLoaded', async () => {
    if (shared) {
      try {
        applySharedState(await stateRequest('GET'));
      } catch (error) {
        if (error && error.staleSandbox && !sessionStorage.getItem('wtrack_sandbox_reloaded')) {
          sessionStorage.setItem('wtrack_sandbox_reloaded', '1');
          location.reload();
          return;
        }
        console.warn('[LocalSandbox] Shared LAN state tidak aktif, fallback ke penyimpanan browser lokal:', error?.message);
      }
      if (sharedVersion !== null) {
        sessionStorage.removeItem('wtrack_sandbox_reloaded');
      }
      let polling = false;
      if (sharedVersion !== null) setInterval(async () => {
        if (polling) return;
        polling = true;
        try {
          const state = await stateRequest('GET');
          if (state) applySharedState(state);
          document.querySelector('#local-connection-status')?.remove();
        } catch (error) {
          if (!document.querySelector('#local-connection-status')) {
            const status = document.createElement('div'); status.id = 'local-connection-status';
            status.textContent = error.message; status.style.cssText = 'position:fixed;top:0;left:0;right:0;z-index:999999;background:#fee2e2;color:#991b1b;padding:10px';
            document.body.append(status);
          }
        } finally { polling = false; }
      }, 1500);
    }
    window.isDemoMode = true;
    if (['/kurir.html', '/kurir'].includes(location.pathname)) {
      // Run after the courier page's own initialization, using its real renderer
      // and account filter against the same namespaced browser storage.
      setTimeout(() => {
        window.completeCourierLogin(window.resolveCourierProfile('pbseventeensc@gmail.com'), false);
        const refresh = () => {
          masterShipments = [];
          window.syncLocalImportedTrips();
          window.renderHomeScreen();
          window.renderShipmentsScreen();
        };
        window.refreshLocalCourier = refresh;
        window.recoverCourierTasks = () => { refresh(); window.showToast('Tugas lokal dimuat ulang; Firebase tetap diblokir.'); };
        const banner = document.createElement('div');
        banner.id = 'local-sandbox-banner';
        banner.style.cssText = 'position:sticky;top:0;z-index:99999;padding:10px;background:#fef3c7;color:#78350f;font:13px sans-serif;display:flex;gap:8px;align-items:center';
        const label = document.createElement('span');
        label.textContent = shared ? 'KURIR UJI LAN: pbseventeensc — Sinkron otomatis. Firebase diblokir.' : 'KURIR LOKAL: pbseventeensc — Data dari browser ini. Firebase diblokir.';
        const reload = document.createElement('button');
        reload.textContent = 'Muat ulang tugas'; reload.onclick = refresh;
        const dashboard = document.createElement('a');
        dashboard.href = '/'; dashboard.textContent = 'Dashboard';
        banner.append(label, reload, dashboard);
        document.body.prepend(banner);
        window.addEventListener('storage', event => {
          if (event.key === prefix + 'wtrack_local_trips' || event.key === null) refresh();
        });
        window.addEventListener('focus', refresh);
        refresh();
        window.navigateToScreen('shipments');
      }, 0);
      return;
    }
    // Use the existing account mapping supplied by the project, without logging in.
    const owner = window.MASTER_COURIERS.find(c => c.canonicalId === 'pbseventeensc');
    window.registeredUsers[owner.defaultUid] = owner.displayName;
    window.registeredUsers.pbseventeensc = owner.displayName;
    window.registeredUsersObjects[owner.defaultUid] = {name:owner.displayName, role:'courier', vehicleType:'motor'};
    const stored = JSON.parse(localStorage.getItem('wtrack_local_trips') || '[]');
    const active = stored.filter(t => t.courierId || t.pickupStatus === 'collected');
    window.syncAllCurrentTrips(active);
    window.renderCourierOptions();
    window.loginAsLocalDemoAdmin();
    const banner = document.createElement('div');
    banner.id = 'local-sandbox-banner';
    banner.style.cssText = 'position:fixed;bottom:0;left:0;right:0;z-index:99999;padding:10px 16px;background:#fef3c7;color:#78350f;font:13px sans-serif;border-top:2px solid #d97706;display:flex;align-items:center;gap:12px;justify-content:space-between';
    const label = document.createElement('span');
    label.textContent = shared ? 'MODE UJI LAN — Data SJ bersama di memori server, hilang saat server berhenti. Master Data tersimpan terpisah di browser ini. Firebase diblokir.' : 'MODE UJI LOKAL — Data SJ dan Master Data tersimpan terpisah di browser ini. Master Data tidak ikut terhapus saat data uji dibersihkan. Firebase & API diblokir; belum disinkronkan ke perangkat lain.';
    const backup = document.createElement('button');
    backup.textContent = 'Unduh backup JSON';
    backup.onclick = () => {
      const payload = {mode:'local-only', exportedAt:new Date().toISOString(), trips:JSON.parse(localStorage.getItem('wtrack_local_trips') || '[]'),
        clients:JSON.parse(localStorage.getItem('wtrack_local_clients') || '[]'),
        materials:JSON.parse(localStorage.getItem('wtrack_pool_materials_v1') || '[]'),
        usageSources:JSON.parse(localStorage.getItem('wtrack_material_usage_sources_v1') || '[]')};
      const url = URL.createObjectURL(new Blob([JSON.stringify(payload, null, 2)], {type:'application/json'}));
      const link = document.createElement('a');
      link.href = url; link.download = 'wtrack-backup-lokal.json'; link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    };
    const reset = document.createElement('button');
    reset.textContent = 'Hapus data uji';
    reset.onclick = async () => {
      if (confirm(shared ? 'Hapus semua data uji LAN untuk seluruh perangkat?' : 'Hapus semua data uji lokal di browser ini?')) {
        try { if (shared) await window.persistLocalSandboxTrips([]); localStorage.clear(); location.reload(); }
        catch (error) { alert(error.message); }
      }
    };
    const courierLink = document.createElement('a');
    courierLink.href = '/kurir.html'; courierLink.target = '_blank'; courierLink.rel = 'noopener';
    courierLink.textContent = 'Buka kurir lokal';
    banner.append(label, courierLink, backup, reset);
    document.body.append(banner);
    document.body.style.paddingBottom = '65px';
    window.switchTab('pool', document.getElementById('nav-pool'));
  });
})();
