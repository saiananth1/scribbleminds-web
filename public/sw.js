const CACHE_VERSION = 'scribbleminds-offline-v4';
const PRECACHE_URLS = [
  '/', '/app/', '/pdf-tools/', '/image-tools/', '/files-tools/', '/security-tools/',
  '/text-tools/', '/data-tools/', '/developer-tools/', '/utilities-tools/', '/design-tools/',
  '/business-tools/', '/social-tools/', '/media-tools/', '/career-tools/',
  '/favicon.svg', '/manifest.webmanifest',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_VERSION)
      .then((cache) => cache.addAll(PRECACHE_URLS).catch(() => undefined))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('scribbleminds-offline-') && k !== CACHE_VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

function isCacheableStaticPath(pathname) {
  if (pathname.startsWith('/api/') || pathname.startsWith('/shared') || pathname.startsWith('/sign-in') || pathname.startsWith('/app/sign-in') || pathname.startsWith('/app/documents')) {
    return false;
  }
  return true;
}

function isImmutableAsset(pathname) {
  return pathname.startsWith('/_astro/')
    || pathname.startsWith('/pdf/')
    || pathname.startsWith('/office/')
    || pathname.startsWith('/vendor/')
    || pathname.startsWith('/icons/')
    || pathname.endsWith('.wasm');
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin || !isCacheableStaticPath(url.pathname)) return;

  if (isImmutableAsset(url.pathname)) {
    event.respondWith(
      caches.match(request).then((cached) => {
        if (cached) return cached;
        return fetch(request).then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(CACHE_VERSION).then((c) => c.put(request, copy));
          }
          return res;
        });
      }),
    );
    return;
  }

  // Network-first with cache fallback for HTML & dynamic static routes
  event.respondWith(
    fetch(request)
      .then((res) => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(CACHE_VERSION).then((c) => c.put(request, copy));
        }
        return res;
      })
      .catch(() => caches.match(request).then((cached) => cached || caches.match('/'))),
  );
});
