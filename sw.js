const CACHE_NAME = "flashcards-v9";
const PRECACHE_URLS = [
  "./index.html",
  "./styles.css",
  "./app.js",
  "./db.js",
  "./manifest.webmanifest",
  "./icon.svg",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(PRECACHE_URLS))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  const networkFirstPaths = new Set([
    "/",
    "/index.html",
    "/styles.css",
    "/app.js",
    "/db.js",
    "/manifest.webmanifest",
  ]);

  const shouldNetworkFirst =
    request.mode === "navigate" || networkFirstPaths.has(url.pathname) || PRECACHE_URLS.includes(url.pathname);

  const fetchAndCache = async () => {
    const response = await fetch(request);
    if (response && response.ok) {
      const copy = response.clone();
      event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.put(request, copy)));
    }
    return response;
  };

  if (request.mode === "navigate") {
    event.respondWith(fetchAndCache().catch(() => caches.match("./index.html")));
    return;
  }

  if (shouldNetworkFirst) {
    event.respondWith(fetchAndCache().catch(() => caches.match(request)));
    return;
  }

  event.respondWith(caches.match(request).then((cached) => cached || fetchAndCache()));
});
