// Service worker do Forró Capixaba.
// Coloque este arquivo na RAIZ do site, na mesma pasta do index.html
// (ex.: junto ao CNAME, no repositório do GitHub Pages).
//
// Estratégia:
// - index.html / navegação: "network-first" — tenta sempre buscar a versão
//   mais nova (pois a agenda muda com frequência); se estiver offline, usa
//   a última versão guardada em cache.
// - Demais arquivos do mesmo domínio (flyers, logos, ícones, manifest):
//   "cache-first" — não mudam depois de publicados, então usar o cache
//   direto é mais rápido e funciona offline.
// - Qualquer coisa de outro domínio (Tailwind, fontes do Google, GoatCounter
//   etc.) não passa pelo cache: vai direto para a rede, como de costume.

const VERSION = new URL(self.location.href).searchParams.get('v') || 'v0';
const CACHE_NAME = `forro-capixaba-${VERSION}`;
const APP_SHELL = ['./', './index.html'];

self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(APP_SHELL))
      .catch(() => {
        // Se o site ainda não está em HTTPS ou algo falhar aqui, o site
        // continua funcionando normalmente, só sem cache nesta instalação.
      })
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // deixa domínios externos seguirem o caminho normal

  const isAppShell = req.mode === 'navigate' || url.pathname.endsWith('/index.html') || url.pathname === '/';

  if (isAppShell) {
    event.respondWith(
      fetch(req)
        .then((res) => {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(req, copy));
          return res;
        })
        .catch(() => caches.match(req).then((cached) => cached || caches.match('./index.html')))
    );
    return;
  }

  event.respondWith(
    caches.match(req).then((cached) => {
      if (cached) return cached;
      return fetch(req).then((res) => {
        const copy = res.clone();
        caches.open(CACHE_NAME).then((cache) => cache.put(req, copy));
        return res;
      });
    })
  );
});
