const VERSION = new URL(self.location.href).searchParams.get("v") || "v0";

const CACHE_NAME = `forro-capixaba-${VERSION}`;

const APP_SHELL = [ "./", "./index.html" ];

self.addEventListener("install", event => {
  self.skipWaiting();
  event.waitUntil(caches.open(CACHE_NAME).then(cache => cache.addAll(APP_SHELL.map(path => new Request(path, {
    cache: "no-cache"
  })))).catch(() => {}));
});

self.addEventListener("activate", event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key !== CACHE_NAME).map(key => caches.delete(key)))).then(() => self.clients.claim()));
});

self.addEventListener("fetch", event => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  const isAppShell = req.mode === "navigate" || url.pathname.endsWith("/index.html") || url.pathname === "/";
  if (isAppShell) {
    event.respondWith((req.mode === "navigate" ? fetch(req, {
      cache: "no-cache"
    }) : fetch(req)).then(res => {
      if (res.ok) {
        const copy = res.clone();
        caches.open(CACHE_NAME).then(cache => cache.put(req, copy));
      }
      return res;
    }).catch(() => caches.match(req).then(cached => cached || caches.match("./index.html"))));
    return;
  }
  event.respondWith(caches.match(req).then(cached => {
    if (cached) return cached;
    return fetch(req).then(res => {
      if (res.ok) {
        const copy = res.clone();
        caches.open(CACHE_NAME).then(cache => cache.put(req, copy));
      }
      return res;
    });
  }));
});
