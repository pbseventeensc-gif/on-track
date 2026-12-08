(function(root, factory) {
    const api = factory();
    if (typeof module === 'object' && module.exports) {
        module.exports = api;
    }
    if (root && typeof root === 'object') {
        root.KawanLamaScope = api;
    }
})(typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : this), function() {
    'use strict';

    const KAWAN_LAMA_ROLE = 'kawan_lama';

    const KAWAN_LAMA_ROLE_ALIASES = new Set([
        'kawan_lama',
        'kawanlama',
        'kawan_lama_group',
        'kawan_lama_grup',
        'klg',
        'client_kawan_lama',
        'viewer_kawan_lama'
    ]);

    const KAWAN_LAMA_PATTERNS = [
        // Corporate & Industrial / Commercial
        /\bkawan\s*lama\b/i,
        /\bkrisbow\b/i,
        /\bsensorindo\b/i,
        /\bkaeser\b/i,
        /\bdepo\s+teknik\b/i,

        // Consumer Retail
        /\baspirasi\s+hidup\b/i,
        /\bazko\b/i,
        /\bpt\.?\s*ace\b/i,
        /\bace\s+(hardware|indonesia|home\s*center|xpress|express|living)\b/i,
        /\bhome\s+center\s+indonesia\b/i,
        /\binforma\b/i,
        /\btoys\s+kingdom\b/i,
        /\btoys\s+games\s+indonesia\b/i,
        /\bpet\s+kingdom\b/i,
        /\bselma\b/i,
        /\bhome\s+gal+eria\b/i,
        /\bataru\b/i,
        /\bpendopo\b/i,
        /\beye\s*soul\b/i,
        /\bneka\s+(store|mart|id|indonesia)\b/i,

        // Food & Beverage (F&B ID)
        /\bfoods?\s+beverages?\s+indonesia\b/i,
        /\bf\s*&\s*b\s*id\b/i,
        /\bchatime\b/i,
        /\bcupbop\b/i,
        /\bgindaco\b/i,
        /\bgo!?\s*go!?\s*curry\b/i,
        /\bgogocurry\b/i,
        /\bgo[uû]ter\b/i,
        /\bm\s+stand\b/i,

        // Property & Hospitality
        /\bliving\s+world\b/i,
        /\bliving\s+plaza\b/i,
        /\banumana\b/i,
        /\bretail\s+estate\s+solution\b/i,

        // Commercial Tech & Finance
        /\brupa\s*rupa\b/i,
        /\bomni\s+digitama\b/i,
        /\bdana\s*kini\b/i
    ];

    function normalizeText(value) {
        return String(value || '')
            .replace(/[_/\\|]+/g, ' ')
            .replace(/\s+/g, ' ')
            .trim();
    }

    function isKawanLamaRole(role) {
        const normalized = String(role || '').toLowerCase().trim();
        if (!normalized) return false;
        if (KAWAN_LAMA_ROLE_ALIASES.has(normalized)) return true;
        return normalized.includes('kawan_lama') || normalized.includes('kawanlama');
    }

    function matchesKawanLamaText(text) {
        const normalized = normalizeText(text);
        if (!normalized) return false;
        return KAWAN_LAMA_PATTERNS.some(pattern => pattern.test(normalized));
    }

    function isKawanLamaDestination(dest, trip) {
        if (!dest && !trip) return false;
        const d = dest || {};
        const hasDestFields = Boolean(
            d.customer || d.clientName || d.locationName || d.address
        );

        const parts = [
            d.customer,
            d.clientName,
            d.locationName,
            d.address,
            d.companyName,
            d.receiverName,
            d.recipientName
        ];

        if ((!hasDestFields || dest === trip) && trip) {
            parts.push(trip.customer, trip.clientName, trip.locationName, trip.address);
        }

        const candidate = parts.filter(Boolean).join(' ');
        return matchesKawanLamaText(candidate);
    }

    function filterTripForRole(trip, role) {
        if (!trip) return null;
        if (!isKawanLamaRole(role)) return trip;

        if (Array.isArray(trip.destinations) && trip.destinations.length > 0) {
            const matched = trip.destinations.filter(d => d && isKawanLamaDestination(d, trip));
            if (matched.length === 0) return null;
            return { ...trip, destinations: matched };
        }

        return isKawanLamaDestination(trip, trip) ? trip : null;
    }

    function filterTripsForRole(trips, role) {
        if (!Array.isArray(trips)) return [];
        if (!isKawanLamaRole(role)) return trips;
        return trips.map(t => filterTripForRole(t, role)).filter(Boolean);
    }

    function getAllowedCourierIdsForRole(trips, role) {
        if (!isKawanLamaRole(role)) return null;
        const allowed = new Set();
        const scopedTrips = filterTripsForRole(trips, role);
        scopedTrips.forEach(trip => {
            if (!trip || trip.status === 'pool') return;
            if (trip.courierId) {
                allowed.add(trip.courierId);
            }
        });
        return allowed;
    }

    function isKawanLamaPresentationUrl(locationLike) {
        if (!locationLike) return false;
        const pathname = String(locationLike.pathname || '').trim().toLowerCase();
        if (/^\/kawan[-_]?lama\/?$/i.test(pathname)) {
            return true;
        }
        const search = String(locationLike.search || '');
        if (!search) return false;
        try {
            const params = new URLSearchParams(search);
            for (const key of ['presentation', 'mode', 'view']) {
                const value = params.get(key);
                if (value && isKawanLamaRole(value)) {
                    return true;
                }
            }
        } catch (e) {}
        return false;
    }

    return {
        KAWAN_LAMA_ROLE,
        KAWAN_LAMA_PATTERNS,
        isKawanLamaRole,
        isKawanLamaPresentationUrl,
        matchesKawanLamaText,
        isKawanLamaDestination,
        filterTripForRole,
        filterTripsForRole,
        getAllowedCourierIdsForRole
    };
});
