(function (root) {
    // The app registers this file as sw.js?v=<Amber.APP_VERSION> (js/app.js), so each release
    // gets its own cache and the old one is deleted on activate. Nothing here needs editing for a release.
    const VERSION = (root && root.location && new URL(root.location.href).searchParams.get('v')) || 'dev';
    const CACHE_NAME = `amber-compare-v${VERSION}`;
    const APP_SHELL = [
        './',
        'index.html',
        'manifest.json',
        'favicon.ico',
        'icons/icon-192.png',
        'icons/apple-touch-icon.png',
        `css/app.css?v=${VERSION}`,
        'chart.umd.min.js',
        'chartjs-plugin-zoom.min.js',
        'pdf.min.js',
        'pdf.worker.min.js',
        `js/constants.js?v=${VERSION}`,
        `js/help.js?v=${VERSION}`,
        `js/time.js?v=${VERSION}`,
        `js/templates.js?v=${VERSION}`,
        `js/storage.js?v=${VERSION}`,
        `js/costs.js?v=${VERSION}`,
        `js/api.js?v=${VERSION}`,
        `js/bill.js?v=${VERSION}`,
        `js/csv.js?v=${VERSION}`,
        `js/charts.js?v=${VERSION}`,
        `js/calendar.js?v=${VERSION}`,
        `js/stats.js?v=${VERSION}`,
        `js/monthly.js?v=${VERSION}`,
        `js/redispatch.js?v=${VERSION}`,
        `js/import.js?v=${VERSION}`,
        `js/networks.js?v=${VERSION}`,
        `js/estimate.js?v=${VERSION}`,
        `js/solar.js?v=${VERSION}`,
        `js/planner.js?v=${VERSION}`,
        `js/planner-ui.js?v=${VERSION}`,
        `js/app-core.js?v=${VERSION}`,
        `js/app-plan-form.js?v=${VERSION}`,
        `js/app-results.js?v=${VERSION}`,
        `js/app-imports.js?v=${VERSION}`,
        `js/app-bill.js?v=${VERSION}`,
        `js/app-free.js?v=${VERSION}`,
        `js/app-settings.js?v=${VERSION}`,
        `js/app.js?v=${VERSION}`
    ];

    if (!root || typeof root.addEventListener !== 'function') return;

    root.addEventListener('install', (event) => {
        if (!event || typeof event.waitUntil !== 'function') return;
        event.waitUntil(
            caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL))
        );
    });

    root.addEventListener('activate', (event) => {
        if (!event || typeof event.waitUntil !== 'function') return;
        event.waitUntil(
            caches.keys().then((keys) => Promise.all(
                // Other apps share this origin (rickusinggithub.github.io/...): remove only Amber's old caches.
                keys.filter((k) => k.startsWith('amber-compare-') && k !== CACHE_NAME).map((k) => caches.delete(k))
            )).catch(() => {})
        );
    });

    root.addEventListener('fetch', (event) => {
        const req = event && event.request;
        if (!req || req.method !== 'GET') return;
        const url = new URL(req.url);
        if (url.origin !== root.location.origin) return;
        // Weekly price updates and monthly plan updates overwrite files without bumping VERSION, so revalidate online.
        const netReq = (url.pathname.includes('/data/prices/') || url.pathname.endsWith('/js/templates.js'))
            ? new Request(req.url, { cache: 'no-cache' })
            : req;
        event.respondWith(
            fetch(netReq).then((res) => {
                if (res && res.status === 200 && res.type === 'basic') {
                    const clone = res.clone();
                    const put = caches.open(CACHE_NAME).then((cache) => cache.put(req, clone)).catch(() => {});
                    if (typeof event.waitUntil === 'function') event.waitUntil(put);
                }
                return res;
            }).catch(() => caches.open(CACHE_NAME).then(async (cache) => {
                const hit = await cache.match(req);
                if (hit) return hit;
                if (req.mode === 'navigate') {
                    const shell = await cache.match('./') || await cache.match('index.html');
                    if (shell) return shell;
                }
                return new Response('Offline', { status: 503, statusText: 'Offline' });
            }))
        );
    });
})(typeof self !== 'undefined' ? self : globalThis);
