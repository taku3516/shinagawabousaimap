/* 品川区 3D防災マップ 災害時オフライン対応 Service Worker
 * - アプリシェル（HTML / JS / CSS / アイコン / manifest）: Network First + Cache Fallback
 * - ローカル公式ハザードデータ（/data/*.geojson, *.topojson, *.json）: Stale-While-Revalidate
 * - 外部タイル・Firebase Auth / Firestore は干渉せず素通し
 */
const CACHE_NAME = 'shinagawa-bousai-v1';

const PRECACHE_ASSETS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './favicon.svg',
  './icon-192.png',
  './icon-512.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(PRECACHE_ASSETS))
      .catch(() => {})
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
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  // 同一オリジン（GitHub Pages / localhost）のみキャッシュ対象。Firebase・外部タイルは素通し
  if (url.origin !== self.location.origin) return;

  // ローカル同梱の公式ハザードデータ（/data/ 配下）は Stale-While-Revalidate
  if (url.pathname.includes('/data/')) {
    event.respondWith(
      caches.open(CACHE_NAME).then((cache) =>
        cache.match(req).then((cached) => {
          const networkFetch = fetch(req)
            .then((res) => {
              if (res && res.ok) {
                cache.put(req, res.clone());
              }
              return res;
            })
            .catch(() => cached);
          return cached || networkFetch;
        })
      )
    );
    return;
  }

  // アプリ本体（HTML / JS / CSS / Cesium 静的アセット）は Network First + Cache Fallback
  event.respondWith(
    fetch(req)
      .then((res) => {
        if (res && res.ok) {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(req, copy));
        }
        return res;
      })
      .catch(() => caches.match(req))
  );
});
