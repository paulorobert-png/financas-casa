/* Service worker: deixa o app abrir sem internet (os dados já ficam no aparelho). */
const CACHE = 'financas-casa-v22';
const ARQUIVOS = ['./', 'index.html', 'dados.js', 'styles.css', 'core.js', 'sync.js', 'app.js', 'cartoes.js', 'outros.js', 'dash.js', 'avisos.js', 'historico.js', 'ocr.js', 'extrato.js', 'notas.js', 'reembolsos.js', 'iniciar.js', 'manifest.json', 'icon.svg', 'icon-192.png', 'icon-512.png',
  'https://cdn.jsdelivr.net/npm/chart.js@4.4.1/dist/chart.umd.min.js'];

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) { return Promise.all(ARQUIVOS.map(function (u) { return c.add(u).catch(function () {}); })); }));
  self.skipWaiting();
});
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (ks) { return Promise.all(ks.filter(function (k) { return k !== CACHE; }).map(function (k) { return caches.delete(k); })); }));
  self.clients.claim();
});
self.addEventListener('fetch', function (e) {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.hostname === 'api.github.com' || url.hostname.endsWith('githubusercontent.com')) return; // sincronização sempre na rede
  if (url.origin === location.origin) {
    // rede primeiro (pega versão nova), cache se estiver offline
    e.respondWith(fetch(req).then(function (r) {
      const copia = r.clone(); caches.open(CACHE).then(function (c) { c.put(req, copia); });
      return r;
    }).catch(function () { return caches.match(req).then(function (r) { return r || caches.match('index.html'); }); }));
  } else {
    e.respondWith(caches.match(req).then(function (r) { return r || fetch(req).then(function (r2) { const cp = r2.clone(); caches.open(CACHE).then(function (c) { c.put(req, cp); }); return r2; }); }));
  }
});

// toque na notificação abre o app
self.addEventListener('notificationclick', function (e) {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (cs) {
    for (const c of cs) { if ('focus' in c) return c.focus(); }
    return self.clients.openWindow('./');
  }));
});
