const APP_SHELL_CACHE = 'sr-shell-v2';
const POSTER_CACHE = 'sr-posters-v1';
const MAX_POSTER_CACHE_BYTES = 60 * 1024 * 1024; // <= 60 MB for iOS Safari eviction safety

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(APP_SHELL_CACHE).then((cache) => cache.addAll(['/manifest.webmanifest', '/favicon.svg'])),
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key !== APP_SHELL_CACHE && key !== POSTER_CACHE)
          .map((key) => caches.delete(key)),
      ),
    ),
  );
  self.clients.claim();
});

async function enforcePosterBudget(cache) {
  const keys = await cache.keys();
  let totalBytes = 0;
  const entries = [];
  for (const req of keys) {
    const res = await cache.match(req);
    if (!res) continue;
    const len = Number(res.headers.get('content-length') || 65536);
    totalBytes += len;
    entries.push({ req, len });
  }
  while (totalBytes > MAX_POSTER_CACHE_BYTES && entries.length > 0) {
    const oldest = entries.shift();
    if (oldest) {
      await cache.delete(oldest.req);
      totalBytes -= oldest.len;
    }
  }
}

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET' || url.origin !== self.location.origin) {
    return;
  }

  // Always prefer fresh HTML for navigation so new hashed JS bundles never break
  if (event.request.mode === 'navigate' || url.pathname === '/' || url.pathname === '/index.html') {
    event.respondWith(
      fetch(event.request).catch(() => caches.match('/index.html')),
    );
    return;
  }

  if (url.pathname.startsWith('/api/poster/')) {
    event.respondWith(
      caches.open(POSTER_CACHE).then(async (cache) => {
        const cached = await cache.match(event.request);
        if (cached) return cached;
        const networkRes = await fetch(event.request);
        if (networkRes.ok) {
          await cache.put(event.request, networkRes.clone());
          void enforcePosterBudget(cache);
        }
        return networkRes;
      }),
    );
    return;
  }

  if (url.pathname.startsWith('/api/')) {
    return;
  }

  event.respondWith(
    caches.match(event.request).then((cached) => {
      if (cached) return cached;
      return fetch(event.request);
    }),
  );
});
