// ==============================================================================
// WTRACK LOGISTICS - LEAFLET & MAPS MODULE
// ==============================================================================

window.refreshMapSizes = function() {
    [50, 200, 500, 1000].forEach(delay => {
        setTimeout(() => {
            if (window.map && typeof window.map.invalidateSize === 'function') window.map.invalidateSize();
            if (window.mapMonitor && typeof window.mapMonitor.invalidateSize === 'function') window.mapMonitor.invalidateSize();
            if (window.mapDispatch && typeof window.mapDispatch.invalidateSize === 'function') window.mapDispatch.invalidateSize();
        }, delay);
    });
};

if (typeof window !== 'undefined') {
    window.addEventListener('resize', window.refreshMapSizes);
}

let map, mapMonitor, mapDispatch;
let tripMarkersLayer = (typeof L !== 'undefined' && L.layerGroup) ? L.layerGroup() : null;
let monitorMarkersLayer = (typeof L !== 'undefined' && L.layerGroup) ? L.layerGroup() : null;
let monitorCouriersLayer = (typeof L !== 'undefined' && L.layerGroup) ? L.layerGroup() : null;
let draftMarkersLayer = (typeof L !== 'undefined' && L.layerGroup) ? L.layerGroup() : null;

// Driver Focus Mode State
window.focusedDriverId = null;

// Unique & Consistent Color Palette per Personil
window.getCourierColor = function(id, optName = '') {
    const checkStr = (String(optName || '') + ' ' + String(id || '')).toLowerCase();

    // Kurir (12 Personil)
    if (checkStr.includes('ahmad')) return '#2563EB'; // Royal Blue
    if (checkStr.includes('beto')) return '#0D9488'; // Teal
    if (/(?:^|[^a-z0-9])eri(?:$|[^a-z0-9]|motor|driver|@)/i.test(checkStr)) return '#16A34A'; // Green
    if (checkStr.includes('irfan')) return '#D97706'; // Amber
    if (checkStr.includes('baihaqi') || checkStr.includes('baikaqi') || checkStr.includes('bayhaqi') || checkStr.includes('xonh')) return '#9333EA'; // Purple
    if (checkStr.includes('haris')) return '#DB2777'; // Pink
    if (checkStr.includes('umar')) return '#0284C7'; // Sky Blue
    if (checkStr.includes('noval') || checkStr.includes('ek74')) return '#EA580C'; // Orange
    if (checkStr.includes('jay')) return '#4F46E5'; // Indigo
    if (checkStr.includes('ferdi')) return '#059669'; // Emerald
    if (checkStr.includes('jagat') || checkStr.includes('jagad') || checkStr.includes('3lhr')) return '#C026D3'; // Fuchsia
    if (checkStr.includes('pbseven') || checkStr.includes('up70')) return '#14B8A6'; // Light Teal

    // Driver (9 Personil)
    if (checkStr.includes('rizki')) return '#7C3AED'; // Violet
    if (checkStr.includes('soleh')) return '#0891B2'; // Cyan
    if (checkStr.includes('romi')) return '#D946EF'; // Magenta
    if (checkStr.includes('firdaus')) return '#CA8A04'; // Gold
    if (checkStr.includes('alan') || checkStr.includes('limd')) return '#475569'; // Slate
    if (checkStr.includes('yakub')) return '#DC2626'; // Red
    if (checkStr.includes('iwan')) return '#65A30D'; // Lime
    if (checkStr.includes('agung')) return '#0369A1'; // Ocean Blue
    if (checkStr.includes('husen') || checkStr.includes('juhu')) return '#B45309'; // Warm Bronze
    if (checkStr.includes('heri') || checkStr.includes('bbpxn')) return '#1D4ED8'; // Cobalt Blue

    // High contrast deterministic palette fallback
    const fallbackPalette = [
        '#2563EB', '#0D9488', '#16A34A', '#D97706', '#9333EA',
        '#DB2777', '#0284C7', '#EA580C', '#4F46E5', '#059669',
        '#C026D3', '#E11D48', '#7C3AED', '#0891B2', '#D946EF',
        '#CA8A04', '#475569', '#DC2626', '#65A30D', '#0369A1', '#B45309'
    ];
    let hash = 0;
    const str = String(id || '');
    for (let i = 0; i < str.length; i++) hash = str.charCodeAt(i) + ((hash << 5) - hash);
    return fallbackPalette[Math.abs(hash) % fallbackPalette.length];
};

// Immediate window exports
window.initMaps = initMaps;
window.initAutocomplete = initAutocomplete;
window.addManualAddress = addManualAddress;
window.updateMapMarkers = updateMapMarkers;
window.toggleHeatmap = toggleHeatmap;
window.setFocusedDriver = setFocusedDriver;
window.resetDriverFocus = resetDriverFocus;

function ensureMapLayers() {
    if (typeof L !== 'undefined' && L.layerGroup) {
        if (!tripMarkersLayer) tripMarkersLayer = L.layerGroup();
        if (!monitorMarkersLayer) monitorMarkersLayer = L.layerGroup();
        if (!monitorCouriersLayer) monitorCouriersLayer = L.layerGroup();
        if (!draftMarkersLayer) draftMarkersLayer = L.layerGroup();
    }
}

function getJabodetabekMaxBounds() {
    if (typeof L !== 'undefined' && L.latLngBounds) {
        // Area Operasional Terkunci: JABODETABEK, BANTEN, SERANG, RANGKAS, BITUNG TANGERANG, KARAWANG, CIKARANG, BOGOR
        // Diluar batas ini (seperti Semarang, Surabaya, atau luar Jawa) dikunci total
        return L.latLngBounds(
            L.latLng(-6.9500, 105.7000), // South-West (Banten / Rangkasbitung / Serang / Pandeglang)
            L.latLng(-5.8000, 107.5000)  // North-East (Pesisir Jakarta / Cikarang / Karawang / Cikampek)
        );
    }
    return null;
}

let heatmapLayer = null;

// Validasi Batas Wilayah Operasional:
// Mencakup: JABODETABEK, BANTEN (Serang, Cilegon, Rangkasbitung), BITUNG TANGERANG, BOGOR, CIKARANG, KARAWANG
function isInsideJabodetabekArea(lat, lng) {
    const latitude = parseFloat(lat);
    const longitude = parseFloat(lng);
    if (isNaN(latitude) || isNaN(longitude)) return false;
    return latitude >= -6.9500 && latitude <= -5.8000 && longitude >= 105.7000 && longitude <= 107.5000;
}
window.isInsideJabodetabekArea = isInsideJabodetabekArea;
window.isInsideOperationalArea = isInsideJabodetabekArea;

const googleTiles = {
    url: 'https://{s}.google.com/vt/lyrs=m&x={x}&y={y}&z={z}',
    options: {
        maxZoom: 20,
        subdomains: ['mt0', 'mt1', 'mt2', 'mt3'],
        attribution: '&copy; Google Maps'
    }
};

function addMapTileLayer(targetMap) {
    if (!targetMap || typeof L === 'undefined') return;
    try {
        const primaryLayer = L.tileLayer(googleTiles.url, googleTiles.options);
        let fallbackAdded = false;
        primaryLayer.on('tileerror', function() {
            if (!fallbackAdded) {
                fallbackAdded = true;
                try { targetMap.removeLayer(primaryLayer); } catch(e){}
                L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
                    maxZoom: 19,
                    attribution: '&copy; OpenStreetMap contributors'
                }).addTo(targetMap);
            }
        });
        primaryLayer.addTo(targetMap);
    } catch(e) {
        L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
            maxZoom: 19,
            attribution: '&copy; OpenStreetMap contributors'
        }).addTo(targetMap);
    }
}

const BRANCH_MAP_VIEWS = {
    cikokol: { coords: [-6.205, 106.635], zoom: 12 },
    pasar_minggu: { coords: [-6.285, 106.845], zoom: 12 },
    pusat: { coords: [-6.2088, 106.8456], zoom: 12 },
    all: { coords: [-6.2088, 106.8456], zoom: 11 }
};

function getBranchMapView(branchId) {
    const raw = String(branchId || '').toLowerCase().trim();
    const compact = raw.replace(/[\s_-]+/g, '');
    if (compact === 'cikokol') return BRANCH_MAP_VIEWS.cikokol;
    if (compact === 'pasarminggu' || compact === 'pasming') return BRANCH_MAP_VIEWS.pasar_minggu;
    if (compact === 'all' || compact === 'semua') return BRANCH_MAP_VIEWS.all;
    return BRANCH_MAP_VIEWS.pusat;
}
window.getBranchMapView = getBranchMapView;

function focusMapOnBranch(branchId) {
    const view = getBranchMapView(branchId !== undefined ? branchId : (typeof getActiveBranchId === 'function' ? getActiveBranchId() : 'pusat'));
    if (window.map && typeof window.map.setView === 'function') {
        window.map.setView(view.coords, view.zoom);
    }
    if (window.mapMonitor && typeof window.mapMonitor.setView === 'function') {
        window.mapMonitor.setView(view.coords, view.zoom);
    }
}
window.focusMapOnBranch = focusMapOnBranch;

function initMaps() {
    if (typeof L === 'undefined') return;
    ensureMapLayers();
    const jabodetabekMaxBounds = getJabodetabekMaxBounds();
    const initialView = getBranchMapView(typeof getActiveBranchId === 'function' ? getActiveBranchId() : 'pusat');

    try {
        const elMap = document.getElementById('map');
        if (elMap && !map) {
            map = L.map('map', {
                zoomControl: false,
                scrollWheelZoom: false,
                maxBounds: jabodetabekMaxBounds,
                maxBoundsViscosity: 1.0,
                minZoom: 9
            }).setView(initialView.coords, initialView.zoom);
            L.control.zoom({ position: 'bottomright' }).addTo(map);
            addMapTileLayer(map);
            if (tripMarkersLayer) tripMarkersLayer.addTo(map);
            window.map = map;
        }

        const elMonitor = document.getElementById('map-monitor');
        if (elMonitor && !mapMonitor) {
            mapMonitor = L.map('map-monitor', {
                zoomControl: false,
                scrollWheelZoom: false,
                maxBounds: jabodetabekMaxBounds,
                maxBoundsViscosity: 1.0,
                minZoom: 9
            }).setView(initialView.coords, initialView.zoom);
            L.control.zoom({ position: 'bottomright' }).addTo(mapMonitor);
            addMapTileLayer(mapMonitor);
            if (monitorMarkersLayer) monitorMarkersLayer.addTo(mapMonitor);
            if (monitorCouriersLayer) monitorCouriersLayer.addTo(mapMonitor);
            window.mapMonitor = mapMonitor;
        }

        const elDispatch = document.getElementById('map-dispatch');
        if (elDispatch && !mapDispatch) {
            mapDispatch = L.map('map-dispatch', {
                zoomControl: false,
                scrollWheelZoom: false,
                maxBounds: jabodetabekMaxBounds,
                maxBoundsViscosity: 1.0,
                minZoom: 9
            }).setView([-6.2088, 106.8456], 12);
            L.control.zoom({ position: 'bottomright' }).addTo(mapDispatch);
            addMapTileLayer(mapDispatch);
            if (draftMarkersLayer) draftMarkersLayer.addTo(mapDispatch);
            window.mapDispatch = mapDispatch;
        }

        if (typeof refreshMapSizes === 'function') {
            refreshMapSizes();
        }
        if (typeof currentOnlineCouriers !== 'undefined' && currentOnlineCouriers && Object.keys(currentOnlineCouriers).length > 0 && typeof updateMapMarkers === 'function') {
            updateMapMarkers();
        }
    } catch (e) {
        console.error("Leaflet Init Error:", e);
    }
}

function parseAnyTimestampMs(raw) {
    if (!raw) return 0;
    if (typeof raw === 'number') {
        if (!Number.isFinite(raw) || raw <= 0) return 0;
        return raw < 1e12 ? raw * 1000 : raw;
    }
    if (typeof raw === 'object') {
        const secs = Number(raw.seconds ?? raw._seconds);
        if (Number.isFinite(secs) && secs > 0) {
            const nanos = Number(raw.nanoseconds ?? raw._nanoseconds ?? 0);
            return secs * 1000 + (Number.isFinite(nanos) ? Math.floor(nanos / 1e6) : 0);
        }
        if (typeof raw.toMillis === 'function') {
            const ms = Number(raw.toMillis());
            return Number.isFinite(ms) && ms > 0 ? ms : 0;
        }
        return 0;
    }
    if (typeof raw === 'string') {
        const trimmed = raw.trim();
        if (!trimmed) return 0;
        if (/^\d+$/.test(trimmed)) {
            const num = Number(trimmed);
            if (!Number.isFinite(num) || num <= 0) return 0;
            return num < 1e12 ? num * 1000 : num;
        }
        const parsed = new Date(trimmed).getTime();
        return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
    }
    return 0;
}

function getCourierLocationTimestampMs(data) {
    if (!data || typeof data !== 'object') return 0;
    return parseAnyTimestampMs(data.lastUpdated ?? data.timestamp ?? data.updatedAt ?? data.lastUpdate);
}

function getStopTimestampMs(dest, trip) {
    const candidates = [
        dest?.completedAt,
        dest?.completedTime,
        dest?.arrivedAt,
        dest?.proofPhotoAt,
        trip?.completedAt,
        trip?.acceptedTime,
        trip?.assignedAt
    ];
    for (const c of candidates) {
        const ms = parseAnyTimestampMs(c);
        if (ms > 0) return ms;
    }
    return 0;
}

function formatCourierGpsAgeLabel(ts, nowMs = Date.now(), staleMs = 5 * 60 * 1000) {
    if (!ts) {
        return { isStale: false, isOnline: true, ageText: '', statusText: 'LIVE GPS ON-TRACK' };
    }
    const diffMs = Math.max(0, nowMs - ts);
    const STALE_MS = (Number.isFinite(Number(staleMs)) && Number(staleMs) > 0)
        ? Number(staleMs)
        : (5 * 60 * 1000);
    const mins = Math.floor(diffMs / 60000);

    if (diffMs < STALE_MS) {
        return {
            isStale: false,
            isOnline: true,
            ageText: mins < 1 ? 'Baru saja' : `${mins} mnt lalu`,
            statusText: 'LIVE GPS ON-TRACK'
        };
    }

    let ageText;
    if (mins < 60) {
        ageText = `${mins} mnt lalu`;
    } else if (mins < 24 * 60) {
        const hours = Math.floor(mins / 60);
        ageText = `${hours} jam lalu`;
    } else {
        const days = Math.floor(mins / (24 * 60));
        ageText = `${days} hari lalu`;
    }

    return {
        isStale: true,
        isOnline: false,
        ageText,
        statusText: `GPS OFFLINE · Terakhir aktif ${ageText}`
    };
}

function matchesFocusedDriver(focusedId, candidateId) {
    if (!focusedId) return true;
    if (!candidateId) return false;
    if (candidateId === focusedId) return true;
    const normFocused = (typeof normalizeCourierIdentity === 'function') ? normalizeCourierIdentity(focusedId, '') : null;
    const normCandidate = (typeof normalizeCourierIdentity === 'function') ? normalizeCourierIdentity(candidateId, '') : null;
    const focusedCanon = normFocused?.canonicalId || String(focusedId).toLowerCase();
    const candidateCanon = normCandidate?.canonicalId || String(candidateId).toLowerCase();
    return candidateCanon === focusedCanon || candidateId === focusedCanon || focusedId === candidateCanon;
}
window.matchesFocusedDriver = matchesFocusedDriver;

function getActiveTrackingMap() {
    const activeView = document.querySelector('.view-section.active')?.id;
    if (activeView === 'view-monitor') return window.mapMonitor || window.map;
    if (activeView === 'view-dashboard') return window.map || window.mapMonitor;
    return window.mapMonitor || window.map;
}

// Driver Focus Mode: Focus single driver and hide other markers
function setFocusedDriver(driverId) {
    if (!driverId) return;
    window.focusedDriverId = driverId;

    const norm = (typeof normalizeCourierIdentity === 'function') ? normalizeCourierIdentity(driverId, '') : null;
    const canonId = norm?.canonicalId || driverId.toLowerCase();

    const dName = (typeof registeredUsers !== 'undefined' && registeredUsers[driverId])
        ? registeredUsers[driverId]
        : (norm?.displayName || (typeof getCourierDisplayName === 'function' ? getCourierDisplayName(driverId) : driverId));

    const targetMap = getActiveTrackingMap();

    // Determine coordinate of the focused personil (pick freshest location across all matching UIDs)
    let targetPos = null;
    let bestTs = -1;
    if (typeof currentOnlineCouriers !== 'undefined') {
        for (const k in currentOnlineCouriers) {
            if (matchesFocusedDriver(driverId, k)) {
                const c = currentOnlineCouriers[k];
                if (c && c.lat && c.lng) {
                    const ts = getCourierLocationTimestampMs(c);
                    if (!targetPos || ts > bestTs) {
                        targetPos = [parseFloat(c.lat), parseFloat(c.lng)];
                        bestTs = ts;
                    }
                }
            }
        }
    }

    if (!targetPos && typeof allCurrentTrips !== 'undefined') {
        const t = allCurrentTrips.find(x => {
            return matchesFocusedDriver(driverId, x.courierId) && x.destinations && x.destinations.length > 0;
        });
        if (t && t.destinations[0]) {
            const d = t.destinations[0];
            const lat = parseFloat(d.latitude || d.lat);
            const lng = parseFloat(d.longitude || d.lng);
            if (!isNaN(lat) && !isNaN(lng)) targetPos = [lat, lng];
        }
    }

    if (targetMap && targetPos) {
        targetMap.flyTo(targetPos, 16, { duration: 1.2 });
    }

    renderMapFocusControl(dName);
    updateMapMarkers();

    if (typeof showToast === 'function') {
        showToast(`Fokus aktif: ${dName}. Seluruh marker lain disembunyikan.`);
    }
}

function resetDriverFocus() {
    window.focusedDriverId = null;
    const banner = document.getElementById('map-focus-indicator');
    if (banner) banner.remove();

    const targetMap = getActiveTrackingMap();
    if (targetMap) {
        const view = getBranchMapView(typeof getActiveBranchId === 'function' ? getActiveBranchId() : 'pusat');
        targetMap.setView(view.coords, view.zoom);
    }

    updateMapMarkers();
    if (typeof showToast === 'function') {
        showToast("Fokus di-reset. Menampilkan semua armada.");
    }
}

function renderMapFocusControl(driverName) {
    const activeView = document.querySelector('.view-section.active')?.id;
    const mapContainer = activeView === 'view-dashboard'
        ? (document.getElementById('map') || document.getElementById('map-monitor'))
        : (document.getElementById('map-monitor') || document.getElementById('map'));
    if (!mapContainer) return;

    let indicator = document.getElementById('map-focus-indicator');
    if (indicator && indicator.parentElement !== mapContainer) {
        indicator.remove();
        indicator = null;
    }
    if (!indicator) {
        // Ensure relative positioning
        if (getComputedStyle(mapContainer).position === 'static') {
            mapContainer.style.position = 'relative';
        }

        indicator = document.createElement('div');
        indicator.id = 'map-focus-indicator';
        indicator.style.cssText = 'position: absolute; top: 12px; left: 50%; transform: translateX(-50%); z-index: 1000;';
        mapContainer.appendChild(indicator);
    }

    indicator.innerHTML = `
        <div class="d-flex align-items-center gap-2 bg-dark text-white px-3 py-1.5 rounded-pill shadow-lg" style="font-size: 0.8rem; border: 1px solid rgba(255,255,255,0.2);">
            <span class="d-inline-block rounded-circle bg-success me-1" style="width: 8px; height: 8px;"></span>
            <span>Fokus Driver: <b>${driverName}</b></span>
            <button class="btn btn-xs btn-light rounded-pill px-2.5 py-0.5 fw-bold text-dark ms-2" style="font-size: 0.72rem;" onclick="resetDriverFocus()">
                <i class="bi bi-x-circle me-1"></i>Reset Focus / Tampilkan Semua
            </button>
        </div>
    `;
}

window.liveCourierMarkerInstances = window.liveCourierMarkerInstances || {};
window.liveDestinationMarkerInstances = window.liveDestinationMarkerInstances || {};

function updateMapMarkers(filter = "") {
    const search = filter.toLowerCase();

    const rawTrips = (typeof allCurrentTrips !== 'undefined' && Array.isArray(allCurrentTrips)) ? allCurrentTrips : [];
    const roleScopedTrips = (window.KawanLamaScope && typeof window.KawanLamaScope.filterTripsForRole === 'function')
        ? window.KawanLamaScope.filterTripsForRole(rawTrips, window.currentUserRole)
        : rawTrips;
    const scopedTrips = (typeof isTripInActiveBranch === 'function')
        ? roleScopedTrips.filter(t => isTripInActiveBranch(t))
        : roleScopedTrips;
    const todayScopedTrips = scopedTrips.filter(t => typeof isMonitorTripToday !== 'function' || isMonitorTripToday(t));
    const allowedCouriers = (window.KawanLamaScope && typeof window.KawanLamaScope.getAllowedCourierIdsForRole === 'function')
        ? window.KawanLamaScope.getAllowedCourierIdsForRole(todayScopedTrips, window.currentUserRole)
        : null;

    // 1. Render Online Couriers / Drivers (deduplicated by canonical identity, freshest location wins)
    const activeCourierKeys = new Set();
    const dedupedCouriers = new Map();
    if (typeof currentOnlineCouriers !== 'undefined') {
        for (const id in currentOnlineCouriers) {
            if (allowedCouriers && !allowedCouriers.has(id)) continue;
            if (typeof isCourierInActiveBranch === 'function' && !isCourierInActiveBranch(id)) continue;

            // DRIVER FOCUS MODE: If a driver is focused, hide all other drivers/couriers
            if (window.focusedDriverId && !matchesFocusedDriver(window.focusedDriverId, id)) {
                continue;
            }

            const c = currentOnlineCouriers[id];
            if (!c || typeof c.lat === 'undefined' || typeof c.lng === 'undefined') continue;
            if (!isInsideJabodetabekArea(c.lat, c.lng)) continue;

            const name = (typeof registeredUsers !== 'undefined' && registeredUsers[id])
                ? registeredUsers[id]
                : (typeof getCourierDisplayName === 'function' ? getCourierDisplayName(id) : '');

            // HAPUS / HIDE NON-MASTER / ANONYMOUS "Carrier (...)" DARI LIVE MAP
            if (typeof isRecognizedCourier === 'function' && !isRecognizedCourier(id, name)) {
                continue;
            }

            const norm = (typeof normalizeCourierIdentity === 'function') ? normalizeCourierIdentity(id, name) : null;
            const canonicalKey = norm?.canonicalId || (name ? name.trim().toLowerCase() : String(id).toLowerCase());
            const ts = getCourierLocationTimestampMs(c);

            const existing = dedupedCouriers.get(canonicalKey);
            if (!existing || ts > existing.ts) {
                dedupedCouriers.set(canonicalKey, { canonicalKey, id, c, name, ts, fromTripFallback: false });
            }
        }
    }

    // 1b. Fallback person pins from today's trips for couriers without RTDB GPS yet (e.g., Cikokol / Pasar Minggu)
    if (todayScopedTrips.length > 0) {
        todayScopedTrips.forEach(t => {
            if (!t || !t.courierId) return;
            if (allowedCouriers && !allowedCouriers.has(t.courierId)) return;
            if (typeof isCourierInActiveBranch === 'function' && !isCourierInActiveBranch(t.courierId)) return;
            if (window.focusedDriverId && !matchesFocusedDriver(window.focusedDriverId, t.courierId)) return;

            const name = (typeof registeredUsers !== 'undefined' && registeredUsers[t.courierId])
                ? registeredUsers[t.courierId]
                : (typeof getCourierDisplayName === 'function' ? getCourierDisplayName(t.courierId) : (t.courierName || ''));
            if (typeof isRecognizedCourier === 'function' && !isRecognizedCourier(t.courierId, name)) return;

            const norm = (typeof normalizeCourierIdentity === 'function') ? normalizeCourierIdentity(t.courierId, name) : null;
            const canonicalKey = norm?.canonicalId || (name ? name.trim().toLowerCase() : String(t.courierId).toLowerCase());

            const existing = dedupedCouriers.get(canonicalKey);
            if (existing && !existing.fromTripFallback) return; // Real RTDB GPS always wins

            const dests = Array.isArray(t.destinations) ? t.destinations : [];
            let bestStop = null;
            dests.forEach((d, idx) => {
                if (!d) return;
                const lat = parseFloat(d.latitude !== undefined ? d.latitude : d.lat);
                const lng = parseFloat(d.longitude !== undefined ? d.longitude : d.lng);
                if (!isInsideJabodetabekArea(lat, lng)) return;
                const isDoneOrArrived = !!(
                    d.proofPhotoUrl || d.proofPhotoSj ||
                    (Array.isArray(d.proofPhotoItems) && d.proofPhotoItems.length > 0) ||
                    d.status === 'done' || d.status === 'completed' || d.status === 'delivered' || d.status === 'arrived'
                );
                const tier = isDoneOrArrived ? 2 : 1;
                const stopTs = getStopTimestampMs(d, t);
                const stopIndex = Number(d.stopIndex !== undefined ? d.stopIndex : (idx + 1)) || (idx + 1);
                const candidate = { lat, lng, ts: stopTs, tier, stopIndex, locationName: d.locationName || '' };
                if (!bestStop ||
                    candidate.tier > bestStop.tier ||
                    (candidate.tier === bestStop.tier && candidate.ts > bestStop.ts) ||
                    (candidate.tier === bestStop.tier && candidate.ts === bestStop.ts && candidate.stopIndex > bestStop.stopIndex)) {
                    bestStop = candidate;
                }
            });

            if (!bestStop) return;
            const prev = existing && existing.fromTripFallback ? existing._fallbackBest : null;
            if (!prev ||
                bestStop.tier > prev.tier ||
                (bestStop.tier === prev.tier && bestStop.ts > prev.ts) ||
                (bestStop.tier === prev.tier && bestStop.ts === prev.ts && bestStop.stopIndex > prev.stopIndex)) {
                dedupedCouriers.set(canonicalKey, {
                    canonicalKey,
                    id: t.courierId,
                    c: { lat: bestStop.lat, lng: bestStop.lng },
                    name,
                    ts: bestStop.ts,
                    fromTripFallback: true,
                    fallbackLocationName: bestStop.locationName,
                    _fallbackBest: bestStop
                });
            }
        });
    }

    if (dedupedCouriers.size > 0) {
        const nowMs = Date.now();
        for (const { canonicalKey, id, c, name, ts, fromTripFallback, fallbackLocationName } of dedupedCouriers.values()) {
            activeCourierKeys.add(canonicalKey);

            const color = window.getCourierColor(id, name);
            const pos = [parseFloat(c.lat), parseFloat(c.lng)];
            const livePhotoUrl = (typeof window.getCourierPhoto === 'function') ? window.getCourierPhoto(id, name) : null;
            const staleMs = (typeof window.getCourierGpsOnlineWindowMs === 'function')
                ? window.getCourierGpsOnlineWindowMs(id)
                : (5 * 60 * 1000);
            const rawGpsState = formatCourierGpsAgeLabel(ts, nowMs, staleMs);
            const gpsState = fromTripFallback
                ? {
                    isStale: true,
                    isOnline: false,
                    ageText: ts ? rawGpsState.ageText : '',
                    statusText: 'LOKASI TERAKHIR (GPS OFFLINE)'
                }
                : rawGpsState;
            const isStale = fromTripFallback ? true : gpsState.isStale;
            const isGpsActive = !isStale;
            const pinTitle = fromTripFallback
                ? `Kurir: ${name} (Lokasi Terakhir · ${fallbackLocationName || 'Titik Tugas Hari Ini'})`
                : (isGpsActive
                    ? (gpsState.ageText ? `Kurir: ${name} (GPS Online · ${gpsState.ageText})` : `Kurir: ${name} (GPS Online)`)
                    : `Kurir: ${name} (Lokasi Terakhir · ${gpsState.ageText})`);
            const onlineDotHtml = isGpsActive
                ? '<span class="courier-gps-online-dot" data-gps-online="true" title="GPS Online" style="position:absolute; bottom:-1px; right:-1px; width:10px; height:10px; border-radius:50%; background:#10B981; border:2px solid #ffffff; box-shadow:0 0 6px rgba(16,185,129,0.85);"></span>'
                : '';

            let liveIconHtml = '';
            if (livePhotoUrl) {
                const fallbackAvatar = `https://ui-avatars.com/api/?name=${encodeURIComponent(name || id)}&background=0f172a&color=fff&bold=true`;
                liveIconHtml = `
                    <div style="position:relative; width:34px; height:34px; cursor:pointer;" title="${pinTitle}">
                        <div style="width:34px; height:34px; border-radius:50%; border:2.5px solid #ffffff; box-shadow:0 0 10px ${color}, 0 2px 6px rgba(0,0,0,0.3); overflow:hidden; background:#ffffff;">
                            <img src="${livePhotoUrl}" onerror="this.onerror=null;this.src='${fallbackAvatar}';" style="width:100%; height:100%; object-fit:cover;" alt="${name}">
                        </div>
                        ${onlineDotHtml}
                    </div>
                `;
            } else {
                liveIconHtml = `
                    <div style="position:relative; width:28px; height:28px; cursor:pointer;" title="${pinTitle}">
                        <div style="background:${color}; width:28px; height:28px; border-radius:50%; border:3px solid #fff; box-shadow:0 0 10px ${color}; display:flex; align-items:center; justify-content:center; color:#fff; font-size:12px; font-weight:bold;"><i class="bi bi-geo-alt-fill"></i></div>
                        ${onlineDotHtml}
                    </div>
                `;
            }

            const courierIcon = L.divIcon({
                className: 'custom-div-icon',
                html: liveIconHtml,
                iconSize: livePhotoUrl ? [34, 34] : [28, 28],
                iconAnchor: livePhotoUrl ? [17, 17] : [14, 14]
            });

            const statusBadgeHtml = fromTripFallback
                ? `<div style="color:#64748B; font-size:10px; font-weight:800; letter-spacing:0.4px;">LOKASI TERAKHIR (GPS OFFLINE)</div>
                   <div style="color:#B45309; font-size:10px; font-weight:700; margin-top:2px;">Titik tugas: ${fallbackLocationName || 'Hari ini'}${gpsState.ageText ? ` (${gpsState.ageText})` : ''}</div>`
                : (isGpsActive
                    ? `<div class="d-flex align-items-center gap-1" style="color:${color}; font-size:10px; font-weight:800; letter-spacing:0.5px;"><span style="width:7px; height:7px; border-radius:50%; background:#10B981; display:inline-block;"></span>LIVE GPS ON-TRACK</div>
                       ${gpsState.ageText ? `<div style="color:#64748B; font-size:10px; font-weight:600; margin-top:2px;">Update: ${gpsState.ageText}</div>` : ''}`
                    : `<div style="color:#64748B; font-size:10px; font-weight:800; letter-spacing:0.4px;">LOKASI TERAKHIR (GPS OFFLINE)</div>
                       <div style="color:#B45309; font-size:10px; font-weight:700; margin-top:2px;">Terakhir aktif ${gpsState.ageText}</div>`);

            const popupHtml = `
                <div style="min-width:160px; font-family: inherit;">
                    <div class="d-flex align-items-center gap-2 mb-1">
                        ${livePhotoUrl ? `<img src="${livePhotoUrl}" style="width:28px; height:28px; border-radius:50%; object-fit:cover; border:1px solid ${color};">` : ''}
                        <div style="font-weight:800; font-size:13px; color:#111827;">${name}</div>
                    </div>
                    ${statusBadgeHtml}
                    <button class="btn btn-xs btn-dark w-100 mt-2 py-1 fw-bold" style="font-size:0.7rem; border-radius:6px;" onclick="setFocusedDriver('${id}')">
                        <i class="bi bi-crosshair me-1"></i> Fokus Driver Ini
                    </button>
                </div>
            `;

            const matchesMonitor = (!filter || name.toLowerCase().includes(search) || id.toLowerCase().includes(search) || canonicalKey.includes(search));

            let entry = window.liveCourierMarkerInstances[canonicalKey];
            if (entry) {
                const identityChanged = (entry.driverId !== id || entry.name !== name);
                const fallbackChanged = (!!entry.fromTripFallback !== !!fromTripFallback);
                const iconChanged = (entry.photoUrl !== livePhotoUrl || entry.color !== color || identityChanged || entry.isStale !== isStale || fallbackChanged);
                const popupChanged = (iconChanged || entry.ageText !== gpsState.ageText || entry.fallbackLocationName !== (fallbackLocationName || ''));
                entry.driverId = id;
                entry.name = name;
                // Smooth position update WITHOUT destroying the DOM or re-loading images
                if (entry.mDash) {
                    entry.mDash.setLatLng(pos);
                    entry.mDash.courierId = id;
                    entry.mDash.courierName = name;
                }
                if (entry.mMon) {
                    entry.mMon.setLatLng(pos);
                    entry.mMon.courierId = id;
                    entry.mMon.courierName = name;
                    if (matchesMonitor && typeof monitorCouriersLayer !== 'undefined' && monitorCouriersLayer && !monitorCouriersLayer.hasLayer(entry.mMon)) {
                        monitorCouriersLayer.addLayer(entry.mMon);
                    } else if (!matchesMonitor && typeof monitorCouriersLayer !== 'undefined' && monitorCouriersLayer && monitorCouriersLayer.hasLayer(entry.mMon)) {
                        monitorCouriersLayer.removeLayer(entry.mMon);
                    }
                }
                if (iconChanged) {
                    if (entry.mDash) entry.mDash.setIcon(courierIcon);
                    if (entry.mMon) entry.mMon.setIcon(courierIcon);
                    entry.photoUrl = livePhotoUrl;
                    entry.color = color;
                    entry.isStale = isStale;
                    entry.fromTripFallback = !!fromTripFallback;
                }
                if (popupChanged) {
                    if (entry.mDash) entry.mDash.setPopupContent(popupHtml);
                    if (entry.mMon) entry.mMon.setPopupContent(popupHtml);
                    entry.ageText = gpsState.ageText;
                    entry.fallbackLocationName = fallbackLocationName || '';
                }
            } else {
                const newEntry = {
                    mDash: null,
                    mMon: null,
                    photoUrl: livePhotoUrl,
                    color: color,
                    driverId: id,
                    name: name,
                    isStale: isStale,
                    fromTripFallback: !!fromTripFallback,
                    fallbackLocationName: fallbackLocationName || '',
                    ageText: gpsState.ageText
                };
                if (typeof tripMarkersLayer !== 'undefined' && tripMarkersLayer) {
                    newEntry.mDash = L.marker(pos, { icon: courierIcon, zIndexOffset: 500 }).addTo(tripMarkersLayer);
                    newEntry.mDash.courierId = id;
                    newEntry.mDash.courierName = name;
                    newEntry.mDash.bindPopup(popupHtml);
                    newEntry.mDash.on('click', () => { setFocusedDriver(newEntry.driverId || id); });
                }

                if (typeof monitorCouriersLayer !== 'undefined' && monitorCouriersLayer) {
                    newEntry.mMon = L.marker(pos, { icon: courierIcon, zIndexOffset: 500 });
                    if (matchesMonitor) newEntry.mMon.addTo(monitorCouriersLayer);
                    newEntry.mMon.courierId = id;
                    newEntry.mMon.courierName = name;
                    newEntry.mMon.bindPopup(popupHtml);
                    newEntry.mMon.on('click', () => { setFocusedDriver(newEntry.driverId || id); });
                }

                window.liveCourierMarkerInstances[canonicalKey] = newEntry;
            }
        }
    }

    // Clean up markers for offline/removed couriers
    for (const id in window.liveCourierMarkerInstances) {
        if (!activeCourierKeys.has(id)) {
            const entry = window.liveCourierMarkerInstances[id];
            if (entry.mDash && typeof tripMarkersLayer !== 'undefined' && tripMarkersLayer) tripMarkersLayer.removeLayer(entry.mDash);
            if (entry.mMon && typeof monitorCouriersLayer !== 'undefined' && monitorCouriersLayer) monitorCouriersLayer.removeLayer(entry.mMon);
            delete window.liveCourierMarkerInstances[id];
        }
    }

    // 2. Render Trip Destination Stops (WITHOUT Polyline Route Lines)
    const activeDestKeys = new Set();
    const courierStopCounters = {};
    if (scopedTrips.length > 0) {
        const now = new Date();
        const todayDayMs = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();

        scopedTrips.forEach(t => {
            if (typeof isTripInActiveBranch === 'function' && !isTripInActiveBranch(t)) return;

            // DRIVER FOCUS MODE: If a driver is focused, hide all destination stops for other drivers/couriers
            if (window.focusedDriverId && !matchesFocusedDriver(window.focusedDriverId, t.courierId)) {
                return;
            }

            const cName = (typeof registeredUsers !== 'undefined' && registeredUsers[t.courierId])
                ? registeredUsers[t.courierId]
                : (typeof getCourierDisplayName === 'function' ? getCourierDisplayName(t.courierId) : t.courierId.substring(0,8));
            const cColor = window.getCourierColor(t.courierId, cName);
            // Clean map on new day (H+1): Only render map markers for TODAY'S active trips
            if (typeof isMonitorTripToday === 'function' && !isMonitorTripToday(t)) {
                return;
            }

            const photoUrl = (typeof window.getCourierPhoto === 'function') ? window.getCourierPhoto(t.courierId, cName) : null;

            if (t.destinations && t.destinations.length > 0) {
                t.destinations.forEach((d, idx) => {
                    let dLat = parseFloat(d.latitude !== undefined ? d.latitude : (d.lat !== undefined ? d.lat : 0));
                    let dLng = parseFloat(d.longitude !== undefined ? d.longitude : (d.lng !== undefined ? d.lng : 0));

                    if (!dLat || !dLng || isNaN(dLat) || isNaN(dLng) || !isInsideJabodetabekArea(dLat, dLng)) {
                        let hash = 0;
                        const str = (d.locationName || '') + (d.address || '') + idx;
                        for (let i = 0; i < str.length; i++) hash = str.charCodeAt(i) + ((hash << 5) - hash);
                        const latOffset = ((Math.abs(hash) % 80) - 40) / 1000;
                        const lngOffset = ((Math.abs(hash * 3) % 80) - 40) / 1000;
                        dLat = -6.2088 + latOffset;
                        dLng = 106.8456 + lngOffset;
                    }

                    const pt = [dLat, dLng];

                    let pinColor = cColor;
                    let statusText = 'Pending';
                    const stopIdx = d.stopIndex !== undefined ? d.stopIndex : (idx + 1);

                    const courierKey = t.courierId || t.courierName || 'unassigned';
                    courierStopCounters[courierKey] = (courierStopCounters[courierKey] || 0) + 1;
                    const numBadge = (t.destinations && t.destinations.length > 1) ? stopIdx : courierStopCounters[courierKey];
                    let badgeContent = numBadge;

                    if (d.proofPhotoUrl && d.proofPhotoUrl.length > 0) {
                        pinColor = '#10B981';
                        statusText = 'Selesai (SJ Uploaded) ✓';
                        badgeContent = '<i class="bi bi-check-lg" style="color: #10B981; font-size: 15px; -webkit-text-stroke: 1px #10B981;"></i>';
                    } else if (d.status === 'done' || t.status === 'completed') {
                        pinColor = '#10B981';
                        statusText = 'Selesai ✓';
                        badgeContent = '<i class="bi bi-check-lg" style="color: #10B981; font-size: 15px; -webkit-text-stroke: 1px #10B981;"></i>';
                    } else if (d.status === 'arrived') {
                        pinColor = '#F59E0B';
                        statusText = 'Tiba';
                        badgeContent = numBadge;
                    } else if (t.status === 'accepted') {
                        statusText = 'Diterima (Proses)';
                        badgeContent = numBadge;
                    } else if (t.status === 'assigned') {
                        statusText = 'Ditugaskan';
                        badgeContent = numBadge;
                    }

                    const tripDisplayId = t.id ? (t.id.startsWith('#') ? t.id : '#' + t.id.slice(-6)) + '-' + stopIdx : '#' + stopIdx;

                    const popupHtml = `
                        <div style="min-width:180px;">
                            <div style="background:${pinColor}; color:#fff; padding:2px 8px; border-radius:10px; font-size:10px; font-weight:700; display:inline-block; margin-bottom:4px;">
                                Stop ${numBadge}: ${statusText}
                            </div>
                            <div style="font-weight:800; font-size:13px; color:#111827; margin-bottom:2px;">${d.locationName}</div>
                            <div style="font-size:11px; color:#6B7280; margin-bottom:6px;">${d.address || 'Alamat tidak tersedia'}</div>
                            <div style="font-size:11px; font-weight:700; border-top:1px solid #E5E7EB; padding-top:4px;" class="d-flex align-items-center gap-1.5">
                                ${photoUrl ? `<img src="${photoUrl}" style="width:20px; height:20px; border-radius:50%; object-fit:cover;">` : ''}
                                <span>Personil: <b style="color:${cColor};">${cName}</b></span>
                            </div>
                            <button class="btn btn-xs btn-outline-primary w-100 mt-2 py-1 fw-bold" style="font-size:0.68rem; border-radius:6px;" onclick="openSwitchCourierModal('${t.id}', ${stopIdx}, '${cName.replace(/'/g, "\\'")}', '${(d.locationName || '').replace(/'/g, "\\'")}', '${tripDisplayId}', '${t.courierId || ''}')">
                                <i class="bi bi-arrow-left-right me-1"></i> Switch Kurir / Driver
                            </button>
                        </div>
                    `;

                    const icon = L.divIcon({
                        className: 'custom-div-icon',
                        html: `<div class='marker-pin' style='background:${pinColor}'></div><div class='marker-num'>${badgeContent}</div>`,
                        iconSize: [30, 42],
                        iconAnchor: [15, 42]
                    });

                    const matchesMonitor = (!filter || d.locationName.toLowerCase().includes(search) || cName.toLowerCase().includes(search) || t.id.toLowerCase().includes(search));
                    const destKey = `${t.id}_${stopIdx}`;
                    activeDestKeys.add(destKey);

                    let entry = window.liveDestinationMarkerInstances[destKey];
                    if (entry) {
                        if (entry.lat !== dLat || entry.lng !== dLng) {
                            if (entry.mDash) entry.mDash.setLatLng(pt);
                            if (entry.mMon) entry.mMon.setLatLng(pt);
                            entry.lat = dLat;
                            entry.lng = dLng;
                        }
                        if (entry.badgeContent !== badgeContent || entry.pinColor !== pinColor) {
                            if (entry.mDash) {
                                entry.mDash.setIcon(icon);
                                entry.mDash.setPopupContent(popupHtml);
                            }
                            if (entry.mMon) {
                                entry.mMon.setIcon(icon);
                                entry.mMon.setPopupContent(popupHtml);
                            }
                            entry.badgeContent = badgeContent;
                            entry.pinColor = pinColor;
                        }
                        if (entry.mMon) {
                            if (matchesMonitor && typeof monitorMarkersLayer !== 'undefined' && monitorMarkersLayer && !monitorMarkersLayer.hasLayer(entry.mMon)) {
                                monitorMarkersLayer.addLayer(entry.mMon);
                            } else if (!matchesMonitor && typeof monitorMarkersLayer !== 'undefined' && monitorMarkersLayer && monitorMarkersLayer.hasLayer(entry.mMon)) {
                                monitorMarkersLayer.removeLayer(entry.mMon);
                            }
                        }
                    } else {
                        let mDash = null;
                        if (typeof tripMarkersLayer !== 'undefined' && tripMarkersLayer) {
                            mDash = L.marker(pt, { icon }).bindPopup(popupHtml).addTo(tripMarkersLayer);
                        }
                        let mMon = null;
                        if (typeof monitorMarkersLayer !== 'undefined' && monitorMarkersLayer) {
                            mMon = L.marker(pt, { icon }).bindPopup(popupHtml);
                            if (matchesMonitor) mMon.addTo(monitorMarkersLayer);
                        }
                        window.liveDestinationMarkerInstances[destKey] = {
                            mDash,
                            mMon,
                            badgeContent,
                            pinColor,
                            lat: dLat,
                            lng: dLng
                        };
                    }
                });
            }
        });
    }

    // Clean up old destination pins
    for (const destKey in window.liveDestinationMarkerInstances) {
        if (!activeDestKeys.has(destKey)) {
            const entry = window.liveDestinationMarkerInstances[destKey];
            if (entry.mDash && typeof tripMarkersLayer !== 'undefined' && tripMarkersLayer) tripMarkersLayer.removeLayer(entry.mDash);
            if (entry.mMon && typeof monitorMarkersLayer !== 'undefined' && monitorMarkersLayer) monitorMarkersLayer.removeLayer(entry.mMon);
            delete window.liveDestinationMarkerInstances[destKey];
        }
    }
}

let activeHeatmapLayers = [];

function toggleHeatmap() {
    if (activeHeatmapLayers.length > 0) {
        activeHeatmapLayers.forEach(layer => {
            if (window.map && window.map.hasLayer(layer)) window.map.removeLayer(layer);
            if (window.mapMonitor && window.mapMonitor.hasLayer(layer)) window.mapMonitor.removeLayer(layer);
            if (window.mapDispatch && window.mapDispatch.hasLayer(layer)) window.mapDispatch.removeLayer(layer);
        });
        activeHeatmapLayers = [];

        document.querySelectorAll('.btn-heatmap-toggle').forEach(btn => {
            btn.classList.remove('btn-danger', 'text-white', 'active');
            btn.classList.add('btn-outline-primary');
        });

        if (typeof showToast === 'function') showToast("Traffic Heatmap Nonaktif.");
        return;
    }

    const points = [];
    const rawTrips = (typeof allCurrentTrips !== 'undefined' && Array.isArray(allCurrentTrips)) ? allCurrentTrips : [];
    const roleScopedTrips = (window.KawanLamaScope && typeof window.KawanLamaScope.filterTripsForRole === 'function')
        ? window.KawanLamaScope.filterTripsForRole(rawTrips, window.currentUserRole)
        : rawTrips;
    const scopedTrips = (typeof isTripInActiveBranch === 'function')
        ? roleScopedTrips.filter(t => isTripInActiveBranch(t))
        : roleScopedTrips;
    const allowedCouriers = (window.KawanLamaScope && typeof window.KawanLamaScope.getAllowedCourierIdsForRole === 'function')
        ? window.KawanLamaScope.getAllowedCourierIdsForRole(scopedTrips, window.currentUserRole)
        : null;

    // 1. Destination & delivery density points
    if (scopedTrips.length > 0) {
        scopedTrips.forEach(t => {
            if (t.destinations) {
                t.destinations.forEach(d => {
                    const lat = parseFloat(d.latitude || d.lat);
                    const lng = parseFloat(d.longitude || d.lng);
                    if (!isNaN(lat) && !isNaN(lng) && isInsideJabodetabekArea(lat, lng)) {
                        const weight = (d.status === 'arrived' || t.status === 'in_progress') ? 1.0 : 0.7;
                        points.push([lat, lng, weight]);
                    }
                });
            }
        });
    }

    // 2. Real-time online courier locations
    if (typeof currentOnlineCouriers !== 'undefined') {
        for (const cId in currentOnlineCouriers) {
            if (allowedCouriers && !allowedCouriers.has(cId)) continue;
            const c = currentOnlineCouriers[cId];
            if (c && c.lat && c.lng) {
                const lat = parseFloat(c.lat);
                const lng = parseFloat(c.lng);
                if (!isNaN(lat) && !isNaN(lng) && isInsideJabodetabekArea(lat, lng)) {
                    points.push([lat, lng, 0.9]);
                }
            }
        }
    }

    if (points.length === 0) {
        points.push(
            [-6.2088, 106.8456, 1.0], // Sudirman / Kuningan
            [-6.2297, 106.8075, 0.9], // Senayan
            [-6.2441, 106.8283, 1.0], // Mampang
            [-6.1754, 106.8272, 0.8], // Monas / Harmoni
            [-6.2615, 106.8106, 0.9], // Blok M
            [-6.1683, 106.9004, 0.8]  // Kelapa Gading
        );
    }

    // Real-time Traffic Congestion RED Heatmap Gradient
    const redTrafficGradient = {
        0.1: '#fef2f2',
        0.3: '#fca5a5',
        0.6: '#ef4444',
        0.8: '#dc2626',
        1.0: '#991b1b'
    };

    activeHeatmapLayers = [];
    const activeMaps = [window.map, window.mapMonitor, window.mapDispatch].filter(Boolean);

    activeMaps.forEach(m => {
        try {
            const layer = L.heatLayer(points, {
                radius: 30,
                blur: 20,
                maxZoom: 17,
                max: 1.0,
                gradient: redTrafficGradient
            }).addTo(m);
            activeHeatmapLayers.push(layer);
        } catch (e) {
            console.warn("Heatmap error:", e);
        }
    });

    document.querySelectorAll('.btn-heatmap-toggle').forEach(btn => {
        btn.classList.remove('btn-outline-primary');
        btn.classList.add('btn-danger', 'text-white', 'active');
    });

    if (typeof showToast === 'function') showToast("Realtime Red Traffic Heatmap Aktif!");
}

window.gm_authFailure = function() {
    console.warn("Google Maps API Key Error / Disabled. Fallback to OpenStreetMap Active.");
    const input = document.getElementById('places-search');
    if (input) {
        input.dataset.googlePlacesReady = 'false';
        input.classList.remove('pac-target-input');
        input.style.backgroundImage = 'none';
        input.style.backgroundColor = '#ffffff';
    }
    const pacContainers = document.querySelectorAll('.pac-container');
    pacContainers.forEach(c => c.remove());
    setDestinationSearchStatus('Pencarian Google tidak tersedia. Anda masih bisa memilih tujuan tersimpan atau mencoba alamat lengkap.');
};

function addSavedDestination(place) {
    if (!isInsideJabodetabekArea(place.lat, place.lng)) {
        alert('Lokasi ini berada di luar jangkauan operasional.');
        return;
    }
    tripQueue.push({...place, deliveryId: window.DeliveryIdentity?.newId()});
    window.DestinationSearch?.remember(place);
    renderQueue();
    const input = document.getElementById('places-search');
    if (input) {input.value = ''; input.dispatchEvent(new Event('change'));}
    if (typeof mapDispatch !== 'undefined' && mapDispatch) mapDispatch.flyTo([place.lat, place.lng], 16);
    if (typeof showToast === 'function') showToast('Lokasi ditambahkan ke rute!');
}

function setDestinationSearchStatus(message) {
    const status = document.getElementById('destination-search-status');
    if (status) status.remove();
}

async function initAutocomplete() {
    try {
        const input = document.getElementById('places-search');
        if (!input) return;

        input.setAttribute('autocomplete', 'off');
        input.setAttribute('spellcheck', 'false');
        input.setAttribute('data-lpignore', 'true');
        input.setAttribute('data-1p-ignore', 'true');
        input.style.backgroundImage = 'none';
        input.style.backgroundColor = '#ffffff';
        window.DestinationSearch?.init(input, addSavedDestination);
        if (input.dataset.googlePlacesReady === 'true') return;

        let autocomplete;
        const operationalLatLngBounds = (window.google && google.maps && google.maps.LatLngBounds)
            ? new google.maps.LatLngBounds(
                { lat: -6.9500, lng: 105.7000 }, // Batas Barat Daya: Banten / Rangkas / Serang / Pandeglang
                { lat: -5.8000, lng: 107.5000 }  // Batas Timur Laut: Jakarta Utara / Cikarang / Karawang / Cikampek
              )
            : null;

        if (window.google && google.maps && google.maps.places && google.maps.places.Autocomplete) {
            autocomplete = new google.maps.places.Autocomplete(input, {
                componentRestrictions: { country: "id" },
                bounds: operationalLatLngBounds,
                strictBounds: true, // KUNCI TOTAL: Hanya sarankan lokasi dalam koridor Jabodetabek, Banten, & Karawang
                fields: ["geometry", "name", "formatted_address"]
            });
        } else if (window.google && google.maps && google.maps.importLibrary) {
            const { Autocomplete } = await google.maps.importLibrary("places");
            if (Autocomplete) {
                autocomplete = new Autocomplete(input, {
                    componentRestrictions: { country: "id" },
                    bounds: operationalLatLngBounds,
                    strictBounds: true, // KUNCI TOTAL
                    fields: ["geometry", "name", "formatted_address"]
                });
            }
        }

        if (autocomplete) {
            input.dataset.googlePlacesReady = 'true';
            setDestinationSearchStatus('Cari lokasi di Google, lalu pilih salah satu sarannya. Tujuan tersimpan tersedia di panel terpisah.');
            autocomplete.addListener("place_changed", () => {
                const place = autocomplete.getPlace();
                if (place && place.geometry && place.geometry.location) {
                    const lat = place.geometry.location.lat();
                    const lng = place.geometry.location.lng();
                    const name = place.name || input.value.split(',')[0] || "Tujuan";
                    const address = place.formatted_address || input.value;

                    if (!isInsideJabodetabekArea(lat, lng)) {
                        alert("LOKASI DILUAR JANGKAUAN OPERASIONAL!\nPeta dan sistem pengiriman dikunci khusus untuk wilayah: JABODETABEK, BANTEN, SERANG, RANGKAS, BITUNG TANGERANG, BOGOR, CIKARANG, dan KARAWANG.\n(Tidak melayani tujuan luar kota seperti Semarang, Surabaya, atau pulau di luar Jawa).");
                        input.value = "";
                        return;
                    }

                    if (typeof tripQueue !== 'undefined') {
                        window.DestinationSearch?.remember({name, address, lat, lng});
                        tripQueue.push({ name, address, lat, lng });
                        if (typeof renderQueue === 'function') renderQueue();
                    }
                    input.value = "";
                    input.dispatchEvent(new Event('change'));
                    if (typeof showToast === 'function') showToast("Lokasi ditambahkan ke rute!");
                    if (mapDispatch) mapDispatch.flyTo([lat, lng], 16);
                } else if (input.value.trim().length > 0) {
                    if (typeof showToast === 'function') showToast('Pilih lokasi dari saran Google atau panel tujuan tersimpan.');
                }
            });
        } else {
            input.dataset.googlePlacesReady = 'false';
            setDestinationSearchStatus('Pencarian Google tidak tersedia. Anda masih bisa memilih tujuan tersimpan atau mencoba alamat lengkap.');
        }
    } catch (e) {
        console.error("Maps Autocomplete Error", e);
        const input = document.getElementById('places-search');
        if (input) input.dataset.googlePlacesReady = 'false';
        setDestinationSearchStatus('Pencarian Google gagal dimuat. Anda masih bisa memilih tujuan tersimpan atau mencoba alamat lengkap.');
    } finally {
        const input = document.getElementById('places-search');
        if (input && !input.dataset.destinationEnterHandler) {
            input.dataset.destinationEnterHandler = 'true';
            // Google handles its own arrow keys and Enter. Do not start a second lookup on keypress.
            input.addEventListener('keydown', event => {
                if (event.key !== 'Enter' || event.isComposing) return;
                event.preventDefault();
                if (input.dataset.googlePlacesReady !== 'true') addManualAddress();
            });
        }
    }
}

async function addManualAddress() {
    const input = document.getElementById('places-search');
    if (!input) return;
    const addressText = input.value.trim();
    if (!addressText) return alert("Masukkan nama toko atau alamat lokasi terlebih dahulu!");
    if (input.dataset.googlePlacesReady === 'true') {
        input.focus();
        if (typeof showToast === 'function') showToast('Pilih lokasi dari saran Google atau panel tujuan tersimpan.');
        return;
    }
    const saved = window.DestinationSearch?.search(addressText, window.DestinationSearch.candidates()) || [];
    if (saved.length > 0) {
        input.focus();
        if (typeof showToast === 'function') showToast('Pilih tujuan yang sesuai dari daftar saran.');
        return;
    }

    if (typeof showToast === 'function') showToast("Mencari koordinat lokasi...");

    try {
        if (window.google && google.maps && google.maps.Geocoder) {
            const geocoder = new google.maps.Geocoder();
            const operationalGeocodeBounds = (google.maps.LatLngBounds)
                ? new google.maps.LatLngBounds({ lat: -6.9500, lng: 105.7000 }, { lat: -5.8000, lng: 107.5000 })
                : null;

            geocoder.geocode({ 
                address: addressText, 
                componentRestrictions: { country: "ID" },
                bounds: operationalGeocodeBounds
            }, (results, status) => {
                if (status === "OK" && results && results[0]) {
                    const loc = results[0].geometry.location;
                    const lat = loc.lat();
                    const lng = loc.lng();
                    const formatted = results[0].formatted_address || addressText;
                    const parts = addressText.split(',');
                    const storeName = parts[0].trim();

                    if (!isInsideJabodetabekArea(lat, lng)) {
                        alert("LOKASI DILUAR JANGKAUAN OPERASIONAL!\nPeta dan sistem pengiriman dikunci khusus untuk wilayah: JABODETABEK, BANTEN, SERANG, RANGKAS, BITUNG TANGERANG, BOGOR, CIKARANG, dan KARAWANG.\n(Tidak melayani tujuan luar kota seperti Semarang, Surabaya, atau pulau di luar Jawa).");
                        input.value = "";
                        return;
                    }

                    if (typeof tripQueue !== 'undefined') {
                        tripQueue.push({ name: storeName, address: formatted, lat, lng });
                        if (typeof renderQueue === 'function') renderQueue();
                    }
                    input.value = "";
                    if (typeof showToast === 'function') showToast("Lokasi berhasil ditambahkan!");
                    if (mapDispatch) mapDispatch.flyTo([lat, lng], 16);
                } else {
                    geocodeWithNominatim(addressText);
                }
            });
        } else {
            geocodeWithNominatim(addressText);
        }
    } catch(e) {
        console.error("Geocoding error:", e);
        geocodeWithNominatim(addressText);
    }
}

async function geocodeWithNominatim(addressText) {
    try {
        let url = `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(addressText)}&countrycodes=id&limit=1`;
        let res = await fetch(url);
        let data = await res.json();

        if ((!data || data.length === 0) && addressText.includes(',')) {
            const cleanQuery = addressText.split(',').slice(1).join(',').trim();
            if (cleanQuery) {
                url = `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(cleanQuery)}&countrycodes=id&limit=1`;
                res = await fetch(url);
                data = await res.json();
            }
        }

        if (!data || data.length === 0) {
            const lower = addressText.toLowerCase();
            let fallbackSearch = "";
            if (lower.includes("serang") || lower.includes("syafei") || lower.includes("banten") || lower.includes("lontar")) {
                fallbackSearch = "Jl. Mayor Syafei, Serang, Banten";
            } else if (lower.includes("cilegon")) {
                fallbackSearch = "Cilegon, Banten";
            } else if (lower.includes("karawang")) {
                fallbackSearch = "Karawang, Jawa Barat";
            }

            if (fallbackSearch) {
                url = `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(fallbackSearch)}&countrycodes=id&limit=1`;
                res = await fetch(url);
                data = await res.json();
            }
        }

        let lat = 0, lng = 0, formatted = addressText;
        if (data && data.length > 0) {
            lat = parseFloat(data[0].lat);
            lng = parseFloat(data[0].lon);
            formatted = data[0].display_name || addressText;
        } else {
            const lower = addressText.toLowerCase();
            if (lower.includes("serang") || lower.includes("syafei") || lower.includes("banten") || lower.includes("lontar")) {
                lat = -6.1158;
                lng = 106.1558;
            } else if (lower.includes("cilegon")) {
                lat = -6.0175;
                lng = 106.0538;
            }
        }

        if (lat !== 0 && lng !== 0) {
            const parts = addressText.split(',');
            const storeName = parts[0].trim();

            if (!isInsideJabodetabekArea(lat, lng)) {
                alert("LOKASI DILUAR WILAYAH JABODETABEK, BANTEN, & KARAWANG!\nPengiriman hanya dibatasi untuk area Jabodetabek, Banten (Serang, Cilegon), Cikarang, Karawang, dan Tangerang.");
                return;
            }

            if (typeof tripQueue !== 'undefined') {
                tripQueue.push({ name: storeName, address: formatted, lat, lng });
                if (typeof renderQueue === 'function') renderQueue();
            }
            const input = document.getElementById('places-search');
            if (input) input.value = "";
            if (typeof showToast === 'function') showToast("Lokasi berhasil ditambahkan!");
            if (mapDispatch) mapDispatch.flyTo([lat, lng], 16);
            return;
        }

        alert(`Lokasi "${addressText}" tidak ditemukan. Silakan perjelas nama toko / jalan / kota.`);
    } catch(e) {
        console.error("Nominatim geocoding error:", e);
        alert("Gagal mencari lokasi. Periksa koneksi internet Anda.");
    }
}

window.addEventListener('load', () => {
    initMaps();
    initAutocomplete();
});

if (typeof window !== 'undefined' && typeof document !== 'undefined' && typeof document.addEventListener === 'function' && !window._wtrackStaleGpsTimer) {
    window._wtrackStaleGpsTimer = setInterval(() => {
        if (document.hidden) return;
        const instances = window.liveCourierMarkerInstances;
        const hasCouriers = (instances && Object.keys(instances).length > 0) ||
            (typeof currentOnlineCouriers !== 'undefined' && currentOnlineCouriers && Object.keys(currentOnlineCouriers).length > 0);
        if (hasCouriers && typeof updateMapMarkers === 'function') {
            updateMapMarkers();
        }
    }, 60 * 1000);
}
