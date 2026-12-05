// Service worker: guarda a app no dispositivo para abrir sem internet.
// NÃO guarda respostas da base de dados nem da TMDB (só os ficheiros da app e os posters).
const VERSION = 'filmes-v2.3.0';
const SHELL = ['./', './index.html', './styles.css', './app.js', './config.js', './i18n.js', './festas.js', './vendor/supabase.js',
  './manifest.webmanifest', './icons/icon.svg', './icons/icon-192.png', './icons/icon-512.png', './icons/apple-touch-icon.png', './fonts/inter.woff2', './icons/icon-maskable-512.png'];
const IMG_CACHE = 'filmes-img-v1';
const IMG_MAX = 400;

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== VERSION && k !== IMG_CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

async function trimImages() {
  const c = await caches.open(IMG_CACHE);
  const keys = await c.keys();
  for (let i = 0; i < keys.length - IMG_MAX; i++) await c.delete(keys[i]);
}

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // Posters da TMDB: usa a cópia guardada se existir (para ver offline)
  if (url.origin === 'https://image.tmdb.org') {
    e.respondWith(caches.open(IMG_CACHE).then(async (c) => {
      const hit = await c.match(req);
      if (hit) return hit;
      try {
        const res = await fetch(req);
        if (res.ok || res.type === 'opaque') { c.put(req, res.clone()); trimImages(); }
        return res;
      } catch { return new Response('', { status: 504 }); }
    }));
    return;
  }

  // Ficheiros da própria app: rede primeiro (para receber atualizações), cópia guardada se offline
  if (url.origin === self.location.origin) {
    e.respondWith(fetch(req).then((res) => {
      if (res.ok) { const copy = res.clone(); caches.open(VERSION).then((c) => c.put(req, copy)); }
      return res;
    }).catch(async () => (await caches.match(req)) || (req.mode === 'navigate' ? caches.match('./index.html') : new Response('', { status: 504 }))));
  }
  // Tudo o resto (Supabase, etc.) vai direto à rede, sem cache.
});
