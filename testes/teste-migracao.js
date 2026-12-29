// Mudança para o Gist cifrado (formato 2) com GitHub SIMULADO e estado sintético.
// Confere: cancelar não deixa Gist sobrando; o Gist novo só tem texto cifrado; o antigo recebe o aviso; outro aparelho
// com alteração na fila religa sem perder nada; visualização religa; aparelhos novos abrem; chave pedida depois de recarregar;
// o robô abre com a chave; Gist antigo apagado → aparelho atrasado é levado ao novo.
const { iniciar } = require('./lib/harness.js');
const robo = require('../ferramentas/lembrete-whatsapp.js');

(async function () {
  const H = await iniciar('teste-migracao');
  // esperado: leituras do Gist antigo depois de apagado dão 404
  H.errosEsperados = /404|Failed to load resource/;
  H.rodar(async function () {
    const { FX, ok, dormir, github: G } = H;
    const GID = FX.SYNC.gistId, ARQ = 'financas-casa.json';
    G.criarComo(GID, JSON.stringify(FX.estadoSintetico()));
    const ocioso = "!Sync.ocupado && !Sync.cfg.pendente && Sync.status==='ok'";
    const modalTit = function (re) { return "(" + re + ").test((document.querySelector('#modal h2')||{}).textContent||'')"; };
    const clicar = function (P, txt) { return P.ev("[...document.querySelectorAll('#modal [data-mi]')].find(b=>b.textContent===" + JSON.stringify(txt) + ").click()"); };
    const preencher = function (P, campos) { return P.ev('(function(){ const f=document.getElementById("modal"); const c=' + JSON.stringify(campos) + '; Object.keys(c).forEach(function(k){ f.elements[k].value=c[k]; }); f.querySelector("button[type=submit]").click(); })()'); };
    const lancar = function (P, desc) { return P.ev("App.mudar(function(S){ S.compras.push({ id: FC.uid(), cartaoId:'cartaoamz01', desc:" + JSON.stringify(desc) + ", cat:'OUTROS', valor: 5, inicio:'2027-01', pIni:1, pTotal:1 }); })"); };
    const faixa = function (P, re) { return P.ev("(App.fecharModal(), App.tab='mes', App.render(), [...document.querySelectorAll('.faixa-alerta')].some(f=>" + re + ".test(f.textContent)))"); };
    const tocarFaixa = function (P, re) { return P.ev("[...document.querySelectorAll('.faixa-alerta')].find(f=>" + re + ".test(f.textContent)).click()"); };
    const senha = function (P, s) { return P.ev('(function(){ const f=document.getElementById("modal"); f.elements.senha.value=' + JSON.stringify(s) + '; f.querySelector("button[type=submit]").click(); })()'); };

    const A = await H.novaPagina({ hoje: '2026-12-08T12:00:00' });
    ok(await A.entrar(FX.SENHAS.principal) && await A.esperar(ocioso, 15000), 'A entrou e sincronizou');
    await A.ev("App.tab='reembolsos'; App.cur='2027-01'; App.render(); document.querySelector('[data-act=novoReemb]').click()");
    await A.esperar(modalTit('/Ativar notas fiscais/'), 10000);
    await preencher(A, { sp: FX.SENHAS.principal, sl: FX.SENHAS.leitura });
    await A.esperar(modalTit('/Novo reembolso/'), 45000);
    await preencher(A, { nome: 'REEMBOLSO SIGILOSO MIG', valor: '80,00', pagoEm: '2027-01-05' });
    ok(await A.esperar(ocioso + " && App.S.reembolsos.length===1", 15000), 'notas ativadas e reembolso sincronizado');
    const B = await H.novaPagina({ hoje: '2026-12-08T12:00:00' });
    const C = await H.novaPagina({ hoje: '2026-12-08T12:00:00' });
    const L = await H.novaPagina({ hoje: '2026-12-08T12:00:00' });
    ok(await B.entrar(FX.SENHAS.principal) && await B.esperar(ocioso, 15000) && await C.entrar(FX.SENHAS.principal) && await C.esperar(ocioso, 15000), 'B e C entraram');
    ok(await L.entrar(FX.SENHAS.leitura) && await L.esperar("App.leitura===true && App.S.reembolsos.some(r=>r.nome==='REEMBOLSO SIGILOSO MIG')", 20000), 'L (visualização) entrou');
    // B fica com uma alteração na fila (sem envio automático)
    await B.ev('Sync.cfg.auto=false; Sync.salvarCfg()');
    await lancar(B, 'B NA FILA DURANTE A MUDANCA');
    ok(await B.ev('Sync.cfg.pendente===true'), 'B tem uma alteração na fila');

    // ---------- recusas ----------
    const prep = function (d) { return A.ev('window.Senhas.prepararMigracao(' + JSON.stringify(d) + ').then(function(){ return "ok"; }, function(e){ return e.message; })'); };
    ok(/principal incorreta/.test(await prep({ atual: 'errada-errada', leitura: FX.SENHAS.leitura })), 'senha principal errada é recusada');
    ok(/visualização incorreta/.test(await prep({ atual: FX.SENHAS.principal, leitura: 'errada-errada' })), 'senha de visualização errada é recusada');
    ok(G.gists.size === 1 && await A.ev('window.Senhas.ultimo===null'), 'recusas não criam Gist');

    // ---------- cancelar apaga o Gist novo ----------
    await A.ev("App.tab='ajustes'; App.render(); document.querySelector('[data-act=migrarGist]').click()");
    ok(await A.esperar(modalTit('/Cifrar o Gist/'), 5000), 'Ajustes tem "Cifrar o Gist"');
    await preencher(A, { atual: FX.SENHAS.principal, leitura: FX.SENHAS.leitura });
    ok(await A.esperar(modalTit('/Salve o dados.js novo/'), 30000) && G.gists.size === 2, 'preparou: Gist novo criado e conferido');
    await clicar(A, 'Cancelar'); await dormir(800);
    ok(G.gists.size === 1 && await A.ev("Sync.cfg.gistId===" + JSON.stringify(GID) + " && Sync.cfg.formato!==2"), 'cancelar apaga o Gist novo e A continua no antigo');

    // ---------- mudança de verdade ----------
    await A.ev("App.tab='ajustes'; App.render(); document.querySelector('[data-act=migrarGist]').click()");
    await A.esperar(modalTit('/Cifrar o Gist/'), 5000);
    await preencher(A, { atual: FX.SENHAS.principal, leitura: FX.SENHAS.leitura });
    ok(await A.esperar(modalTit('/Salve o dados.js novo/'), 30000), 'preparou de novo');
    const u = JSON.parse(await A.ev('JSON.stringify({ js: Senhas.ultimo.js, novo: Senhas.ultimo.migracao.novo })'));
    const txtNovo = G.ler(u.novo, ARQ);
    ok(txtNovo.indexOf('financas-casa cifrado v2\n') === 0 && ['cartaoamz01', 'COMPRA ONLINE', 'REEMBOLSO SIGILOSO', FX.MARCA, '"meses"', '"compras"'].every(function (s) { return txtNovo.indexOf(s) < 0; }), 'Gist novo: só texto cifrado (nenhum nome, cartão, reembolso ou campo aberto)');
    let parse = false; try { JSON.parse(txtNovo); } catch (e) { parse = true; }
    ok(parse, 'Gist novo não é JSON puro: app antigo falha ao ler e não grava');
    ok(G.gists.get(u.novo).history.length === 1, 'Gist novo nasce sem as versões antigas');
    ok(u.js.indexOf(u.novo) < 0 && u.js.indexOf(GID) < 0, 'dados.js novo não mostra o ID do Gist');
    await clicar(A, 'Já salvei');
    ok(await A.esperar(ocioso + " && Sync.cfg.gistId===" + JSON.stringify(u.novo) + " && Sync.cfg.formato===2", 20000), 'A passa para o Gist novo (formato 2)');
    ok(await A.esperar("true", 100) && G.ler(GID, ARQ).indexOf('financas-casa mudou de lugar') === 0, 'Gist antigo recebeu o aviso "mudou de lugar"');
    H.srv.trocarDados(u.js); // publica o dados.js novo
    await lancar(A, 'A DEPOIS DA MUDANCA');
    await A.ev("Sync.cfg.auto=true");
    await A.ev('void Sync.enviar()');
    ok(await A.esperar(ocioso, 15000) && G.ler(u.novo, ARQ).indexOf('A DEPOIS DA MUDANCA') < 0, 'A continua gravando cifrado');
    const abrirNovo = function (P) { return P.ev("Sync.abrirTexto(" + JSON.stringify(G.ler(u.novo, ARQ)) + ").then(function(o){ return JSON.stringify(o.compras.map(function(c){ return c.desc; })); })").then(JSON.parse); };
    ok((await abrirNovo(A)).indexOf('A DEPOIS DA MUDANCA') >= 0, 'aberto com a chave, o Gist novo tem a alteração de A');

    // ---------- B (com fila) religa ----------
    await B.ev('void Sync.baixar()');
    ok(await B.esperar("Sync.cfg.movido===true && Sync.cfg.pendente===true", 15000), 'B lê o aviso: "mudou de lugar", e a fila continua');
    ok(await faixa(B, '/mudaram de lugar/'), 'B mostra a faixa "Os dados mudaram de lugar"');
    await tocarFaixa(B, '/mudaram de lugar/');
    await B.esperar(modalTit('/Atualizar com a senha/'), 5000);
    await senha(B, FX.SENHAS.principal);
    ok(await B.esperar("!document.getElementById('modalFundo').hidden && /mudaram para o Gist novo/.test(document.getElementById('modal').textContent)", 20000), 'B religa no Gist novo e, como tem fila, mostra o conflito');
    await clicar(B, 'Manter a deste aparelho');
    ok(await B.esperar(ocioso + " && Sync.cfg.gistId===" + JSON.stringify(u.novo) + " && Sync.cfg.formato===2", 20000), 'B grava no Gist novo, cifrado');
    const descs = await abrirNovo(A);
    ok(descs.indexOf('B NA FILA DURANTE A MUDANCA') >= 0, 'a alteração que estava na fila de B chegou ao Gist novo');
    ok(G.ler(GID, ARQ).indexOf('financas-casa mudou de lugar') === 0, 'B não gravou nada no Gist antigo');

    // ---------- visualização religa ----------
    await L.ev('void Sync.baixarLeitura()');
    ok(await L.esperar('Sync.cfg.movido===true', 15000) && await faixa(L, '/senha de visualização/'), 'L mostra "mudaram de lugar: digite a senha de visualização"');
    await tocarFaixa(L, '/senha de visualização/');
    await L.esperar(modalTit('/Atualizar com a senha/'), 5000);
    await senha(L, FX.SENHAS.leitura);
    ok(await L.esperar("Sync.cfg.gistId===" + JSON.stringify(u.novo) + " && App.S.compras.some(c=>c.desc==='B NA FILA DURANTE A MUDANCA') && App.S.reembolsos.some(r=>r.nome==='REEMBOLSO SIGILOSO MIG')", 20000), 'L lê o Gist novo, inclusive o reembolso');

    // ---------- aparelhos novos ----------
    const D = await H.novaPagina({ hoje: '2026-12-08T12:00:00' });
    const dOk = await D.entrar(FX.SENHAS.principal) && await D.esperar("Sync.cfg.gistId===" + JSON.stringify(u.novo) + " && App.S.compras.some(c=>c.desc==='B NA FILA DURANTE A MUDANCA') && App.S.reembolsos.length===1 && " + ocioso, 25000);
    ok(dOk, 'aparelho novo (senha principal) abre o Gist cifrado' + (dOk ? '' : ' ' + await D.ev("JSON.stringify({ st: Sync.status, msg: Sync.msg, gist: Sync.cfg.gistId===" + JSON.stringify(u.novo) + ", base: !!Sync.cfg.base, pend: Sync.cfg.pendente, modal: document.getElementById('modalFundo').hidden ? '' : (document.querySelector('#modal h2')||{}).textContent, a: App.S && App.S.compras.some(c=>c.desc==='A DEPOIS DA MUDANCA'), r: App.S && App.S.reembolsos.length })").catch(function (e) { return e.message; })));
    const L2 = await H.novaPagina({ hoje: '2026-12-08T12:00:00' });
    // (B escolheu "Manter a deste aparelho" no conflito: a versão que vale é a de B, que tem a fila de B)
    const l2Ok = await L2.entrar(FX.SENHAS.leitura) && await L2.esperar("App.leitura===true && App.S.compras.some(c=>c.desc==='B NA FILA DURANTE A MUDANCA') && App.S.reembolsos.length===1", 25000);
    ok(l2Ok, 'aparelho novo (senha de visualização) abre o Gist cifrado' + (l2Ok ? '' : ' ' + await L2.ev("JSON.stringify({ st: Sync.status, msg: Sync.msg, S: !!App.S, leitura: App.leitura, cofre: !!document.getElementById('formCofre') })").catch(function (e) { return e.message; })));

    // ---------- chave pedida depois de recarregar sem a chave guardada ----------
    await D.ev("localStorage.removeItem('financasCasa.notasChave')");
    await D.cdp('Page.reload'); await D.esperar('!!(window.App && App.S)', 20000);
    const pcOk = await D.esperar('Sync.cfg.precisaChave===true', 15000) && await faixa(D, '/cifrados/');
    ok(pcOk, 'sem a chave guardada: faixa "Os dados estão cifrados: digite a senha"' + (pcOk ? '' : ' ' + await D.ev("JSON.stringify({ st: Sync.status, msg: Sync.msg, pc: Sync.cfg.precisaChave, chave: !!localStorage.getItem('financasCasa.notasChave'), senha: !!App.notasSenha, auto: Sync.cfg.auto, conf: Sync.configurado() })").catch(function (e) { return e.message; })));
    await tocarFaixa(D, '/cifrados/');
    ok(await D.esperar(modalTit('/Senha para abrir as notas/'), 5000), 'pede a senha');
    await senha(D, FX.SENHAS.principal);
    ok(await D.esperar("!Sync.cfg.precisaChave && " + ocioso, 15000), 'com a senha, volta a sincronizar');

    // ---------- robô ----------
    const k64 = JSON.parse(await A.ev("localStorage.getItem('financasCasa.notasChave')")).k;
    const S = await robo.lerConteudo(G.ler(u.novo, ARQ), k64);
    ok(S.compras.some(function (c) { return c.desc === 'B NA FILA DURANTE A MUDANCA'; }) && !!S.meses, 'robô abre o Gist novo com a chave (secret FC_CHAVE)');

    // ---------- apagar o Gist antigo ----------
    G.gists.delete(GID);
    await C.ev('void Sync.baixar()');
    ok(await C.esperar('Sync.cfg.movido===true', 15000), 'aparelho atrasado: Gist antigo apagado (404) vira "mudou de lugar"');
    await faixa(C, '/mudaram de lugar/'); await tocarFaixa(C, '/mudaram de lugar/');
    await C.esperar(modalTit('/Atualizar com a senha/'), 5000);
    await senha(C, FX.SENHAS.principal);
    ok(await C.esperar("Sync.cfg.gistId===" + JSON.stringify(u.novo) + " && App.S.compras.some(c=>c.desc==='B NA FILA DURANTE A MUDANCA') && " + ocioso, 20000), 'sem nada na fila, ele só baixa o Gist novo (sem conflito)');
    ok(G.gists.size === 1 && G.gists.has(u.novo), 'só sobra o Gist novo');
  });
})();
