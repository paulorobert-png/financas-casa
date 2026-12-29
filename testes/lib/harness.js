// Base dos testes de navegador (AIS-FC-10/13/14).
// - Serve o app a partir do repositório, mas entrega um dados.js SINTÉTICO no lugar do real.
// - Abre o Edge/Chrome headless com perfil temporário e páginas isoladas (cada uma é um "aparelho").
// - Intercepta TODA a rede da página: 127.0.0.1 segue; api.github.com e gist.githubusercontent.com vão para
//   um GitHub simulado em memória; qualquer outro endereço é bloqueado e registrado como falha.
// - Prints e perfis ficam só em %TEMP%\financas-casa-testes\<execução>\ (nunca no OneDrive).
const http = require('http'), fs = require('fs'), path = require('path'), os = require('os'), crypto = require('crypto');
const { spawn } = require('child_process');
const FX = require('../fixtures/estado-sintetico.js');

const RAIZ = path.resolve(__dirname, '..', '..');
const BASE_TMP = path.resolve(os.tmpdir(), 'financas-casa-testes');
const dormir = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };

function pastaExecucao(nome) {
  const dir = path.resolve(process.env.FC_RUN_DIR || path.join(BASE_TMP, 'avulso-' + Date.now() + '-' + process.pid, nome || ''));
  if (!dir.startsWith(BASE_TMP + path.sep)) throw new Error('Pasta de saída fora de ' + BASE_TMP + ': ' + dir);
  if (/onedrive/i.test(dir)) throw new Error('Pasta de saída dentro do OneDrive: ' + dir);
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

// ---------- servidor estático ----------
const TIPOS = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.wasm': 'application/wasm', '.gz': 'application/gzip', '.txt': 'text/plain', '.md': 'text/plain' };
function servidor(dadosJs) {
  const estado = { ligado: true, pedidos: [], dadosJs: dadosJs };
  const srv = http.createServer(function (q, r) {
    const p = decodeURIComponent((q.url || '/').split('?')[0]);
    estado.pedidos.push(p);
    if (!estado.ligado) { q.socket.destroy(); return; }
    if (p === '/dados.js') { r.writeHead(200, { 'Content-Type': 'text/javascript', 'Cache-Control': 'no-store' }); r.end(estado.dadosJs); return; }
    let f = path.resolve(RAIZ, '.' + p);
    if (!f.startsWith(RAIZ + path.sep) && f !== RAIZ) { r.writeHead(403); r.end(); return; }
    if (/[\\/](\.git|testes|ferramentas|node_modules)([\\/]|$)/.test(f.slice(RAIZ.length))) { r.writeHead(404); r.end(); return; }
    if (p.endsWith('/')) f = path.join(f, 'index.html');
    fs.readFile(f, function (e, d) {
      if (e) { r.writeHead(404); r.end(); return; }
      r.writeHead(200, { 'Content-Type': TIPOS[path.extname(f)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
      r.end(d);
    });
  });
  return new Promise(function (ok) {
    srv.listen(0, '127.0.0.1', function () {
      ok({ porta: srv.address().port, url: 'http://127.0.0.1:' + srv.address().port + '/', estado: estado,
        desligar: function () { estado.ligado = false; }, ligar: function () { estado.ligado = true; },
        trocarDados: function (js) { estado.dadosJs = js; }, // simula publicar um dados.js novo
        fechar: function () { return new Promise(function (r) { srv.close(function () { r(); }); if (srv.closeAllConnections) srv.closeAllConnections(); }); } });
    });
  });
}

// ---------- GitHub simulado ----------
function githubSimulado() {
  const gists = new Map();
  const G = { gists: gists, log: [], falhasDeRede: 0, offline: false, antesDeEscrever: null, tokens: [FX.SYNC.token], contador: 0 };
  const sha = function () { return crypto.randomBytes(20).toString('hex'); };
  function snapshot(g) { const f = {}; Object.keys(g.files).forEach(function (k) { f[k] = g.files[k]; }); return f; }
  function gistJson(g, versao) {
    const v = versao ? g.history.find(function (h) { return h.version === versao; }) : g.history[0];
    const files = {};
    Object.keys(v.files).forEach(function (k) {
      files[k] = { filename: k, content: v.files[k], size: v.files[k].length, truncated: false, raw_url: 'https://gist.githubusercontent.com/teste/' + g.id + '/raw/' + v.version + '/' + k };
    });
    return { id: g.id, public: false, description: g.description, files: files, updated_at: v.em, owner: { login: 'dono-sintetico' },
      history: g.history.map(function (h) { return { version: h.version, committed_at: h.em }; }) };
  }
  // grava uma versão nova (também usada pelo teste para simular "outro aparelho")
  G.escrever = function (id, files, descricao) {
    let g = gists.get(id);
    if (!g) { g = { id: id, description: descricao || '', files: {}, history: [] }; gists.set(id, g); }
    Object.keys(files).forEach(function (k) { if (files[k] == null) delete g.files[k]; else g.files[k] = files[k]; });
    g.history.unshift({ version: sha(), em: new Date(Date.UTC(2026, 0, 1) + (++G.contador) * 1000).toISOString(), files: snapshot(g) });
    return g;
  };
  G.criarComo = function (id, conteudo) { return G.escrever(id, { 'financas-casa.json': conteudo }, 'Finanças Casa (dados do app)'); };
  G.ler = function (id, arq) { const g = gists.get(id); return g && g.files[arq || 'financas-casa.json']; };
  G.tratar = async function (req, corpo) {
    const u = new URL(req.url), m = req.method;
    G.log.push(m + ' ' + u.host + u.pathname);
    if (G.offline) return { rede: true };
    if (G.falhasDeRede > 0) { G.falhasDeRede--; return { rede: true }; }
    if (m === 'OPTIONS') return { status: 204, corpo: '' };
    const json = function (st, o) { return { status: st, corpo: o == null ? '' : JSON.stringify(o), tipo: 'application/json' }; };
    if (u.host === 'gist.githubusercontent.com') {
      const p = u.pathname.split('/'); // /teste/<id>/raw/<versao>/<arquivo>
      const g = gists.get(p[2]); if (!g) return { status: 404, corpo: 'Not Found' };
      const v = g.history.find(function (h) { return h.version === p[4]; });
      if (!v || v.files[p[5]] == null) return { status: 404, corpo: 'Not Found' };
      return { status: 200, corpo: v.files[p[5]], tipo: 'text/plain' };
    }
    if (u.host !== 'api.github.com') return { status: 404, corpo: '' };
    const auth = (req.headers.Authorization || req.headers.authorization || '');
    const p = u.pathname.split('/').filter(Boolean); // gists, <id>, <versao>
    // conta dona do token (G.contas[token]; o padrão é a dona do Gist)
    if (p[0] === 'user' && !p[1] && m === 'GET') {
      const t = auth.replace(/^Bearer /, '');
      return G.tokens.indexOf(t) >= 0 ? json(200, { login: (G.contas || {})[t] || 'dono-sintetico' }) : json(401, { message: 'Bad credentials' });
    }
    if (p[0] !== 'gists') return json(404, { message: 'Not Found' });
    // como no GitHub: token revogado/errado dá 401 até na leitura; sem token, Gist secreto abre pelo ID
    const tokenOk = G.tokens.some(function (t) { return auth === 'Bearer ' + t; });
    if (auth && !tokenOk) return json(401, { message: 'Bad credentials' });
    if (m === 'GET' && p[1]) { const g = gists.get(p[1]); if (!g) return json(404, { message: 'Not Found' }); if (p[2] && !g.history.some(function (h) { return h.version === p[2]; })) return json(404, { message: 'Not Found' }); return json(200, gistJson(g, p[2])); }
    if (!tokenOk) return json(401, { message: 'Bad credentials' });
    // token fine-grained sem "Gists: Read and write": lê, mas não grava
    if ((G.semEscrita || []).some(function (t) { return auth === 'Bearer ' + t; })) return json(403, { message: 'Resource not accessible by personal access token' });
    const body = corpo ? JSON.parse(corpo) : {};
    if (G.antesDeEscrever && (m === 'PATCH' || m === 'POST')) { const f = G.antesDeEscrever; G.antesDeEscrever = null; await f(); }
    const files = {}; Object.keys(body.files || {}).forEach(function (k) { files[k] = body.files[k] == null ? null : body.files[k].content; });
    if (m === 'POST' && !p[1]) { const id = 'g' + crypto.randomBytes(8).toString('hex'); return json(201, gistJson(G.escrever(id, files, body.description))); }
    if (m === 'PATCH' && p[1]) {
      const g0 = gists.get(p[1]); if (!g0) return json(404, { message: 'Not Found' });
      // como no GitHub: mudar só a descrição não cria versão nova no histórico
      if (!Object.keys(files).length) { if (body.description != null) g0.description = body.description; return json(200, gistJson(g0)); }
      return json(200, gistJson(G.escrever(p[1], files)));
    }
    if (m === 'DELETE' && p[1]) { if (!gists.delete(p[1])) return json(404, { message: 'Not Found' }); return { status: 204, corpo: '' }; }
    return json(404, { message: 'Not Found' });
  };
  return G;
}

// ---------- navegador ----------
function acharNavegador() {
  const c = [process.env.FC_NAVEGADOR, 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
    'C:/Program Files/Google/Chrome/Application/chrome.exe', '/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium', '/usr/bin/chromium-browser', '/usr/bin/microsoft-edge'];
  const e = c.find(function (x) { return x && fs.existsSync(x); });
  if (!e) throw new Error('Nenhum Edge/Chrome encontrado (defina FC_NAVEGADOR)');
  return e;
}
function relogioScript(desvioMs) {
  return '(function(d){const D=Date;function F(){if(!(this instanceof F))return new D(D.now()+d).toString();return arguments.length?new D(...arguments):new D(D.now()+d);}' +
    'F.now=function(){return D.now()+d};F.parse=D.parse;F.UTC=D.UTC;F.prototype=D.prototype;window.Date=F;})(' + Number(desvioMs) + ');';
}

async function iniciar(nome, opcoes) {
  opcoes = opcoes || {};
  const inicio = Date.now();
  const dir = pastaExecucao(nome);
  const prints = path.join(dir, 'prints'); fs.mkdirSync(prints, { recursive: true });
  const H = { nome: nome, dir: dir, oks: 0, falhas: 0, FX: FX, dormir: dormir, github: githubSimulado(), paginas: [], externos: [] };
  H.ok = function (c, msg) { if (c) H.oks++; else H.falhas++; console.log((c ? '  OK  ' : '  FALHOU ') + msg); return !!c; };
  const limite = setTimeout(function () { console.log('TEMPO ESGOTADO em ' + nome + ' (' + Math.round((Date.now() - inicio) / 1000) + ' s)'); H.falhas++; H.fim(3); }, opcoes.limiteMs || 15 * 60 * 1000);

  H.dadosJs = await FX.dadosJsSintetico(opcoes.estado, opcoes.dados);
  H.srv = await servidor(H.dadosJs);
  const perfil = path.join(dir, 'perfil');
  const args = ['--headless=new', '--remote-debugging-port=0', '--user-data-dir=' + perfil, '--no-first-run', '--no-default-browser-check', '--disable-gpu',
    '--disable-extensions', '--disable-background-networking', '--disable-component-update', '--disable-sync', '--disable-features=Translate,OptimizationHints', 'about:blank'];
  if (process.platform === 'linux') args.push('--no-sandbox');
  H.proc = spawn(acharNavegador(), args, { stdio: 'ignore' });
  let porta = null, caminho = null;
  for (let i = 0; i < 240 && !porta; i++) {
    try { const l = fs.readFileSync(path.join(perfil, 'DevToolsActivePort'), 'utf8').split(/\r?\n/); if (l[1]) { porta = l[0]; caminho = l[1]; } } catch (e) { /* ainda abrindo */ }
    if (!porta) await dormir(250);
  }
  if (!porta) throw new Error('O navegador não abriu a porta de depuração');
  const ws = H.ws = new WebSocket('ws://127.0.0.1:' + porta + caminho);
  await new Promise(function (ok, erro) { ws.onopen = ok; ws.onerror = function () { erro(new Error('não conectei no navegador')); }; });
  let seq = 0; const pend = {}; const ouvintes = {};
  ws.onmessage = function (m) {
    const d = JSON.parse(m.data);
    if (d.id && pend[d.id]) { const p = pend[d.id]; delete pend[d.id]; if (d.error) p.erro(new Error(d.error.message)); else p.ok(d.result || {}); return; }
    const l = ouvintes[d.sessionId || '']; if (l) l(d.method, d.params || {}, d.sessionId);
  };
  H.cdp = function (method, params, sessionId) {
    return new Promise(function (ok, erro) { const id = ++seq; pend[id] = { ok: ok, erro: erro }; ws.send(JSON.stringify(Object.assign({ id: id, method: method, params: params || {} }, sessionId ? { sessionId: sessionId } : {}))); });
  };

  async function tratarRede(P, prm, sid) {
    const req = prm.request, u = new URL(req.url);
    try {
      if (u.hostname === '127.0.0.1' && +u.port === H.srv.porta) return await H.cdp('Fetch.continueRequest', { requestId: prm.requestId }, sid);
      if (u.hostname === 'api.github.com' || u.hostname === 'gist.githubusercontent.com') {
        let corpo = req.postData;
        if (corpo == null && req.hasPostData && prm.networkId) { try { corpo = (await H.cdp('Network.getRequestPostData', { requestId: prm.networkId }, sid)).postData; } catch (e) { corpo = null; } }
        const r = await H.github.tratar(req, corpo);
        if (r.rede) return await H.cdp('Fetch.failRequest', { requestId: prm.requestId, errorReason: 'InternetDisconnected' }, sid);
        return await H.cdp('Fetch.fulfillRequest', { requestId: prm.requestId, responseCode: r.status,
          responseHeaders: [{ name: 'Content-Type', value: r.tipo || 'text/plain' }, { name: 'Access-Control-Allow-Origin', value: '*' },
            { name: 'Access-Control-Allow-Headers', value: '*' }, { name: 'Access-Control-Allow-Methods', value: 'GET,POST,PATCH,DELETE,OPTIONS' }, { name: 'Cache-Control', value: 'no-store' }],
          body: Buffer.from(r.corpo || '', 'utf8').toString('base64') }, sid);
      }
      if (!(H.externoEsperado && H.externoEsperado.test(req.url))) { H.externos.push(req.url.slice(0, 120)); P.externos.push(req.url.slice(0, 120)); }
      else P.bloqueadosEsperados = (P.bloqueadosEsperados || 0) + 1;
      return await H.cdp('Fetch.failRequest', { requestId: prm.requestId, errorReason: 'BlockedByClient' }, sid);
    } catch (e) { /* a página pode ter fechado */ }
  }

  // Abre um "aparelho": contexto isolado (localStorage próprio), rede interceptada, relógio opcional.
  H.novaPagina = async function (op) {
    op = op || {};
    const ctx = (await H.cdp('Target.createBrowserContext', { disposeOnDetach: true })).browserContextId;
    // downloads (backup, dados.js novo) caem só na pasta temporária da execução, nunca em Downloads do usuário
    const baixados = path.join(dir, 'downloads'); fs.mkdirSync(baixados, { recursive: true });
    await H.cdp('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: baixados, browserContextId: ctx }).catch(function () {});
    const targetId = (await H.cdp('Target.createTarget', { url: 'about:blank', browserContextId: ctx })).targetId;
    const sid = (await H.cdp('Target.attachToTarget', { targetId: targetId, flatten: true })).sessionId;
    const P = { sid: sid, targetId: targetId, ctx: ctx, erros: [], externos: [], alvos: [], H: H };
    const ligarSessao = async function (s, ehPagina) {
      ouvintes[s] = function (met, prm, sessao) {
        if (met === 'Fetch.requestPaused') tratarRede(P, prm, sessao);
        else if (met === 'Runtime.exceptionThrown') P.erros.push(prm.exceptionDetails.exception ? prm.exceptionDetails.exception.description : prm.exceptionDetails.text);
        else if (met === 'Runtime.consoleAPICalled' && prm.type === 'error') P.erros.push(prm.args.map(function (a) { return a.value || a.description; }).join(' '));
        else if (met === 'Log.entryAdded' && prm.entry.level === 'error' && !/favicon/.test(prm.entry.url || '')) P.erros.push('[' + prm.entry.source + '] ' + prm.entry.text);
        else if (met === 'Target.attachedToTarget') {
          // workers (pdf.js, OCR) também passam pela mesma interceptação de rede
          const ws2 = prm.sessionId;
          P.alvos.push((prm.targetInfo || {}).type + ' ' + String((prm.targetInfo || {}).url || '').replace(/^.*\//, ''));
          ligarSessao(ws2, false).catch(function () {});
        }
      };
      if (!ehPagina) {
        // worker parado esperando o depurador: manda tudo em sequência sem esperar resposta (a ordem é mantida
        // pelo protocolo). Esperar cada resposta travava o service worker para sempre na instalação.
        H.cdp('Network.enable', {}, s).catch(function () {});
        H.cdp('Fetch.enable', { patterns: [{ urlPattern: '*' }] }, s).catch(function () {});
        H.cdp('Runtime.enable', {}, s).catch(function () {});
        H.cdp('Runtime.runIfWaitingForDebugger', {}, s).catch(function () {});
        return;
      }
      await H.cdp('Network.enable', {}, s).catch(function () {});
      await H.cdp('Fetch.enable', { patterns: [{ urlPattern: '*' }] }, s).catch(function () {});
      await H.cdp('Runtime.enable', {}, s).catch(function () {});
      if (ehPagina) {
        await H.cdp('Log.enable', {}, s);
        await H.cdp('Page.enable', {}, s);
        await H.cdp('Target.setAutoAttach', { autoAttach: true, waitForDebuggerOnStart: true, flatten: true }, s);
      }
    };
    await ligarSessao(sid, true);
    // relógio: "hoje" fixo (testes independem da data real) e/ou desvio extra (aparelho com relógio errado)
    const desvio = (op.hoje ? Date.parse(op.hoje) - Date.now() : 0) + (op.relogioMs || 0);
    if (desvio) await H.cdp('Page.addScriptToEvaluateOnNewDocument', { source: relogioScript(desvio) }, sid);
    P.cdp = function (m, p) { return H.cdp(m, p, sid); };
    // limite de 60 s por avaliação: uma promessa que nunca resolve vira falha do teste, não travamento
    P.ev = async function (expr) {
      let tm;
      const r = await Promise.race([P.cdp('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true }),
        new Promise(function (_, erro) { tm = setTimeout(function () { erro(new Error('JS sem resposta em 60 s: ' + expr.slice(0, 80))); }, 60000); })]).finally(function () { clearTimeout(tm); });
      if (r.exceptionDetails) throw new Error('JS: ' + (r.exceptionDetails.exception && r.exceptionDetails.exception.description || r.exceptionDetails.text));
      return r.result.value;
    };
    P.tela = function (w, h, mob) { return P.cdp('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: mob ? 2 : 1, mobile: !!mob }); };
    P.print = async function (n) { try { const r = await P.cdp('Page.captureScreenshot', { format: 'png' }); fs.writeFileSync(path.join(prints, n + '.png'), Buffer.from(r.data, 'base64')); } catch (e) { /* sem print */ } };
    P.ir = async function (caminho) { await P.cdp('Page.navigate', { url: H.srv.url + (caminho || 'index.html') }); await P.esperar("document.readyState==='complete' && !!window.App", 20000); };
    P.esperar = async function (expr, ms) { const t = Date.now(); while (Date.now() - t < (ms || 10000)) { try { if (await P.ev(expr)) return true; } catch (e) { /* recarregando */ } await dormir(100); } return false; };
    // entra com a senha (sintética) pela tela do cofre
    P.entrar = async function (senha) {
      await P.ir();
      await P.esperar("!!document.getElementById('formCofre')", 15000);
      await P.ev('(function(){ const f=document.getElementById("formCofre"); f.senha.value=' + JSON.stringify(senha) + '; f.querySelector("button").disabled=false; f.requestSubmit(); })()');
      return P.esperar('!!(window.App && App.S)', 30000);
    };
    P.fechar = async function () { try { await H.cdp('Target.disposeBrowserContext', { browserContextId: ctx }); } catch (e) { /* já fechou */ } };
    await P.tela(op.largura || 1366, op.altura || 900, !!op.celular);
    H.paginas.push(P);
    return P;
  };

  let fechando = false;
  H.fim = async function (codigoForcado) {
    if (fechando) return; fechando = true;
    clearTimeout(limite);
    const erros = H.paginas.reduce(function (a, p) { return a.concat(p.erros); }, []).filter(function (e) { return !(H.errosEsperados && H.errosEsperados.test(e)); });
    if (!opcoes.semChecarConsole) H.ok(erros.length === 0, 'sem erros de JS/CSP no console' + (erros.length ? ': ' + erros.slice(0, 6).join(' | ') : ''));
    H.ok(H.externos.length === 0, 'nenhum pedido para fora de 127.0.0.1 e do GitHub simulado' + (H.externos.length ? ': ' + H.externos.slice(0, 5).join(' | ') : ''));
    try { await H.cdp('Browser.close'); } catch (e) { /* já fechou */ }
    try { H.ws.close(); } catch (e) { /* ignore */ }
    try { H.proc.kill(); } catch (e) { /* ignore */ }
    try { await H.srv.fechar(); } catch (e) { /* ignore */ }
    const codigo = codigoForcado || (H.falhas ? 1 : 0);
    console.log('RESULTADO ' + nome + ': ' + H.oks + ' OK, ' + H.falhas + ' FALHOU (' + Math.round((Date.now() - inicio) / 1000) + ' s)');
    setTimeout(function () { process.exit(codigo); }, 200);
  };
  // roda o corpo do teste e sempre fecha tudo com o código certo
  H.rodar = function (fn) {
    Promise.resolve().then(function () { return fn(H); })
      .catch(function (e) { H.falhas++; console.log('  FALHOU erro inesperado: ' + (e && e.stack ? e.stack.split('\n').slice(0, 3).join(' | ') : e)); })
      .then(function () { return H.fim(); });
  };
  return H;
}

module.exports = { iniciar, pastaExecucao, githubSimulado, dormir, RAIZ, BASE_TMP, FX };
