const CACHE_NAME = 'sayangan-laundry-pwa-v1';
const PRECACHE_ASSETS = [
  '/manifest.webmanifest',
  '/manifest.json',
  '/icon-192x192.png',
  '/icon-512x512.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(PRECACHE_ASSETS))
      .catch(() => undefined)
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key !== CACHE_NAME)
            .map((oldKey) => caches.delete(oldKey))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;

  // Hanya tangani GET pada origin yang sama (abaikan POST/Server Actions)
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Jangan cache API dinamis / upload gambar
  if (url.pathname.startsWith('/api/')) return;

  // Aset statis Next.js & ikon: cache-first dengan pembaruan latar
  if (
    url.pathname.startsWith('/_next/static/') ||
    url.pathname.startsWith('/icon-') ||
    url.pathname === '/manifest.webmanifest' ||
    url.pathname === '/manifest.json'
  ) {
    event.respondWith(
      caches.match(request).then((cached) => {
        const networkFetch = fetch(request)
          .then((response) => {
            if (response && response.ok) {
              const copy = response.clone();
              caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
            }
            return response;
          })
          .catch(() => cached);

        return cached || networkFetch;
      })
    );
    return;
  }

  // Navigasi halaman: network-first agar data kasir & tracking selalu terbaru
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response && response.ok) {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
          }
          return response;
        })
        .catch(async () => {
          const cachedPage = await caches.match(request);
          if (cachedPage) return cachedPage;

          return new Response(
            `<!DOCTYPE html>
            <html lang="id">
              <head>
                <meta charset="utf-8" />
                <meta name="viewport" content="width=device-width, initial-scale=1" />
                <title>Offline - Sayangan Laundry</title>
                <style>
                  body { font-family: system-ui, -apple-system, sans-serif; background: #f8fafc; color: #0f172a; margin: 0; min-height: 100vh; display: flex; align-items: center; justify-content: center; padding: 24px; }
                  .card { background: #fff; border: 1px solid #e2e8f0; border-radius: 24px; padding: 28px; max-width: 360px; width: 100%; text-align: center; box-shadow: 0 1px 3px rgba(0,0,0,0.06); }
                  .logo { width: 56px; height: 56px; border-radius: 16px; background: #2563eb; color: #fff; display: flex; align-items: center; justify-content: center; margin: 0 auto 16px; font-weight: 700; font-size: 24px; }
                  h1 { font-size: 20px; margin: 0 0 8px; }
                  p { font-size: 14px; color: #64748b; line-height: 1.5; margin: 0 0 20px; }
                  button { width: 100%; border: none; background: #2563eb; color: #fff; font-weight: 600; font-size: 14px; padding: 14px; border-radius: 16px; cursor: pointer; }
                </style>
              </head>
              <body>
                <div class="card">
                  <div class="logo">SL</div>
                  <h1>Koneksi Terputus</h1>
                  <p>Sayangan Laundry memerlukan koneksi internet untuk menyinkronkan data terbaru. Periksa jaringan Anda lalu coba lagi.</p>
                  <button onclick="window.location.reload()">Coba Muat Ulang</button>
                </div>
              </body>
            </html>`,
            {
              status: 503,
              headers: { 'Content-Type': 'text/html; charset=utf-8' },
            }
          );
        })
    );
  }
});
