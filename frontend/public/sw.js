/* CropDoc GB service worker: makes the app installable and useful without a connection.

   What works offline (after it was opened once with a connection):
   * the app itself (pages, scripts, styles, icons, example and library photos),
   * farming knowledge: crops, tips, disease library, translations ("stale while revalidate": shown at once from
     the phone, refreshed in the background when online),
   * scan reports already opened ("network first": the newest when online, the saved copy when offline).
   Never cached: predictions, the assistant, farm sync and every other request that changes data. Disease
   detection needs the server and is never claimed to work offline. */
const SHELL_CACHE = "cropdoc-shell-v4";
const DATA_CACHE = "cropdoc-data-v1";
const SHELL = ["/", "/manifest.webmanifest", "/icons/logo.svg", "/icons/icon-192.png"];
const KNOWLEDGE = /^\/api\/(crops|tips|diseases|model|i18n)(\/|$)/;
const REPORTS = /^\/api\/scans(\/|$)/;

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(SHELL_CACHE).then((cache) => cache.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  const keep = [SHELL_CACHE, DATA_CACHE];
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => !keep.includes(k)).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

function staleWhileRevalidate(request) {
  return caches.open(DATA_CACHE).then((cache) =>
    cache.match(request).then((hit) => {
      const fresh = fetch(request)
        .then((response) => {
          if (response.ok) cache.put(request, response.clone());
          return response;
        })
        .catch(() => hit);
      return hit || fresh;
    }),
  );
}

function networkFirst(request) {
  return fetch(request)
    .then((response) => {
      if (response.ok) {
        const copy = response.clone();
        caches.open(DATA_CACHE).then((cache) => cache.put(request, copy));
      }
      return response;
    })
    .catch(() => caches.match(request).then((hit) => hit || Response.error()));
}

function cacheFirst(request) {
  return caches.match(request).then(
    (hit) =>
      hit ||
      fetch(request).then((response) => {
        const copy = response.clone();
        caches.open(SHELL_CACHE).then((cache) => cache.put(request, copy));
        return response;
      }),
  );
}

self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== "GET" || url.origin !== location.origin) return;
  if (url.pathname.startsWith("/api/")) {
    if (KNOWLEDGE.test(url.pathname)) event.respondWith(staleWhileRevalidate(event.request));
    else if (REPORTS.test(url.pathname)) event.respondWith(networkFirst(event.request));
    return; // everything else (health, weather, farm photos …) goes straight to the network
  }
  if (event.request.mode === "navigate") {
    // network first for pages, fall back to the cached app shell when offline (the app then routes itself)
    event.respondWith(fetch(event.request).catch(() => caches.match("/")));
    return;
  }
  if (/^\/(assets|examples|library|icons)\//.test(url.pathname)) event.respondWith(cacheFirst(event.request));
});
