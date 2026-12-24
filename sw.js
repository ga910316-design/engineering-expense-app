
const CACHE_NAME = "engineering-expense-v5";

const FILES_TO_CACHE = [
    "./index.html",
    "./db.js",
    "./manifest.json",
    "./icons/icon-192.png",
    "./icons/icon-512.png"
];

// 第一次安裝時，將平台檔案存入快取
self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return cache.addAll(FILES_TO_CACHE);
    })
  );

  self.skipWaiting();
});

// 啟用新版時，清除舊版快取
self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) => {
      return Promise.all(
        keys
          .filter((key) =>
    key.startsWith("engineering-expense-") &&
    key !== CACHE_NAME
)
          .map((key) => caches.delete(key))
      );
    })
  );

  self.clients.claim();
});

// 優先使用快取，沒有快取時才向網路取得
self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;

  const url = new URL(event.request.url);

  if (url.origin !== self.location.origin) return;

  event.respondWith(
    caches.match(event.request).then((cachedResponse) => {
      if (cachedResponse) {
        return cachedResponse;
      }

      return fetch(event.request);
    })
  );
});
