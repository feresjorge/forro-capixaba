const VERSION = new URL(self.location.href).searchParams.get("v") || "v0";

const CACHE_NAME = `forro-capixaba-${VERSION}`;

const IMAGE_CACHE = "forro-capixaba-imagens";

const MAX_IMAGES = 200;

const APP_SHELL = [ "./", "./index.html" ];

self.addEventListener("install", event => {
  self.skipWaiting();
  event.waitUntil(caches.open(CACHE_NAME).then(cache => cache.addAll(APP_SHELL.map(path => new Request(path, {
    cache: "no-cache"
  })))).catch(() => {}));
});

self.addEventListener("activate", event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key !== CACHE_NAME && key !== IMAGE_CACHE).map(key => caches.delete(key)))).then(() => self.clients.claim()));
});

async function trimImages(cache) {
  const keys = await cache.keys();
  await Promise.all(keys.slice(0, Math.max(0, keys.length - MAX_IMAGES)).map(key => cache.delete(key)));
}

async function refreshImage(cache, req, cached) {
  const etag = cached && cached.headers.get("etag");
  const res = etag ? await fetch(req.url, {
    headers: {
      "If-None-Match": etag
    },
    cache: "no-store"
  }) : await fetch(req, {
    cache: "no-cache"
  });
  if (res.status === 304) return cached;
  if (res.ok) {
    const tag = r => r.headers.get("etag") || r.headers.get("last-modified");
    if (!cached || !tag(res) || tag(res) !== tag(cached)) {
      await cache.put(req, res.clone());
      await trimImages(cache);
    }
  } else if (cached && (res.status === 404 || res.status === 410)) {
    await cache.delete(req);
  }
  return res;
}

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
  if (req.destination === "image") {
    const work = caches.open(IMAGE_CACHE).then(async cache => {
      const cached = await cache.match(req);
      return {
        cached: cached,
        fresh: refreshImage(cache, req, cached)
      };
    });
    event.waitUntil(work.then(({fresh: fresh}) => fresh).catch(() => {}));
    event.respondWith(work.then(({cached: cached, fresh: fresh}) => {
      if (!cached) return fresh;
      fresh.catch(() => {});
      return cached;
    }));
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
