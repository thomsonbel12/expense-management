// Registered as /sw.js?v=<build id> (RegisterSW): every deploy gets its own cache, and
// activate deletes the caches of earlier deploys.
// Cache-first for static assets only; pages and data always go to the network, and a page
// that cannot load offline shows /offline.html instead of the browser's error.
const VERSION = new URL(self.location.href).searchParams.get("v") || "dev";
const CACHE = `vhy-${VERSION}`;
const OFFLINE = "/offline.html";
const STATIC = /^\/(_next\/static\/|icons\/|scenes\/)/;

self.addEventListener("install", (e) => {
  e.waitUntil(
    caches.open(CACHE)
      .then((c) => c.add(OFFLINE))
      .then(() => self.skipWaiting()),
  );
});
self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});
self.addEventListener("fetch", (e) => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method !== "GET" || url.origin !== self.location.origin) return;
  if (req.mode === "navigate") {
    e.respondWith(fetch(req).catch(() => caches.match(OFFLINE)));
    return;
  }
  if (!STATIC.test(url.pathname)) return;
  e.respondWith(
    caches.match(req).then(
      (hit) =>
        hit ||
        fetch(req).then((res) => {
          if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
          return res;
        }),
    ),
  );
});
