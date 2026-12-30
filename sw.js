/* Service worker: deixa o app abrir sem internet.
   Guarda SÓ arquivos do próprio app, de uma lista fechada (AIS-FC-07). GitHub, CallMeBot, WhatsApp e qualquer
   endereço de fora não são interceptados nem guardados; URL com parâmetro diferente de ?v= também não. */
const VERSAO = 'financas-casa-v30';
const PREFIXO_CACHE = 'financas-casa-'; // só caches com este prefixo são do Finanças Casa
const ESSENCIAIS = ['', 'index.html', 'dados.js', 'styles.css', 'core.js', 'sync.js', 'app.js', 'cartoes.js', 'outros.js', 'dash.js', 'avisos.js',
  'historico.js', 'ocr.js', 'extrato.js', 'notas.js', 'reembolsos.js', 'senhas.js', 'iniciar.js', 'manifest.json', 'icon.svg', 'icon-192.png', 'icon-512.png',
  'vendor/chartjs/chart.umd.js'];
// grandes: só entram no cache depois do primeiro uso (PDF e foto)
const SOB_DEMANDA = ['vendor/pdfjs/pdf.min.mjs', 'vendor/pdfjs/pdf.worker.min.mjs', 'vendor/tesseract/tesseract.min.js', 'vendor/tesseract/worker.min.js',
  'vendor/tesseract-core/tesseract-core-simd-lstm.wasm.js', 'vendor/tesseract-core/tesseract-core-lstm.wasm.js', 'vendor/tessdata/por.traineddata.gz'];
const PERMITIDOS = new Set(ESSENCIAIS.concat(SOB_DEMANDA));
const BASE = new URL('./', self.location.href).pathname;

// Caminho do arquivo do app (sem a query) ou null se a URL não pode ser guardada
function chave(u) {
  if (u.origin !== self.location.origin || !u.pathname.startsWith(BASE)) return null;
  for (const k of u.searchParams.keys()) if (k !== 'v') return null;
  const p = u.pathname.slice(BASE.length);
  return PERMITIDOS.has(p) ? p : null;
}
const urlDe = function (p) { return new URL(BASE + p, self.location.origin).href; };

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(VERSAO).then(function (c) {
    return Promise.all(ESSENCIAIS.map(function (p) { return fetch(urlDe(p), { cache: 'no-store' }).then(function (r) { if (r.ok) return c.put(urlDe(p), r); }).catch(function () {}); }));
  }));
  self.skipWaiting();
});
self.addEventListener('activate', function (e) {
  // apaga só os caches ANTIGOS do próprio Finanças Casa (prefixo "financas-casa-"). Outros apps da mesma origem
  // (paulorobert-png.github.io) têm caches e IndexedDB próprios, que nunca são tocados aqui (V29-01).
  e.waitUntil(caches.keys().then(function (ks) {
    return Promise.all(ks.filter(function (k) { return k.indexOf(PREFIXO_CACHE) === 0 && k !== VERSAO; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});
self.addEventListener('fetch', function (e) {
  const req = e.request;
  if (req.method !== 'GET') return;
  const p = chave(new URL(req.url));
  if (p == null) return; // fora da lista: segue direto para a rede, sem cache
  e.respondWith(fetch(req).then(function (r) {
    if (r.ok && r.type === 'basic') { const copia = r.clone(); caches.open(VERSAO).then(function (c) { c.put(urlDe(p), copia); }); }
    return r;
  }).catch(function () {
    return caches.open(VERSAO).then(function (c) { return c.match(urlDe(p)).then(function (r) { return r || (req.mode === 'navigate' ? c.match(urlDe('index.html')) : Response.error()); }); });
  }));
});

// toque na notificação abre o app
self.addEventListener('notificationclick', function (e) {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (cs) {
    for (const c of cs) { if ('focus' in c) return c.focus(); }
    return self.clients.openWindow('./');
  }));
});
