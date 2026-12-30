// Segurança no navegador com estado sintético: limpeza local (AIS-FC-04), backup malicioso e escape (AIS-FC-09),
// CSP e bibliotecas locais (AIS-FC-01/06), service worker e offline (AIS-FC-07), PDF malicioso e acessibilidade (AIS-FC-11).
const { iniciar } = require('./lib/harness.js');

const MAL = '"><img src=x onerror="window.__xss=1"><svg onload="window.__xss=2">';
const MAL_ID = 'x" onmouseover="window.__xss=3" data-z="';

(async function () {
  const H = await iniciar('teste-seguranca');
  // esperado: o teste dispara de propósito um handler inline (a CSP bloqueia) e um GET ao CallMeBot (a rede bloqueia)
  H.errosEsperados = /Content Security Policy|Refused to (execute|evaluate)|unsafe-eval|unsafe-inline|ERR_BLOCKED_BY_CLIENT|ERR_INTERNET_DISCONNECTED|ERR_CONNECTION|Failed to load resource|nao-e-pdf|Invalid PDF|InvalidPDFException/i;
  H.externoEsperado = /^https:\/\/api\.callmebot\.com\//;
  H.rodar(async function () {
    const { FX, ok, dormir } = H;
    H.github.criarComo(FX.SYNC.gistId, JSON.stringify(FX.estadoSintetico()));
    const P = await H.novaPagina({ hoje: '2026-12-08T12:00:00' });
    const ev = P.ev;
    ok(await P.entrar(FX.SENHAS.principal), 'entrou com a senha sintética');
    await P.esperar("!Sync.ocupado && Sync.status==='ok'", 15000);

    // ---------- CSP e bibliotecas locais ----------
    ok(await ev("!!document.querySelector('meta[http-equiv=\"Content-Security-Policy\"]') && !document.querySelector('script[src^=\"http\"]')"), 'CSP presente e nenhum <script> externo');
    await ev("document.body.insertAdjacentHTML('beforeend', '<img id=cspTeste src=x onerror=\"window.__csp=1\">')"); await dormir(400);
    ok(await ev("window.__csp === undefined"), 'CSP bloqueia handler inline injetado');
    // (o console do DevTools ignora a CSP; por isso o código em texto é posto para rodar pela própria página)
    ok(await ev("new Promise(function(r){ document.addEventListener('securitypolicyviolation', function(e){ r(/script-src/.test(e.violatedDirective) && window.__ev===undefined); }, { once: true }); setTimeout('window.__ev=1', 0); setTimeout(function(){ r(window.__ev===undefined); }, 800); })"), 'CSP bloqueia código em texto (eval/setTimeout de string)');
    await ev("document.getElementById('cspTeste').remove()");
    // PDF.js local, sem eval, com PDF malformado e PDF com JavaScript embutido
    const pdfJs = Buffer.from('%PDF-1.4\n1 0 obj << /Type /Catalog /Pages 2 0 R /OpenAction 4 0 R >> endobj\n2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj\n' +
      '3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 200 200] >> endobj\n4 0 obj << /S /JavaScript /JS (window.__pdfjs=1;) >> endobj\ntrailer << /Root 1 0 R >>\n%%EOF', 'latin1').toString('base64');
    const r1 = await ev('(async function(){ const bin=atob(' + JSON.stringify(pdfJs) + '); const u=new Uint8Array(bin.length); for(let i=0;i<bin.length;i++) u[i]=bin.charCodeAt(i);' +
      ' let st="leu"; try { await App.extrato.lerLinhas(new File([u],"a.pdf",{type:"application/pdf"})); } catch (e) { st="erro: "+e.message; } await new Promise(r=>setTimeout(r,500)); return JSON.stringify({ st, js: window.__pdfjs===undefined }); })()');
    ok(JSON.parse(r1).js, 'PDF com JavaScript embutido não executa nada (' + JSON.parse(r1).st.slice(0, 40) + ')');
    const r2 = await ev('(async function(){ try { await App.extrato.lerLinhas(new File([new TextEncoder().encode("nao-e-pdf")],"b.pdf",{type:"application/pdf"})); return "leu"; } catch (e) { return "recusou"; } })()');
    ok(r2 === 'recusou', 'arquivo que não é PDF é recusado sem quebrar o app');
    ok(await ev("(async function(){ try { await App.extrato.lerLinhas(new File([new Uint8Array(21*1024*1024)],'g.pdf',{type:'application/pdf'})); return false; } catch (e) { return /20 MB/.test(e.message); } })()"), 'PDF acima de 20 MB é recusado');

    // ---------- backup malicioso (AIS-FC-09) ----------
    const S0 = FX.estadoSintetico();
    S0.cartoes[0].id = MAL_ID; S0.cartoes[0].nome = 'Cartão ' + MAL;
    S0.compras.forEach(function (c) { if (c.cartaoId === 'cartaoamz01') c.cartaoId = MAL_ID; });
    S0.compras.push({ id: MAL_ID + '2', cartaoId: MAL_ID, desc: 'COMPRA ' + MAL, cat: 'CAT' + MAL, valor: 1, inicio: '2026-12', pIni: 1, pTotal: 1, cor: 'verde" onclick="window.__xss=4',
      notas: [{ id: 'n1', g: 'abc123', nome: 'nota' + MAL, tipo: 'text/html', tam: 10, partes: ['javascript:alert(1)'], em: '2026-12-01' }] });
    S0.categorias.push('CAT' + MAL);
    S0.meses['2026-12'].contas[0].nome = 'Conta ' + MAL;
    S0.meses['2026-12'].contas[0].id = MAL_ID + '3';
    S0.meses['../x'] = { entradas: [], contas: [] };
    S0.reembolsos = [{ id: MAL_ID + '4', k: '2026-12', nome: 'Reembolso ' + MAL, valor: 10, pagoEm: '2026-12-02', notas: [], comprov: [] }];
    S0.meses['2026-12'].notas = ['Lembrete ' + MAL];
    S0.aluguel = S0.aluguel || { valorFixo: 0, taxas: [] };
    S0.aluguel.taxas = (S0.aluguel.taxas || []).concat([{ id: MAL_ID + '5', nome: 'Taxa ' + MAL, valor: 1 }]);
    S0.__proto__x = { a: 1 };
    S0.log.push({ t: Date.now(), tipo: 'novo"><b', txt: 'Log ' + MAL, k: '2026-12' });
    const verificar = async function (rotulo) {
      const telas = ['mes', 'cartoes', 'fin', 'reembolsos', 'aluguel', 'dash', 'historico', 'ajustes'];
      let ruins = 0, ultimaTela = '';
      for (const t of telas) {
        await ev("App.fecharModal(); App.cur='2026-12'; App.tab='" + t + "'; App.ui.cartao=(App.S.cartoes[0]||{}).id; App.render()"); await dormir(120);
        const n = await ev("[...document.querySelectorAll('*')].filter(e=>[...e.attributes].some(a=>/^on/i.test(a.name))).length + document.querySelectorAll('img[src=\"x\"], svg[onload]').length");
        if (n && !ruins) ultimaTela = t;
        ruins += n;
        if (n) break;
      }
      // janelas: conta, compra, reembolso, faturas
      const abrir = ["document.querySelector('[data-act=abrirConta]')", "(App.tab='cartoes', App.render(), document.querySelector('[data-act=editarCompra]'))", "(App.tab='reembolsos', App.render(), document.querySelector('[data-act=abrirReemb]'))", "(App.tab='cartoes', App.render(), document.querySelector('[data-act=histFaturas]'))"];
      for (const a of abrir) {
        await ev("(function(){ App.fecharModal(); const el=" + a + "; if (el) el.click(); })()"); await dormir(200);
        ruins += await ev("[...document.querySelectorAll('*')].filter(e=>[...e.attributes].some(a=>/^on/i.test(a.name))).length + document.querySelectorAll('img[src=\"x\"], svg[onload]').length");
        await ev("(function(){ const el=[...document.querySelectorAll('[data-id]')].find(e=>e.dataset.id.indexOf('onmouseover')>=0); if (el) el.dispatchEvent(new MouseEvent('mouseover', {bubbles:true})); })()");
      }
      await ev("App.fecharModal()");
      const quem = ruins ? await ev("JSON.stringify([...document.querySelectorAll('*')].filter(e=>[...e.attributes].some(a=>/^on/i.test(a.name))).slice(0,3).map(e=>e.tagName+'['+[...e.attributes].map(a=>a.name).join(',')+']'))") : '';
      ok(ruins === 0 && await ev("window.__xss === undefined"), rotulo + ': nenhum atributo de evento criado e nenhum script executado' + (ruins ? ' (' + ruins + ': ' + quem + ' em ' + ultimaTela + ')' : ''));
    };
    // (a) estado malicioso posto direto no aparelho (sem passar pelo saneamento): o escape do HTML segura sozinho
    await ev('(function(){ const S=' + JSON.stringify(S0) + '; App.substituirEstado(FC.normalizarEstado(S), false); })()');
    await verificar('estado malicioso sem saneamento');
    // (b) importação do backup pela tela: o saneamento troca IDs, corta campos e descarta anexos com URL/MIME inválidos
    await ev("App.tab='ajustes'; App.render(); App.acts.importarJSON()");
    await ev('(function(){ const dt=new DataTransfer(); dt.items.add(new File([' + JSON.stringify(JSON.stringify(S0)) + '],"backup.json",{type:"application/json"})); const i=document.getElementById("arquivo"); i.files=dt.files; i.dispatchEvent(new Event("change")); })()');
    ok(await P.esperar("/ajuste\\(s\\) de segurança/.test((document.getElementById('modal')||{}).textContent||'')", 5000), 'importar avisa quantos ajustes de segurança foram feitos');
    await ev("document.querySelector('#modal button[type=submit]').click()"); await dormir(300);
    const san = JSON.parse(await ev("JSON.stringify({ idsOk: [...App.S.cartoes.map(c=>c.id), ...App.S.compras.map(c=>c.id)].every(i=>/^[A-Za-z0-9_-]+$/.test(i)), ref: App.S.compras.filter(c=>c.cartaoId===App.S.cartoes[0].id).length, mesRuim: !!App.S.meses['../x'], achou: App.S.compras.some(c=>/^COMPRA \\x22/.test(c.desc)), anexo: (App.S.compras.find(c=>/^COMPRA \\x22/.test(c.desc))||{}).notas, cor: (App.S.compras.find(c=>/^COMPRA \\x22/.test(c.desc))||{}).cor, proto: 'x' in App.S && false, extra: App.S.__proto__x })"));
    ok(san.idsOk && san.ref > 0, 'IDs fora do padrão viram IDs internos novos e as referências continuam ligadas');
    ok(san.achou && !san.mesRuim && Array.isArray(san.anexo) && san.anexo.length === 0 && san.cor === undefined && san.extra === undefined, 'mês inválido, anexo com URL/MIME inválido, cor fora da lista e objeto desconhecido descartados ' + JSON.stringify(san));
    await verificar('backup malicioso importado');

    // ---------- service worker e cache (AIS-FC-07) ----------
    await ev("App.substituirEstado(FC.sanearEstado(" + JSON.stringify(FX.estadoSintetico()) + ").S, false)");
    await P.cdp('Page.reload'); await P.esperar("!!(window.App && App.S)", 20000);
    const swOk = await P.esperar("!!navigator.serviceWorker.controller", 15000);
    const diagSW = swOk ? '' : ' ' + await ev("(async function(){ const lim=(p)=>Promise.race([p, new Promise(r=>setTimeout(()=>r('sem resposta'),5000))]); try { const r = await lim(navigator.serviceWorker.getRegistrations()); const reg = Array.isArray(r) && r[0]; return 'regs=' + (Array.isArray(r) ? r.length : r) + ' seguro=' + isSecureContext + (reg ? ' inst=' + !!reg.installing + ' esp=' + !!reg.waiting + ' ativo=' + (reg.active && reg.active.state) : ''); } catch (e) { return 'erro ' + e.message; } })()") + ' alvos=' + JSON.stringify(P.alvos.slice(-6)) + ' erros=' + JSON.stringify(P.erros.slice(-6).map(function (e) { return String(e).slice(0, 160); }));
    ok(swOk, 'service worker controla a página' + diagSW);
    await ev("Promise.all([fetch('https://api.callmebot.com/whatsapp.php?phone=000&apikey=000&text=x', {mode:'no-cors'}).catch(()=>0), fetch('index.html?segredo=1').catch(()=>0), fetch('core.js?v=25').catch(()=>0)])"); await dormir(800);
    const cache = JSON.parse(await ev("(async function(){ const o=[]; for (const n of await caches.keys()) { const c=await caches.open(n); for (const r of await c.keys()) o.push(r.url); } return JSON.stringify(o); })()"));
    const origem = H.srv.url.replace(/\/$/, '');
    ok(cache.length > 0 && cache.every(function (u) { return u.indexOf(origem + '/') === 0 && u.indexOf('?') < 0; }), 'cache só tem arquivos do próprio app, sem query (' + cache.length + ' itens)');
    ok(!cache.some(function (u) { return /callmebot|github|wa\.me|segredo/.test(u); }), 'nada do CallMeBot, GitHub ou URL com parâmetro sensível no cache');
    // offline: servidor desligado, recarregar abre do cache
    await ev("App.fecharModal(); App.tab='mes'; App.cur='2026-12'; App.salvarUI()");
    H.srv.desligar();
    await P.cdp('Page.reload');
    const offOk = await P.esperar("!!(window.App && window.FC && App.S && document.querySelector('#app .kpi'))", 20000);
    ok(offOk, 'sem servidor (offline), o app abre do cache com os dados do aparelho' + (offOk ? '' : ' ' + await ev("JSON.stringify({ app: !!window.App, S: !!(window.App && App.S), tab: window.App && App.tab, cofre: !!document.getElementById('formCofre'), txt: (document.body.textContent||'').trim().slice(0, 80) })").catch(function (e) { return e.message; })));
    H.srv.ligar();
    await P.cdp('Page.reload'); await P.esperar("!!(window.App && App.S)", 20000);

    // ---------- acessibilidade (AIS-FC-11) ----------
    await ev("App.fecharModal(); App.tab='mes'; App.cur='2026-12'; App.render()"); await dormir(200);
    ok(await ev("[...document.querySelectorAll('#app [data-act]')].filter(e=>!/^(BUTTON|A|INPUT|SELECT|TEXTAREA|LABEL)$/.test(e.tagName)).every(e=>e.getAttribute('role')==='button' && e.tabIndex===0)"), 'todo item clicável que não é botão tem role="button" e entra no Tab');
    const tecla = async function (key, shift) {
      const k = { Tab: [9, 'Tab'], Enter: [13, 'Enter'], Escape: [27, 'Escape'] }[key];
      await P.cdp('Input.dispatchKeyEvent', { type: 'keyDown', key: key, code: k[1], windowsVirtualKeyCode: k[0], modifiers: shift ? 8 : 0, text: key === 'Enter' ? '\r' : undefined });
      await P.cdp('Input.dispatchKeyEvent', { type: 'keyUp', key: key, code: k[1], windowsVirtualKeyCode: k[0], modifiers: shift ? 8 : 0 });
      await dormir(120);
    };
    await ev("document.querySelector('.col-meio .item[data-act=abrirConta]').focus()");
    const idFoco = await ev("document.activeElement.dataset.id");
    await tecla('Enter');
    ok(await ev("!document.getElementById('modalFundo').hidden"), 'Enter no item focado abre a janela');
    ok(await ev("(function(){ const m=document.getElementById('modal'); return m.getAttribute('role')==='dialog' && m.getAttribute('aria-modal')==='true' && document.getElementById(m.getAttribute('aria-labelledby')).textContent.length>0; })()"), 'janela é role="dialog", aria-modal e tem nome');
    let dentro = true;
    for (let i = 0; i < 15; i++) { await tecla('Tab', i % 4 === 3); dentro = dentro && await ev("document.getElementById('modal').contains(document.activeElement)"); }
    ok(dentro, 'Tab e Shift+Tab ficam presos dentro da janela');
    await tecla('Escape');
    ok(await ev("document.getElementById('modalFundo').hidden"), 'Esc fecha a janela');
    await dormir(100);
    ok(await ev("document.activeElement && document.activeElement.dataset && document.activeElement.dataset.id") === idFoco, 'o foco volta para o item que abriu a janela');
    await ev("App.tab='dash'; App.ui.dashAno='2026'; App.ui.dashMes=''; App.render()"); await dormir(500);
    await ev("document.querySelector('.flip[data-id=es]').focus()"); await tecla('Enter'); await dormir(1300);
    ok(await ev("(function(){ const z=document.querySelector('.zoom-fundo'); return !!z && z.getAttribute('role')==='dialog' && z.contains(document.activeElement); })()"), 'cartão do Dash abre por teclado como diálogo, com foco dentro');
    await tecla('Escape'); await dormir(1100);
    ok(await ev("document.activeElement && document.activeElement.dataset.id==='es'"), 'ao fechar o cartão, o foco volta para ele');

    // ---------- V29-01: sem "Apagar dados deste aparelho" e sem limpeza de outros apps da origem ----------
    await ev("App.fecharModal(); App.tab='ajustes'; App.render()"); await dormir(150);
    ok(await ev("!document.querySelector('[data-act=apagarTudo]') && !/apagar (dados|deste aparelho|tudo)|não apaga o Gist/i.test(document.getElementById('app').textContent)"), 'Ajustes não tem botão nem texto de apagar dados');
    ok(await ev("typeof App.acts.apagarTudo==='undefined' && typeof App.apagarLocal==='undefined' && typeof Sync.esquecer==='undefined' && !('apagando' in App)"), 'não existe ação apagarTudo nem função pública equivalente');
    // um botão injetado com data-act="apagarTudo" não faz nada
    const lsAntes = JSON.parse(await ev("JSON.stringify(Object.keys(localStorage).sort())"));
    await ev("(function(){ const b=document.createElement('button'); b.dataset.act='apagarTudo'; b.id='btnInjetado'; document.getElementById('app').appendChild(b); b.click(); })()"); await dormir(800);
    ok(await ev("!!App.S && document.getElementById('modalFundo').hidden && !document.getElementById('formCofre')") && JSON.stringify(JSON.parse(await ev("JSON.stringify(Object.keys(localStorage).sort())"))) === JSON.stringify(lsAntes), 'data-act="apagarTudo" injetado não abre nada, não apaga nada e não desloga');
    await ev("document.getElementById('btnInjetado').remove()");
    // dados sintéticos de OUTRO app da mesma origem + um cache antigo do próprio Finanças Casa
    await ev("(async function(){ const c = await caches.open('outro-app-cache'); await c.put(new Request('/outro-app/dado.json'), new Response('{\"outro\":1}')); await caches.open('financas-casa-v1-antigo'); await new Promise(function(ok, erro){ const r = indexedDB.open('outro-app-db', 1); r.onupgradeneeded = function(){ r.result.createObjectStore('coisas'); }; r.onsuccess = function(){ const tx = r.result.transaction('coisas', 'readwrite'); tx.objectStore('coisas').put('valor-sintetico', 'k1'); tx.oncomplete = function(){ r.result.close(); ok(); }; tx.onerror = erro; }; r.onerror = erro; }); })()");
    ok(await ev("caches.has('outro-app-cache').then(a=>caches.has('financas-casa-v1-antigo').then(b=>a&&b))"), 'preparado: outro-app-cache, financas-casa-v1-antigo e outro-app-db');
    // atualização do service worker: script novo no mesmo escopo → install + activate (limpeza de caches)
    const atual = await ev("(async function(){ const reg = await navigator.serviceWorker.register('sw.js?atualizacao=teste', { scope: './' }); const ini = Date.now(); while (Date.now() - ini < 15000) { if (reg.active && /atualizacao=teste/.test(reg.active.scriptURL) && reg.active.state === 'activated') return 'ativado'; await new Promise(r=>setTimeout(r,100)); } return 'sem ativar: ' + (reg.installing||reg.waiting||reg.active||{}).state; })()");
    ok(atual === 'ativado', 'service worker atualizado e ativado (' + atual + ')');
    await dormir(500);
    const ks = JSON.parse(await ev("caches.keys().then(k=>JSON.stringify(k))"));
    ok(ks.indexOf('outro-app-cache') >= 0 && await ev("caches.open('outro-app-cache').then(c=>c.match('/outro-app/dado.json')).then(r=>r?r.text():'').then(t=>t==='{\"outro\":1}')"), 'outro-app-cache sobrevive à ativação do service worker, com o conteúdo (' + ks.join(',') + ')');
    const versaoSW = (require('fs').readFileSync(require('path').join(__dirname, '..', 'sw.js'), 'utf8').match(/const VERSAO = '([^']+)'/) || [])[1];
    ok(ks.indexOf('financas-casa-v1-antigo') < 0 && !!versaoSW && ks.indexOf(versaoSW) >= 0, 'cache antigo financas-casa-* é removido e o da versão atual (' + versaoSW + ') fica');
    // recarregar e usar o app também não toca no IndexedDB de outro app
    await P.cdp('Page.reload'); await P.esperar("!!(window.App && App.S)", 20000);
    await ev("App.tab='ajustes'; App.render()"); await dormir(300);
    const idb = await ev("(async function(){ const ds = indexedDB.databases ? (await indexedDB.databases()).map(d=>d.name) : []; if (ds.indexOf('outro-app-db') < 0) return 'sumiu (' + ds.join(',') + ')'; return new Promise(function(ok){ const r = indexedDB.open('outro-app-db'); r.onsuccess = function(){ const g = r.result.transaction('coisas').objectStore('coisas').get('k1'); g.onsuccess = function(){ r.result.close(); ok(g.result === 'valor-sintetico' ? 'intacto' : 'mudou'); }; }; r.onerror = function(){ ok('erro'); }; }); })()");
    ok(idb === 'intacto', 'outro-app-db não é apagado pelo Finanças Casa (' + idb + ')');
    ok(await ev("caches.has('outro-app-cache')"), 'outro-app-cache continua depois de recarregar');
  });
})();
