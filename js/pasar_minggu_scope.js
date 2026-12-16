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
    const PASAR_MINGGU_MAX_SJ_PHOTOS = 5;
    const PASAR_MINGGU_MAX_ITEM_PHOTOS = 1;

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

    function getPasarMingguTaskScope(role) {
        const r = String(role || '').toLowerCase().trim();
        if (PASAR_MINGGU_FAKTUR_ROLE_ALIASES.has(r)) return TASK_TYPES.TUKAR_FAKTUR;
        if (PASAR_MINGGU_BARANG_ROLE_ALIASES.has(r)) return TASK_TYPES.BARANG;
        return 'all';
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
        PASAR_MINGGU_MAX_SJ_PHOTOS,
        PASAR_MINGGU_MAX_ITEM_PHOTOS,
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
        isPasarMingguAdminRole,
        isPurchasingRole,
        isAthoriCourier,
        isAthoriTrip,
        getPasarMingguTaskScope,
        inferRoleAndBranchFromEmail,
        normalizeCourierType,
        normalizeTaskType,
        getTaskTypeMeta,
        isTabAllowedForPasarMinggu,
        canAccessPasarMingguFleetInventory,
        isCrossAssignment,
        matchesTaskTypeFilter,
        getMaxSjPhotoCount
    };
});
