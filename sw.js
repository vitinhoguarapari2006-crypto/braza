/* ============================================================================
 * BRAZA · Service Worker — funcionamento offline (PWA)
 * Estratégia:
 *   - App shell (HTML/CSS/JS/ícones): cache-first (carrega instantâneo, offline).
 *   - Supabase (dados/API): network-only (os dados já têm cache próprio no app
 *     via localStorage; nunca servimos respostas de API do cache).
 * ========================================================================= */
const CACHE = 'braza-v1';
const SHELL = [
  './',
  './index.html',
  './css/styles.css',
  './js/config.js',
  './js/calc.js',
  './js/app.js',
  './manifest.json',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable.png',
  'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/dist/umd/supabase.js',
  'https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Poppins:wght@600;700&display=swap'
];

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(CACHE).then((c) => Promise.allSettled(SHELL.map((u) => c.add(u))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // Nunca cacheia chamadas ao Supabase nem à API da IA (dados sempre frescos).
  if (url.hostname.endsWith('.supabase.co') || url.hostname === 'api.anthropic.com') {
    return; // deixa ir direto pra rede
  }

  // App shell + fontes: cache-first, com atualização em segundo plano.
  e.respondWith(
    caches.match(req).then((cached) => {
      const network = fetch(req).then((res) => {
        if (res && res.status === 200 && (url.origin === location.origin ||
            url.hostname === 'fonts.gstatic.com' || url.hostname === 'fonts.googleapis.com' ||
            url.hostname === 'cdn.jsdelivr.net')) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(req, copy));
        }
        return res;
      }).catch(() => cached);
      return cached || network;
    })
  );
});
