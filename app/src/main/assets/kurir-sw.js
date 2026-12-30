/* Network-first offline shell cache for Kurir PWA & APK WebView on the same HTTPS origin. */
const CACHE_NAME = 'wtrack-kurir-shell-v4';

const COURIER_HTML_PATHS = new Set([
    '/kurir',
    '/kurir.html',
    '/kurir-eri',
    '/kurir-eri.html',
    '/kurir-baihaqi',
    '/kurir-baihaqi.html'
]);

const COURIER_STATIC_PATHS = new Set([
    '/manifest.json',
    '/manifest-eri.json',
    '/manifest-baihaqi.json',
    '/js/browser_session.js',
    '/js/courier_web.js',
    '/js/sj_links.js',
    '/js/delivery_identity.js',
    '/js/maps_destination.js',
    '/js/courier_admin.js',
    '/js/qr_claim.js',
    '/js/fleet_service.js',
    '/js/courier_route.js',
    '/js/courier_updates.js',
    '/assets/wellen_logo.svg',
    '/assets/logo.svg'
]);

const IMMUTABLE_CDN_PREFIXES = [
    'https://www.gstatic.com/firebasejs/10.14.1/',
    'https://cdn.jsdelivr.net/npm/bootstrap@5.3.0/',
    'https://cdn.jsdelivr.net/npm/bootstrap-icons@1.11.0/',
    'https://cdn.jsdelivr.net/npm/jsqr@1.4.0/'
];

self.addEventListener('install', event => {
    event.waitUntil(self.skipWaiting());
});

self.addEventListener('activate', event => {
    event.waitUntil(
        caches.keys()
            .then(keys => Promise.all(
                keys
                    .filter(key => key.startsWith('wtrack-kurir-shell-') && key !== CACHE_NAME)
                    .map(key => caches.delete(key))
            ))
            .then(() => self.clients.claim())
    );
});

function isCourierAssetPath(pathname) {
    return COURIER_STATIC_PATHS.has(pathname) || pathname.startsWith('/assets/couriers/');
}

function isImmutableCdnUrl(href) {
    return IMMUTABLE_CDN_PREFIXES.some(prefix => href.startsWith(prefix));
}

async function networkFirst(request, { isHtml = false } = {}) {
    const cache = await caches.open(CACHE_NAME);
    const cached = await cache.match(request, { ignoreSearch: isHtml });
    try {
        let fetchRequest = isHtml ? new Request(request, { cache: 'no-cache' }) : request;
        let timer = null;
        let controller = null;
        if (isHtml && cached && typeof AbortController !== 'undefined') {
            controller = new AbortController();
            fetchRequest = new Request(fetchRequest, { signal: controller.signal });
            timer = setTimeout(() => { try { controller.abort(); } catch (_) {} }, 2500);
        }
        try {
            const response = await fetch(fetchRequest);
            if (response && response.ok && response.type === 'basic') {
                cache.put(request, response.clone()).catch(() => {});
            }
            return response;
        } finally {
            if (timer) clearTimeout(timer);
        }
    } catch (_) {
        if (cached) return cached;
        if (isHtml) {
            const fallback = await cache.match('/kurir.html', { ignoreSearch: true })
                || await cache.match('/kurir', { ignoreSearch: true });
            if (fallback) return fallback;
        }
        throw _;
    }
}

async function cacheFirstCdn(request) {
    const cache = await caches.open(CACHE_NAME);
    const cached = await cache.match(request);
    const networkFetch = fetch(request)
        .then(response => {
            if (response && (response.ok || response.type === 'opaque')) {
                cache.put(request, response.clone()).catch(() => {});
            }
            return response;
        })
        .catch(() => null);
    if (cached) return cached;
    const response = await networkFetch;
    if (response) return response;
    throw new Error('Offline and not cached');
}

self.addEventListener('fetch', event => {
    const { request } = event;
    if (request.method !== 'GET') return;

    const url = new URL(request.url);

    // Same-origin handling: strictly scope to courier shell & courier assets.
    // Never intercept admin (/ , /index.html, /dashboard, /js/app.js), /api/*, or /assets/app-version.json.
    if (url.origin === self.location.origin) {
        const { pathname } = url;
        if (pathname === '/' || pathname === '/index.html' || pathname === '/dashboard' ||
            pathname === '/assets/app-version.json' || pathname === '/js/app.js' ||
            pathname.startsWith('/api/')) {
            return;
        }
        if (COURIER_HTML_PATHS.has(pathname)) {
            event.respondWith(networkFirst(request, { isHtml: true }));
            return;
        }
        if (isCourierAssetPath(pathname)) {
            event.respondWith(networkFirst(request, { isHtml: false }));
            return;
        }
        return;
    }

    // Cross-origin immutable courier runtime SDKs (Firebase, Bootstrap, jsQR).
    if (isImmutableCdnUrl(url.href)) {
        event.respondWith(cacheFirstCdn(request));
    }
});
