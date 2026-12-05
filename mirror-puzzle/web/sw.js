// 오프라인 캐시. 빌드할 때 VERSION 과 FILES 가 채워진다 (scripts/build-web.js).
// 새 버전을 올리면 이 파일 내용이 바뀌어 브라우저가 새 캐시를 받고, 다음에 열 때부터 새 버전이 나온다.
const VERSION = '__VERSION__';
const FILES = __FILES__;

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('mirror-') && k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  e.respondWith(
    caches.open(VERSION).then(async (c) => {
      // 페이지 이동은 늘 게임 화면(index.html)으로
      const hit = await c.match(req.mode === 'navigate' ? './' : req, { ignoreSearch: true });
      return hit || fetch(req);
    })
  );
});
