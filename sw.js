
const CACHE_NAME = "engineering-expense-v7";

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


// 網頁採網路優先，其他資源採快取優先
self.addEventListener("fetch", (event) => {
    if (event.request.method !== "GET") return;

    const url = new URL(event.request.url);

    if (url.origin !== self.location.origin) return;

    event.respondWith((async () => {
        const cache = await caches.open(CACHE_NAME);

        // 網頁：優先取得最新版本
        if (event.request.mode === "navigate") {
            try {
                const response = await fetch(event.request, {
                    cache: "no-cache"
                });

                if (response.ok) {
                    await cache.put(
                        event.request,
                        response.clone()
                    );
                }

                return response;
            } catch (error) {
                return await cache.match(event.request)
                    || await cache.match("./index.html")
                    || Response.error();
            }
        }

        // 其他資源：優先使用快取
        const cachedResponse = await cache.match(event.request);

        if (cachedResponse) {
            return cachedResponse;
        }

        return fetch(event.request);
    })());
});

