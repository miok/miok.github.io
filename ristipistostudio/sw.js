const build = {"revision":"fe4374f0e0e8e2afa362a6856966397bd0a7c4cd934fc364de5af5aedc31735e","assets":[{"path":"THIRD-PARTY-LICENSES.md","integrity":"sha256-DFY/rjAIMR3hX01lS8puUbf+HZpmGxxFI8PZci0RSOQ="},{"path":"assets/export-pdf.worker-DtrJKClp.js","integrity":"sha256-qZ8Y2cUrB0xMMsJ0XTe456R+3tjJ1h4zLI7kvrk1Zd0="},{"path":"assets/image-conversion.worker-BeAQKAT0.js","integrity":"sha256-HpRO1cK4zJwB2KuEXyXcRFp46ZVY2YIeLFL0xPgfX0A="},{"path":"assets/index-BMy-bS-T.js","integrity":"sha256-oNwzn6dtHPA6YvuGWIBAReZV3TvTOsypNnx68bgsYz8="},{"path":"assets/index-TjnN_T9B.css","integrity":"sha256-7Lpat2j8fMlDboJunRPMnFntK9ObaQU0CcghvFM163o="},{"path":"icon-192.png","integrity":"sha256-ff4JXr4vvjb3gwprmNJjTJ3WL++MEx/00vTM9IP5OuA="},{"path":"icon-512.png","integrity":"sha256-Gf04MR2xophdPUiRORe6XFreAXiwltZu+2GSlytpG+Y="},{"path":"index.html","integrity":"sha256-ZSzSyHNZYbwYhDS2VQ2mg1jZG3GcLVsW+eXVHCpFUTs="},{"path":"manifest.webmanifest","integrity":"sha256-BVoUqnsyU3NLEj+e0Vv4SVSTTMBBbJOp1XDijW1AQI8="}]}
// The application typechecks against DOM, so only describe the worker APIs used here.
const offlineWorker = self;
const scope = offlineWorker.registration.scope;
const cachePrefix = `ristipistostudio:${scope}:`;
const cacheName = cachePrefix + build.revision;
const index = new URL('index.html', scope).href;
const assetRoot = new URL('assets/', scope).href;
const assetUrls = new Set(build.assets.map(({ path }) => new URL(path, scope).href));
const isReleaseCache = (name) => name.startsWith(cachePrefix) && /^[a-f0-9]{64}$/u.test(name.slice(cachePrefix.length));
offlineWorker.addEventListener('install', (event) => {
    event.waitUntil((async () => {
        const cache = await caches.open(cacheName);
        // A failed or incomplete deployment cannot replace a working offline build.
        await cache.addAll(build.assets.map(({ path, integrity }) => new Request(new URL(path, scope), { integrity, cache: 'no-cache', mode: 'same-origin', redirect: 'error' })));
    })());
});
offlineWorker.addEventListener('activate', (event) => {
    event.waitUntil((async () => {
        const names = await caches.keys();
        const clients = await offlineWorker.clients.matchAll({ includeUncontrolled: true, type: 'all' });
        // The controller can change while documents from any earlier build are still alive.
        // Only a quiet activation can reclaim complete release caches safely.
        const canPruneReleases = !clients.some(({ url }) => url.startsWith(scope)) &&
            !offlineWorker.registration.installing && !offlineWorker.registration.waiting;
        const obsolete = names.filter((name) => name !== cacheName && name.startsWith(cachePrefix) &&
            (!isReleaseCache(name) || canPruneReleases));
        await Promise.all(obsolete.map((name) => caches.delete(name)));
        await offlineWorker.clients.claim();
    })());
});
offlineWorker.addEventListener('message', (event) => {
    if (event.data === 'activate-ristipistostudio-update' && event.source?.type === 'window' &&
        event.source.url?.startsWith(scope)) {
        event.waitUntil(offlineWorker.skipWaiting());
    }
});
offlineWorker.addEventListener('fetch', (event) => {
    const { request } = event;
    if (request.method !== 'GET' || !request.url.startsWith(scope))
        return;
    const url = new URL(request.url);
    const isEntry = request.mode === 'navigate' && (url.origin + url.pathname === scope || url.origin + url.pathname === index);
    const key = isEntry ? index : request.url;
    const belongsToBuild = assetUrls.has(key);
    if (!belongsToBuild && (request.mode === 'navigate' || !key.startsWith(assetRoot)))
        return;
    event.respondWith((async () => {
        if (belongsToBuild)
            return await caches.match(key, { cacheName }) ?? fetch(request);
        // These URLs are content-hashed. An exact match remains valid across updates and rollbacks.
        for (const name of await caches.keys()) {
            if (name === cacheName || !isReleaseCache(name))
                continue;
            const asset = await caches.match(key, { cacheName: name });
            if (asset)
                return asset;
        }
        return fetch(request);
    })());
});
