/* 品川区 3D防災マップ 災害時オフライン対応 Service Worker
 * - アプリシェルおよびローカル公式データ（/data/*）: Network First + Cache Fallback
 *   （オンライン時は常に最新版を取得し、災害時オフラインのみキャッシュから復元）
 * - 外部タイル・Firebase Auth / Firestore は干渉せず素通し
 */
const CACHE_NAME = 'shinagawa-bousai-v4';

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

  // アプリ本体およびローカル公式データ（/data/ 配下）はすべて Network First + Cache Fallback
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
