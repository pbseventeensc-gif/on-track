(function(root, factory) {
    const api = factory();
    if (typeof module === 'object' && module.exports) {
        module.exports = api;
    }
    if (root && typeof root === 'object') {
        root.PasarMingguScope = api;
    }
})(typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : this), function() {
    'use strict';

    const PASAR_MINGGU_BRANCH_ID = 'pasar_minggu';
    const PASAR_MINGGU_BRANCH_NAME = 'Pasar Minggu';
    const PASAR_MINGGU_ADMIN_ROLE = 'admin_pasar_minggu';
    const PASAR_MINGGU_FAKTUR_ROLE = 'admin_pasar_minggu_faktur';
    const PASAR_MINGGU_BARANG_ROLE = 'admin_pasar_minggu_barang';
    const PASAR_MINGGU_PURCHASING_ROLE = 'purchasing';
    const PASAR_MINGGU_PURCHASING_UID = 'pHWTAEX1SpXx879UQITljiho35x1';
    const ATHORI_UID = 'orS9eYipFvhkcaSSaPlEVSljHEP2';
    const PASAR_MINGGU_FLEET_ADMIN_EMAIL = 'adminpasming@gmail.com';
    const CIKOKOL_BRANCH_ID = 'cikokol';
    const CIKOKOL_BRANCH_NAME = 'Cikokol';
    const CIKOKOL_ADMIN_ROLE = 'admin_cikokol';
    const CIKOKOL_ADMIN_EMAIL = 'admincikokol@gmail.com';
    const CIKOKOL_ADMIN_UID = 'ekWW9ot1p7Rj7YcNIHnXUz2jMH92';
    const PASAR_MINGGU_MAX_SJ_PHOTOS = 5;
    const PASAR_MINGGU_MAX_ITEM_PHOTOS = 1;
    const STATIONARY_THRESHOLD_MS = 30 * 60 * 1000;
    const STATIONARY_RADIUS_METERS = 100;
    const STATIONARY_ONLINE_STALE_MS = 10 * 60 * 1000;

    const TASK_TYPES = {
        BARANG: 'barang',
        TUKAR_FAKTUR: 'tukar_faktur'
    };

    const COURIER_TYPES = {
        BARANG: 'barang',
        TUKAR_FAKTUR: 'tukar_faktur'
    };

    const PASAR_MINGGU_ROLE_ALIASES = new Set([
        'admin_pasar_minggu',
        'pasar_minggu_admin',
        'pasarminggu',
        'admin_pasming',
        'pasming_admin',
        'kurir_admin_pasar_minggu'
    ]);

    const PASAR_MINGGU_FAKTUR_ROLE_ALIASES = new Set([
        'admin_pasar_minggu_faktur',
        'admin_faktur_pasar_minggu',
        'admin_finance_pasar_minggu',
        'admin_faktur_pasming',
        'admin_finance_pasming',
        'faktur_pasming',
        'finance_pasming'
    ]);

    const PASAR_MINGGU_BARANG_ROLE_ALIASES = new Set([
        'admin_pasar_minggu_barang',
        'admin_barang_pasar_minggu',
        'admin_logistik_pasar_minggu',
        'admin_logistic_pasar_minggu',
        'admin_barang_pasming',
        'barang_pasming'
    ]);

    const PASAR_MINGGU_PURCHASING_ROLE_ALIASES = new Set([
        'purchasing',
        'admin_purchasing',
        'purchasing_admin',
        'purchasing_pasar_minggu',
        'admin_pasar_minggu_purchasing',
        'purchasing_pasming'
    ]);

    const CIKOKOL_ROLE_ALIASES = new Set([
        'admin_cikokol',
        'cikokol_admin',
        'admin_kurir_cikokol',
        'kurir_admin_cikokol',
        'admin_barang_cikokol'
    ]);

    const CIKOKOL_ALLOWED_TABS = new Set([
        'dashboard',
        'monitor',
        'dispatch',
        'courier-audit',
        'pod-archive',
        'settings'
    ]);

    const PASAR_MINGGU_SUBADMIN_ALLOWED_TABS = new Set([
        'dashboard',
        'monitor',
        'dispatch',
        'courier-audit',
        'pod-archive'
    ]);

    const PASAR_MINGGU_ALLOWED_TABS = new Set([
        'dashboard',
        'monitor',
        'dispatch',
        'courier-audit',
        'pod-archive',
        'settings'
    ]);

    const PASAR_MINGGU_DENIED_TABS = new Set([
        'pool',
        'customers',
        'chat',
        'fleet-inventory',
        'fleet',
        'reports',
        'import-sj',
        'branch-workstation',
        'spk',
        'import-spk',
        'material-usage',
        'volume-comparison',
        'analytics-efficiency',
        'analytics-waste',
        'analytics-cost'
    ]);

    function normalizeBranchId(value, fallback = 'pusat') {
        const raw = String(value || '').toLowerCase().trim();
        if (!raw) return fallback;
        if (raw === 'all' || raw === 'semua') return 'all';
        const compact = raw.replace(/[\s_-]+/g, '');
        if (compact === 'pasarminggu' || compact === 'pasming') {
            return PASAR_MINGGU_BRANCH_ID;
        }
        if (compact === 'cikokol') {
            return 'cikokol';
        }
        if (compact === 'pusat' || compact === 'hq' || compact === 'headoffice') {
            return 'pusat';
        }
        if (compact === 'dm2') {
            return 'dm2';
        }
        return raw.replace(/[\s-]+/g, '_');
    }

    function isPasarMingguBranch(branchId) {
        return normalizeBranchId(branchId, '') === PASAR_MINGGU_BRANCH_ID;
    }

    function isCikokolBranch(branchId) {
        return normalizeBranchId(branchId, '') === CIKOKOL_BRANCH_ID;
    }

    function getPasarMingguTaskScope(role) {
        const r = String(role || '').toLowerCase().trim();
        if (PASAR_MINGGU_FAKTUR_ROLE_ALIASES.has(r)) return TASK_TYPES.TUKAR_FAKTUR;
        if (PASAR_MINGGU_BARANG_ROLE_ALIASES.has(r) || CIKOKOL_ROLE_ALIASES.has(r)) return TASK_TYPES.BARANG;
        return 'all';
    }

    function isCikokolAdminRole(role, branchId = '', uid = '', email = '') {
        const r = String(role || '').toLowerCase().trim();
        const u = String(uid || '').trim();
        const em = String(email || '').toLowerCase().trim();
        if (CIKOKOL_ROLE_ALIASES.has(r)) {
            return true;
        }
        if ((r === 'branch_admin' || r === 'branch') && isCikokolBranch(branchId)) {
            return true;
        }
        if (
            (!r || r === 'admin' || r === 'branch_admin' || r === 'branch' || r === 'kurir' || r === 'courier') &&
            (u === CIKOKOL_ADMIN_UID || em === CIKOKOL_ADMIN_EMAIL)
        ) {
            return true;
        }
        return false;
    }

    function inferCikokolRoleFromAuth(email = '', uid = '') {
        const lower = String(email || '').toLowerCase().trim();
        const u = String(uid || '').trim();
        if (
            u === CIKOKOL_ADMIN_UID ||
            lower === CIKOKOL_ADMIN_EMAIL ||
            (lower && lower.includes('cikokol') && (lower.includes('admin') || lower.includes('branch')))
        ) {
            return {
                role: CIKOKOL_ADMIN_ROLE,
                branchId: CIKOKOL_BRANCH_ID,
                branchName: CIKOKOL_BRANCH_NAME,
                taskTypeScope: TASK_TYPES.BARANG
            };
        }
        return null;
    }

    function isPurchasingRole(role, uid = '') {
        const r = String(role || '').toLowerCase().trim();
        const u = String(uid || '').trim();
        return PASAR_MINGGU_PURCHASING_ROLE_ALIASES.has(r) || u === PASAR_MINGGU_PURCHASING_UID;
    }

    function isAthoriCourier(courierUidOrName, courierObj = null) {
        const raw = String(courierUidOrName || '').trim();
        if (raw === ATHORI_UID) return true;
        if (courierObj && (
            String(courierObj.uid || '').trim() === ATHORI_UID ||
            String(courierObj.userId || '').trim() === ATHORI_UID ||
            String(courierObj.defaultUid || '').trim() === ATHORI_UID
        )) {
            return true;
        }
        const searchStr = [
            raw,
            courierObj?.name,
            courierObj?.displayName,
            courierObj?.email,
            courierObj?.canonicalId,
            courierObj?.courierId
        ].filter(Boolean).join(' ');
        return /athori/i.test(searchStr);
    }

    function isAthoriTrip(trip) {
        if (!trip) return false;
        return isAthoriCourier(trip.courierId) || isAthoriCourier(trip.courierName);
    }

    function isPasarMingguAdminRole(role, branchId, uid = '') {
        const r = String(role || '').toLowerCase().trim();
        if (
            PASAR_MINGGU_ROLE_ALIASES.has(r) ||
            PASAR_MINGGU_FAKTUR_ROLE_ALIASES.has(r) ||
            PASAR_MINGGU_BARANG_ROLE_ALIASES.has(r) ||
            isPurchasingRole(r, uid)
        ) {
            return true;
        }
        if ((r === 'branch_admin' || r === 'branch') && isPasarMingguBranch(branchId)) {
            return true;
        }
        return false;
    }

    function inferRoleAndBranchFromEmail(email) {
        const lower = String(email || '').toLowerCase().trim();
        if (!lower) return null;
        if (lower === 'adminifinance@gmail.com' || lower === 'adminfinance@gmail.com') {
            return {
                role: PASAR_MINGGU_FAKTUR_ROLE,
                branchId: PASAR_MINGGU_BRANCH_ID,
                branchName: PASAR_MINGGU_BRANCH_NAME,
                taskTypeScope: TASK_TYPES.TUKAR_FAKTUR
            };
        }
        if (lower === 'adminlogistic@gmail.com' || lower === 'adminlogistik@gmail.com') {
            return {
                role: PASAR_MINGGU_BARANG_ROLE,
                branchId: PASAR_MINGGU_BRANCH_ID,
                branchName: PASAR_MINGGU_BRANCH_NAME,
                taskTypeScope: TASK_TYPES.BARANG
            };
        }
        if (
            lower.includes('pasarminggu') ||
            lower.includes('pasar_minggu') ||
            lower.includes('pasar.minggu') ||
            lower.includes('pasar-minggu') ||
            lower.includes('pasming')
        ) {
            return {
                role: PASAR_MINGGU_ADMIN_ROLE,
                branchId: PASAR_MINGGU_BRANCH_ID,
                branchName: PASAR_MINGGU_BRANCH_NAME,
                taskTypeScope: 'all'
            };
        }
        return null;
    }

    function normalizeCourierType(courierLike) {
        if (!courierLike) return COURIER_TYPES.BARANG;
        const candidates = typeof courierLike === 'string'
            ? [courierLike]
            : [
                courierLike.courierType,
                courierLike['courier Type'],
                courierLike.courier_type,
                courierLike.serviceType,
                courierLike.division,
                courierLike.role,
                courierLike.taskType
            ];
        const pattern = /tukar[\s_-]*faktur|kurir[\s_-]*faktur|faktur|invoice/i;
        for (const item of candidates) {
            if (item && pattern.test(String(item))) {
                return COURIER_TYPES.TUKAR_FAKTUR;
            }
        }
        return COURIER_TYPES.BARANG;
    }

    function normalizeTaskType(tripLike) {
        if (!tripLike) return TASK_TYPES.BARANG;
        const candidates = typeof tripLike === 'string'
            ? [tripLike]
            : [
                tripLike.taskType,
                tripLike.deliveryType,
                tripLike.serviceType,
                tripLike.tripType
            ];
        const pattern = /tukar[\s_-]*faktur|faktur|invoice/i;
        for (const item of candidates) {
            if (item && pattern.test(String(item))) {
                return TASK_TYPES.TUKAR_FAKTUR;
            }
        }
        return TASK_TYPES.BARANG;
    }

    function getTaskTypeMeta(taskType) {
        const type = normalizeTaskType(taskType);
        if (type === TASK_TYPES.TUKAR_FAKTUR) {
            return {
                type: TASK_TYPES.TUKAR_FAKTUR,
                label: 'Tukar Faktur',
                shortLabel: 'Tukar Faktur',
                docLabel: 'No. Faktur / SJ',
                proofLabel: 'Foto Tanda Terima Faktur',
                badgeBg: '#F3E8FF',
                badgeColor: '#6B21A8',
                badgeBorder: '#D8B4FE',
                icon: 'bi-receipt-cutoff'
            };
        }
        return {
            type: TASK_TYPES.BARANG,
            label: 'Antar Barang',
            shortLabel: 'Barang',
            docLabel: 'No. Surat Jalan',
            proofLabel: 'Foto Surat Jalan',
            badgeBg: '#EFF6FF',
            badgeColor: '#1D4ED8',
            badgeBorder: '#BFDBFE',
            icon: 'bi-box-seam'
        };
    }

    function canAccessPasarMingguFleetInventory(email) {
        return String(email || '').toLowerCase().trim() === PASAR_MINGGU_FLEET_ADMIN_EMAIL;
    }

    function isTabAllowedForPasarMinggu(viewId, role, email = '') {
        const v = String(viewId || '').toLowerCase().trim();
        if (!v) return false;
        if (isPurchasingRole(role)) {
            return PASAR_MINGGU_SUBADMIN_ALLOWED_TABS.has(v);
        }
        if (v === 'fleet-inventory') {
            return canAccessPasarMingguFleetInventory(email);
        }
        const scope = getPasarMingguTaskScope(role);
        if (scope === TASK_TYPES.TUKAR_FAKTUR || scope === TASK_TYPES.BARANG) {
            return PASAR_MINGGU_SUBADMIN_ALLOWED_TABS.has(v);
        }
        return PASAR_MINGGU_ALLOWED_TABS.has(v);
    }

    function isTabAllowedForCikokol(viewId) {
        const v = String(viewId || '').toLowerCase().trim();
        if (!v || v === 'fleet-inventory') return false;
        return CIKOKOL_ALLOWED_TABS.has(v);
    }

    function isCrossAssignment(courierLike, taskType) {
        if (!courierLike) return false;
        return normalizeCourierType(courierLike) !== normalizeTaskType(taskType);
    }

    function matchesTaskTypeFilter(tripLike, filterValue) {
        const f = String(filterValue || '').toLowerCase().trim();
        if (!f || f === 'all') return true;
        return normalizeTaskType(tripLike) === normalizeTaskType(f);
    }

    function getMaxSjPhotoCount(roleOrBranch, branchId = '', uid = '') {
        if (isPasarMingguBranch(roleOrBranch) || isPasarMingguAdminRole(roleOrBranch, branchId, uid)) {
            return PASAR_MINGGU_MAX_SJ_PHOTOS;
        }
        return 1;
    }

    function parseLocationTimestampMs(lastUpdated) {
        if (!lastUpdated) return 0;
        if (typeof lastUpdated === 'number') {
            if (!Number.isFinite(lastUpdated) || lastUpdated <= 0) return 0;
            return lastUpdated < 1e12 ? lastUpdated * 1000 : lastUpdated;
        }
        if (typeof lastUpdated === 'object') {
            const secs = Number(lastUpdated.seconds ?? lastUpdated._seconds);
            if (Number.isFinite(secs) && secs > 0) {
                const nanos = Number(lastUpdated.nanoseconds ?? lastUpdated._nanoseconds ?? 0);
                return secs * 1000 + (Number.isFinite(nanos) ? Math.floor(nanos / 1e6) : 0);
            }
            if (typeof lastUpdated.toMillis === 'function') {
                const ms = Number(lastUpdated.toMillis());
                return Number.isFinite(ms) && ms > 0 ? ms : 0;
            }
            return 0;
        }
        if (typeof lastUpdated === 'string') {
            const trimmed = lastUpdated.trim();
            if (!trimmed) return 0;
            if (/^\d+$/.test(trimmed)) {
                const num = Number(trimmed);
                if (!Number.isFinite(num) || num <= 0) return 0;
                return num < 1e12 ? num * 1000 : num;
            }
            const parsed = Date.parse(trimmed);
            return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
        }
        return 0;
    }

    function calculateDistanceMeters(lat1, lng1, lat2, lng2) {
        const aLat = Number(lat1);
        const aLng = Number(lng1);
        const bLat = Number(lat2);
        const bLng = Number(lng2);
        if (!Number.isFinite(aLat) || !Number.isFinite(aLng) || !Number.isFinite(bLat) || !Number.isFinite(bLng)) {
            return Infinity;
        }
        const R = 6371000;
        const dLat = (bLat - aLat) * Math.PI / 180;
        const dLng = (bLng - aLng) * Math.PI / 180;
        const h = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
            Math.cos(aLat * Math.PI / 180) * Math.cos(bLat * Math.PI / 180) *
            Math.sin(dLng / 2) * Math.sin(dLng / 2);
        return 2 * R * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
    }

    function formatStationaryDuration(durationMs) {
        const totalMinutes = Math.max(0, Math.floor(Number(durationMs || 0) / 60000));
        if (totalMinutes < 60) {
            return `${totalMinutes} menit`;
        }
        const hours = Math.floor(totalMinutes / 60);
        const mins = totalMinutes % 60;
        return mins > 0 ? `${hours} jam ${mins} menit` : `${hours} jam`;
    }

    function parseLocalDayStartMs(todayStr) {
        const parts = String(todayStr || '').split('-').map(Number);
        if (parts.length === 3 && parts.every(n => Number.isFinite(n))) {
            return new Date(parts[0], parts[1] - 1, parts[2], 0, 0, 0, 0).getTime();
        }
        const now = new Date();
        return new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0).getTime();
    }

    function evaluateStationaryCouriers(params = {}) {
        const {
            onlineCouriers = {},
            activeTripCourierIds = new Set(),
            trackerState = null,
            nowMs = Date.now(),
            todayStr = '',
            isCourierAllowed = () => true,
            thresholdMs = STATIONARY_THRESHOLD_MS,
            radiusMeters = STATIONARY_RADIUS_METERS,
            onlineStaleMs = STATIONARY_ONLINE_STALE_MS
        } = params || {};

        const resolvedTodayStr = todayStr || (() => {
            const d = new Date(nowMs);
            return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
        })();
        const todayStartMs = parseLocalDayStartMs(resolvedTodayStr);
        const activeSet = activeTripCourierIds instanceof Set
            ? activeTripCourierIds
            : new Set(Array.isArray(activeTripCourierIds) ? activeTripCourierIds : []);

        const nextCouriers = (trackerState && trackerState.day === resolvedTodayStr && trackerState.couriers && typeof trackerState.couriers === 'object')
            ? { ...trackerState.couriers }
            : {};

        const entries = Object.entries(onlineCouriers || {});
        const presentKeys = new Set();
        const alerts = [];

        for (const [courierId, loc] of entries) {
            if (!courierId) continue;
            if (!isCourierAllowed(courierId)) {
                delete nextCouriers[courierId];
                continue;
            }
            const lat = parseFloat(loc?.lat);
            const lng = parseFloat(loc?.lng);
            if (!Number.isFinite(lat) || !Number.isFinite(lng) || (lat === 0 && lng === 0)) {
                continue;
            }

            const lastUpdatedMs = parseLocationTimestampMs(loc?.lastUpdated);
            const hasActiveTrip = activeSet.has(courierId);
            const isUpdatedToday = lastUpdatedMs >= todayStartMs && lastUpdatedMs <= nowMs + 5 * 60 * 1000;
            const isFreshOnline = lastUpdatedMs > 0 && (nowMs - lastUpdatedMs) <= onlineStaleMs;

            if (!hasActiveTrip && !isFreshOnline) {
                delete nextCouriers[courierId];
                continue;
            }
            if (hasActiveTrip && lastUpdatedMs > 0 && !isUpdatedToday) {
                delete nextCouriers[courierId];
                continue;
            }

            presentKeys.add(courierId);
            const prev = nextCouriers[courierId];
            if (prev && calculateDistanceMeters(prev.lat, prev.lng, lat, lng) <= radiusMeters) {
                nextCouriers[courierId] = {
                    lat: prev.lat,
                    lng: prev.lng,
                    sinceMs: prev.sinceMs,
                    lastUpdatedMs: lastUpdatedMs || prev.lastUpdatedMs
                };
            } else {
                const initialSinceMs = (hasActiveTrip && isUpdatedToday && lastUpdatedMs > 0 && lastUpdatedMs <= nowMs)
                    ? lastUpdatedMs
                    : nowMs;
                nextCouriers[courierId] = {
                    lat,
                    lng,
                    sinceMs: initialSinceMs,
                    lastUpdatedMs: lastUpdatedMs || nowMs
                };
            }

            const entry = nextCouriers[courierId];
            const durationMs = nowMs - entry.sinceMs;
            if (durationMs > thresholdMs) {
                alerts.push({
                    alertId: `pm_stationary_${courierId}_${Math.floor(entry.sinceMs / 60000)}`,
                    courierId,
                    lat,
                    lng,
                    sinceMs: entry.sinceMs,
                    lastUpdatedMs: entry.lastUpdatedMs,
                    durationMs,
                    durationMinutes: Math.floor(durationMs / 60000),
                    durationLabel: formatStationaryDuration(durationMs),
                    hasActiveTrip
                });
            }
        }

        for (const existingKey of Object.keys(nextCouriers)) {
            if (!presentKeys.has(existingKey)) {
                delete nextCouriers[existingKey];
            }
        }

        alerts.sort((a, b) => b.durationMs - a.durationMs);

        return {
            state: {
                day: resolvedTodayStr,
                couriers: nextCouriers
            },
            alerts
        };
    }

    return {
        PASAR_MINGGU_BRANCH_ID,
        PASAR_MINGGU_BRANCH_NAME,
        PASAR_MINGGU_ADMIN_ROLE,
        PASAR_MINGGU_FAKTUR_ROLE,
        PASAR_MINGGU_BARANG_ROLE,
        PASAR_MINGGU_PURCHASING_ROLE,
        PASAR_MINGGU_PURCHASING_UID,
        ATHORI_UID,
        PASAR_MINGGU_FLEET_ADMIN_EMAIL,
        CIKOKOL_BRANCH_ID,
        CIKOKOL_BRANCH_NAME,
        CIKOKOL_ADMIN_ROLE,
        CIKOKOL_ADMIN_EMAIL,
        CIKOKOL_ADMIN_UID,
        CIKOKOL_ROLE_ALIASES,
        CIKOKOL_ALLOWED_TABS,
        PASAR_MINGGU_MAX_SJ_PHOTOS,
        PASAR_MINGGU_MAX_ITEM_PHOTOS,
        STATIONARY_THRESHOLD_MS,
        STATIONARY_RADIUS_METERS,
        STATIONARY_ONLINE_STALE_MS,
        TASK_TYPES,
        COURIER_TYPES,
        PASAR_MINGGU_ROLE_ALIASES,
        PASAR_MINGGU_FAKTUR_ROLE_ALIASES,
        PASAR_MINGGU_BARANG_ROLE_ALIASES,
        PASAR_MINGGU_ALLOWED_TABS,
        PASAR_MINGGU_SUBADMIN_ALLOWED_TABS,
        PASAR_MINGGU_DENIED_TABS,
        normalizeBranchId,
        isPasarMingguBranch,
        isCikokolBranch,
        isPasarMingguAdminRole,
        isCikokolAdminRole,
        inferCikokolRoleFromAuth,
        isPurchasingRole,
        isAthoriCourier,
        isAthoriTrip,
        getPasarMingguTaskScope,
        inferRoleAndBranchFromEmail,
        normalizeCourierType,
        normalizeTaskType,
        getTaskTypeMeta,
        isTabAllowedForPasarMinggu,
        isTabAllowedForCikokol,
        canAccessPasarMingguFleetInventory,
        isCrossAssignment,
        matchesTaskTypeFilter,
        getMaxSjPhotoCount,
        parseLocationTimestampMs,
        calculateDistanceMeters,
        formatStationaryDuration,
        evaluateStationaryCouriers
    };
});
