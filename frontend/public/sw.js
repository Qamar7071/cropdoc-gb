/* CropDoc GB service worker: makes the app installable and useful without a connection.

   What works offline (after it was opened once with a connection):
   * the app itself (pages, scripts, styles, icons, example, library and banner photos),
   * farming knowledge: crops, tips, disease library, translations ("stale while revalidate": shown at once from
     the phone, refreshed in the background when online),
   * scan reports already opened ("network first": the newest when online, the saved copy when offline).
   Never cached: predictions, the assistant, farm sync and every other request that changes data. Disease
   detection needs the server and is never claimed to work offline. */
const SHELL_CACHE = "cropdoc-shell-v6";
const DATA_CACHE = "cropdoc-data-v1";
const EXTRAS = ["/manifest.webmanifest", "/icons/logo.svg", "/icons/icon-192.png"];
/** A page that takes longer than this opens from the phone's copy; the new version is saved for next time. */
const SLOW_PAGE_MS = 3000;
/** Our files do not differ by request headers, so a "Vary" header must not hide a saved copy. */
const ANY = { ignoreVary: true };
const KNOWLEDGE = /^\/api\/(crops|tips|diseases|model|i18n)(\/|$)/;
const REPORTS = /^\/api\/scans(\/|$)/;

self.addEventListener("install", (event) => {
  event.waitUntil(
    fetch("/")
      .then((response) => {
        if (!response.ok) throw new Error("app page not available");
        return saveShell(response);
      })
      .then(() => caches.open(SHELL_CACHE))
      .then((cache) => cache.addAll(EXTRAS))
      .then(() => self.skipWaiting()),
  );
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

/** Save the app page together with the script and style files it names. The page is stored last: a saved page
    whose files are missing would open as an empty screen. */
async function saveShell(response) {
  const html = await response.text();
  if (!html.includes('id="root"')) return; // some other page (for example the API docs)
  const cache = await caches.open(SHELL_CACHE);
  const files = [...html.matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g)].map((match) => match[1]);
  await Promise.all(files.map(async (file) => (await cache.match(file, ANY)) || cache.add(file)));
  await cache.put("/", new Response(html, { headers: { "Content-Type": "text/html; charset=utf-8" } }));
}

/** Pages: the newest from the network, or the saved app when offline or when the connection is very slow. */
function openPage(event) {
  const network = fetch(event.request);
  event.waitUntil(network.then((response) => (response.ok ? saveShell(response.clone()) : undefined)).catch(() => undefined));
  const slow = new Promise((resolve) => setTimeout(resolve, SLOW_PAGE_MS, null));
  return Promise.race([network.catch(() => null), slow]).then(
    (response) => response || caches.match("/", ANY).then((saved) => saved || network),
  );
}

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
  return caches.match(request, ANY).then(
    (hit) =>
      hit ||
      fetch(request).then((response) => {
        if (response.ok) {
          // only good answers: a saved "not found" would break the app until the cache is cleared
          const copy = response.clone();
          caches.open(SHELL_CACHE).then((cache) => cache.put(request, copy));
        }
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
    event.respondWith(openPage(event)); // every address opens the same app page, which then routes itself
    return;
  }
  if (/^\/(assets|examples|library|icons|photos)\//.test(url.pathname)) event.respondWith(cacheFirst(event.request));
});
