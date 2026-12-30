// Sintaxe dos arquivos do app, manifest e regras estáticas de segurança (sem rede, sem dados reais).
const fs = require('fs'), path = require('path'), vm = require('vm');
const RAIZ = path.resolve(__dirname, '..');
let oks = 0, falhas = 0;
const ok = function (c, m) { if (c) oks++; else falhas++; console.log((c ? '  OK  ' : '  FALHOU ') + m); };

const app = fs.readdirSync(RAIZ).filter(function (f) { return /\.js$/.test(f) && f !== 'dados.js'; });
app.forEach(function (f) {
  try { new vm.Script(fs.readFileSync(path.join(RAIZ, f), 'utf8'), { filename: f }); ok(true, 'sintaxe ' + f); }
  catch (e) { ok(false, 'sintaxe ' + f + ': ' + e.message); }
});
['ferramentas', 'testes', path.join('testes', 'lib'), path.join('testes', 'fixtures')].forEach(function (d) {
  fs.readdirSync(path.join(RAIZ, d)).filter(function (f) { return /\.js$/.test(f); }).forEach(function (f) {
    try { new vm.Script(fs.readFileSync(path.join(RAIZ, d, f), 'utf8').replace(/^#!.*/, ''), { filename: f }); ok(true, 'sintaxe ' + path.join(d, f)); }
    catch (e) { ok(false, 'sintaxe ' + path.join(d, f) + ': ' + e.message); }
  });
});
try { JSON.parse(fs.readFileSync(path.join(RAIZ, 'manifest.json'), 'utf8')); ok(true, 'manifest.json válido'); } catch (e) { ok(false, 'manifest.json: ' + e.message); }

// nada do app carrega código de fora (CDN) — AIS-FC-06
const fontes = app.concat(['index.html', 'sw.js']).filter(function (f, i, a) { return a.indexOf(f) === i; });
const cdn = fontes.filter(function (f) { return /cdn\.jsdelivr|unpkg\.com|cdnjs|googleapis\.com\/ajax|https?:\/\/[^'"\s]*\.(m?js)(['"?]|$)/i.test(fs.readFileSync(path.join(RAIZ, f), 'utf8')); });
ok(cdn.length === 0, 'nenhum script carregado de CDN' + (cdn.length ? ': ' + cdn.join(', ') : ''));
const html = fs.readFileSync(path.join(RAIZ, 'index.html'), 'utf8');
ok(/http-equiv="Content-Security-Policy"/.test(html) && /script-src 'self'/.test(html) && !/script-src[^;]*(https?:|'unsafe-inline'|'unsafe-eval')/.test(html), 'index.html tem CSP sem script externo, inline ou eval');
ok(!/\son[a-z]+\s*=/i.test(html.replace(/<svg[\s\S]*?<\/svg>/, '')), 'index.html sem manipulador de evento inline');
// PDF.js corrigido e sem eval — AIS-FC-01
const ext = fs.readFileSync(path.join(RAIZ, 'extrato.js'), 'utf8');
ok(/isEvalSupported:\s*false/.test(ext), 'PDF.js chamado com isEvalSupported: false');
const versoes = fs.existsSync(path.join(RAIZ, 'vendor', 'VERSOES.md')) ? fs.readFileSync(path.join(RAIZ, 'vendor', 'VERSOES.md'), 'utf8') : '';
const vpdf = (versoes.match(/pdfjs-dist\s*\|\s*(\d+)\.(\d+)\.(\d+)/) || []).slice(1).map(Number);
ok(vpdf.length === 3 && (vpdf[0] > 4 || (vpdf[0] === 4 && (vpdf[1] > 2 || (vpdf[1] === 2 && vpdf[2] >= 67)))), 'PDF.js vendorizado em versão corrigida (>= 4.2.67): ' + (vpdf.join('.') || 'não encontrado'));
// service worker não guarda nada de fora — AIS-FC-07
const sw = fs.readFileSync(path.join(RAIZ, 'sw.js'), 'utf8');
ok(!/https?:\/\//.test(sw.replace(/\/\/[^\n]*/g, '')), 'sw.js sem endereço externo');
// V29-01: o activate só apaga caches com o prefixo do próprio app
const ativa = (sw.match(/addEventListener\('activate'[\s\S]*?\n\}\);/) || [''])[0];
ok(/indexOf\(PREFIXO_CACHE\) === 0 && k !== VERSAO/.test(ativa) && /const PREFIXO_CACHE = 'financas-casa-'/.test(sw) && /const VERSAO = 'financas-casa-/.test(sw), 'sw.js: activate só apaga caches "financas-casa-*" antigos');
ok(!/indexedDB/i.test(sw.replace(/\/\/[^\n]*/g, '')), 'sw.js não toca em IndexedDB');
// V29-01: sem "Apagar dados deste aparelho" nem limpeza ampla de armazenamento no app
const semComentario = function (t) { return t.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/[^\n]*/g, '$1'); };
const ruins = [];
app.concat(['index.html']).forEach(function (f) {
  if (f === 'sw.js') return;
  const t = semComentario(fs.readFileSync(path.join(RAIZ, f), 'utf8'));
  [/apagarTudo/, /apagarLocal/, /App\.apagando/, /Sync\.esquecer/, /sessionStorage\.clear/, /localStorage\.clear/, /caches\.delete/, /deleteDatabase/, /indexedDB\.databases/, /Apagar dados deste aparelho/i]
    .forEach(function (re) { if (re.test(t)) ruins.push(f + ' ' + re.source); });
});
ok(!ruins.length, 'app sem "Apagar dados deste aparelho" nem limpeza ampla de localStorage/sessionStorage/Cache/IndexedDB' + (ruins.length ? ' (' + ruins.join('; ') + ')' : ''));
// workflows com Actions fixadas por SHA e tempo limite — AIS-FC-12
const wf = path.join(RAIZ, '.github', 'workflows');
fs.readdirSync(wf).forEach(function (f) {
  const t = fs.readFileSync(path.join(wf, f), 'utf8').split(/\r?\n/).filter(function (l) { return !/^\s*#/.test(l); }).join('\n');
  const usos = t.match(/uses:\s*\S+/g) || [];
  ok(usos.every(function (u) { return /@[0-9a-f]{40}\b/.test(u); }), f + ': Actions fixadas por SHA');
  ok(/timeout-minutes:\s*\d+/.test(t), f + ': timeout-minutes definido');
  ok(!/actions:\s*write|contents:\s*write/.test(t), f + ': sem permissão de escrita');
});

console.log('RESULTADO teste-sintaxe: ' + oks + ' OK, ' + falhas + ' FALHOU');
process.exit(falhas ? 1 : 0);
