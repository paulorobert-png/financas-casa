// Troca de senhas e token (plano de rotação) com GitHub SIMULADO e estado sintético.
// Confere: recusa de entradas erradas, dados.js novo sem segredo aberto, chave das notas reembrulhada (notas e
// reembolsos continuam abrindo), token antigo revogado → outro aparelho religa com a senha nova SEM perder a fila.
const fs = require('fs'), path = require('path');
const { iniciar } = require('./lib/harness.js');

(async function () {
  const H = await iniciar('teste-senhas');
  // esperado: depois de revogar o token antigo, o aparelho B recebe 401 do GitHub simulado
  H.errosEsperados = /401|Bad credentials|Failed to load resource/;
  H.rodar(async function () {
    const { FX, ok, dormir, github: G } = H;
    const GID = FX.SYNC.gistId, ARQ = 'financas-casa.json';
    const NOVA = { p: 'senha-sintetica-nova-principal', l: 'senha-sintetica-nova-leitura', token: 'github_pat_tokenSinteticoNovo000000000000' };
    G.criarComo(GID, JSON.stringify(FX.estadoSintetico()));
    const remoto = function () { return JSON.parse(G.ler(GID, ARQ)); };
    const ocioso = "!Sync.ocupado && !Sync.cfg.pendente && Sync.status==='ok'";
    const modalTit = function (re) { return "(" + re + ").test((document.querySelector('#modal h2')||{}).textContent||'')"; };
    const clicar = function (P, txt) { return P.ev("[...document.querySelectorAll('#modal [data-mi]')].find(b=>b.textContent===" + JSON.stringify(txt) + ").click()"); };
    const preencher = function (P, campos) { return P.ev('(function(){ const f=document.getElementById("modal"); const c=' + JSON.stringify(campos) + '; Object.keys(c).forEach(function(k){ f.elements[k].value=c[k]; }); f.querySelector("button[type=submit]").click(); })()'); };

    const A = await H.novaPagina({ hoje: '2026-12-08T12:00:00' });
    const B = await H.novaPagina({ hoje: '2026-12-08T12:00:00' });
    ok(await A.entrar(FX.SENHAS.principal) && await A.esperar(ocioso, 15000), 'A entrou com a senha sintética e sincronizou');
    // notas ativadas (as duas senhas) e um reembolso, que vai cifrado ao Gist
    await A.ev("App.tab='reembolsos'; App.cur='2027-01'; App.render(); document.querySelector('[data-act=novoReemb]').click()");
    await A.esperar(modalTit('/Ativar notas fiscais/'), 10000);
    await preencher(A, { sp: FX.SENHAS.principal, sl: FX.SENHAS.leitura });
    ok(await A.esperar(modalTit('/Novo reembolso/'), 45000), 'notas ativadas');
    await preencher(A, { nome: 'REEMBOLSO ANTES DA TROCA', valor: '50,00', pagoEm: '2027-01-05' });
    ok(await A.esperar(ocioso + " && App.S.reembolsos.length===1", 15000) && !!remoto().reembolsosCifrado, 'reembolso sincronizado (cifrado no Gist)');
    ok(await B.entrar(FX.SENHAS.principal) && await B.esperar("App.S.reembolsos.some(r=>r.nome==='REEMBOLSO ANTES DA TROCA') && " + ocioso, 20000), 'B entrou e abre o reembolso');
    const cfgAntes = remoto().notasCfg;

    // ---------- entradas recusadas não mudam nada ----------
    const prep = function (d) { return A.ev('window.Senhas.preparar(' + JSON.stringify(d) + ').then(function(){ return "ok"; }, function(e){ return e.message; })'); };
    const base = { atual: FX.SENHAS.principal, novaP: NOVA.p, novaP2: NOVA.p, novaL: NOVA.l, novaL2: NOVA.l };
    ok(/incorreta/.test(await prep(Object.assign({}, base, { atual: 'senha-errada-qualquer' }))), 'senha atual errada é recusada');
    ok(/confirmação/.test(await prep(Object.assign({}, base, { novaP2: NOVA.p + 'x' }))), 'confirmação diferente é recusada');
    ok(/12 caracteres/.test(await prep(Object.assign({}, base, { novaP: 'curta', novaP2: 'curta' }))), 'senha principal curta é recusada');
    ok(/diferentes/.test(await prep(Object.assign({}, base, { novaL: NOVA.p, novaL2: NOVA.p }))), 'senhas novas iguais entre si são recusadas');
    ok(/não abre o Gist/.test(await prep(Object.assign({}, base, { token: NOVA.token }))), 'token que o GitHub não aceita é recusado');
    ok(await A.ev('window.Senhas.ultimo === null') && JSON.stringify(remoto().notasCfg) === JSON.stringify(cfgAntes), 'nenhuma tentativa recusada mudou o estado ou o Gist');

    // casos reais de 29/12: o token lê o Gist mas não grava (sem "Gists: Read and write" ou criado em OUTRA conta do GitHub)
    G.tokens.push(NOVA.token);
    G.semEscrita = [NOVA.token];
    ok(/não consegue gravar no Gist \(GitHub 403\)/.test(await prep(Object.assign({}, base, { token: NOVA.token }))), 'token que lê mas não grava é recusado ANTES de gerar o dados.js');
    G.contas = { [NOVA.token]: 'outra-conta' };
    ok(/conta "outra-conta".*conta "dono-sintetico"/.test(await prep(Object.assign({}, base, { token: NOVA.token }))), 'token de outra conta: a mensagem diz qual conta criou e qual é a dona do Gist');
    ok(await A.ev('window.Senhas.ultimo === null') && remoto().notasCfg.p.ct === cfgAntes.p.ct && G.ler(GID, ARQ) === JSON.stringify(remoto()), 'a conferência de gravação não mudou os dados do Gist');
    G.contas = {}; G.semEscrita = []; // token certo: da conta dona do Gist e com permissão de gravar

    // ---------- troca pela tela ----------
    await A.ev("App.tab='ajustes'; App.render()");
    ok(await A.ev("!!document.querySelector('[data-act=trocarSenhas]')"), 'Ajustes tem "Trocar senhas"');
    await A.ev("document.querySelector('[data-act=trocarSenhas]').click()");
    await preencher(A, { atual: FX.SENHAS.principal, novaP: NOVA.p, novaP2: NOVA.p, novaL: NOVA.l, novaL2: NOVA.l, token: NOVA.token });
    ok(await A.esperar(modalTit('/Salve o dados.js novo/'), 30000), 'preparou o dados.js novo');
    const js = await A.ev('window.Senhas.ultimo.js');
    ok(js.indexOf(NOVA.token) < 0 && js.indexOf(FX.SYNC.token) < 0 && js.indexOf(GID) < 0 && js.indexOf(NOVA.p) < 0 && js.indexOf(NOVA.l) < 0 && js.indexOf('cartaoamz01') < 0 && js.indexOf('REEMBOLSO') < 0 && /^\/\*[^]*window\.DADOS_CRIPT = \{/.test(js), 'dados.js novo não tem token, ID do Gist, senha nem dado aberto');
    ok(JSON.stringify(remoto().notasCfg) === JSON.stringify(cfgAntes), 'antes de "Já salvei" nada mudou no Gist');
    await clicar(A, '⬇ Baixar dados.js');
    const pasta = path.join(H.dir, 'downloads');
    let baixado = [];
    for (let i = 0; i < 100 && baixado.length !== 1; i++) {
      await dormir(100);
      const tudo = fs.existsSync(pasta) ? fs.readdirSync(pasta) : [];
      baixado = tudo.some(function (f) { return /\.crdownload$/.test(f); }) ? [] : tudo.filter(function (f) { return /^dados.*\.js$/.test(f); });
    }
    ok(baixado.length === 1 && fs.readFileSync(path.join(pasta, baixado[0]), 'utf8') === js, 'o arquivo baixado é o dados.js novo (só na pasta temporária do teste)' +
      (baixado.length === 1 ? '' : ' [pasta ' + (fs.existsSync(pasta) ? fs.readdirSync(pasta).join(',') || 'vazia' : 'não existe') + ']'));
    await clicar(A, 'Já salvei');
    ok(await A.esperar(ocioso, 20000), 'A envia a chave das notas reembrulhada');
    H.srv.trocarDados(js); // publica o dados.js novo
    const cfgDepois = remoto().notasCfg;
    ok(cfgDepois.salt === cfgAntes.salt && cfgDepois.p.ct !== cfgAntes.p.ct && cfgDepois.l.ct !== cfgAntes.l.ct && cfgDepois.em > 0, 'Gist: mesma chave das notas, embrulhada com as senhas novas');
    ok(await A.ev("Sync.cfg.token === " + JSON.stringify(NOVA.token) + " && !Sync.cfg.tokenRuim"), 'A passa a usar o token novo');

    // ---------- revogar o token antigo ----------
    G.tokens = [NOVA.token];
    await A.ev('void Sync.baixar()');
    ok(await A.esperar(ocioso, 15000), 'A continua sincronizando com o token novo');
    // se o token perder a permissão de gravar depois: 403 com a instrução, a fila fica guardada e volta ao religar
    G.semEscrita = [NOVA.token];
    await A.ev("App.mudar(function(S){ S.compras.push({ id: FC.uid(), cartaoId:'cartaoamz01', desc:'A SEM PERMISSAO', cat:'OUTROS', valor: 3, inicio:'2027-01', pIni:1, pTotal:1 }); })");
    ok(await A.esperar("Sync.cfg.tokenRuim===true && Sync.cfg.pendente===true && /403/.test(Sync.msg) && /Gists: Read and write/.test(Sync.msg)", 20000) && !remoto().compras.some(function (c) { return c.desc === 'A SEM PERMISSAO'; }), 'token sem permissão de gravar: 403 com a instrução, nada gravado, a fila fica guardada');
    G.semEscrita = [];
    await A.ev("App.fecharModal(); App.tab='ajustes'; App.render(); document.querySelector('[data-act=syncSenha]').click()");
    await A.esperar(modalTit('/Atualizar com a senha/'), 5000);
    await A.ev('(function(){ const f=document.getElementById("modal"); f.elements.senha.value=' + JSON.stringify(NOVA.p) + '; f.querySelector("button[type=submit]").click(); })()');
    ok(await A.esperar(ocioso, 20000) && remoto().compras.some(function (c) { return c.desc === 'A SEM PERMISSAO'; }), 'com a permissão de volta, "Atualizar com a senha" envia a fila');
    // B ainda tem o token antigo e lança algo
    await B.ev("App.mudar(function(S){ S.compras.push({ id: FC.uid(), cartaoId:'cartaoamz01', desc:'B DEPOIS DA TROCA', cat:'OUTROS', valor: 7, inicio:'2027-01', pIni:1, pTotal:1 }); })");
    ok(await B.esperar("Sync.cfg.tokenRuim===true && Sync.cfg.pendente===true", 20000), 'B: token antigo recusado; a alteração fica na fila');
    ok(/GitHub 401/.test(await B.ev('Sync.msg')), 'a mensagem diz o código do GitHub (401 = token revogado)');
    await B.ev("App.fecharModal(); App.tab='mes'; App.render()");
    ok(await B.ev("[...document.querySelectorAll('.faixa-alerta')].some(f=>/senha do app mudou/.test(f.textContent))"), 'B mostra "A senha do app mudou: toque para atualizar"');
    await B.ev("[...document.querySelectorAll('.faixa-alerta')].find(f=>/senha do app mudou/.test(f.textContent)).click()");
    ok(await B.esperar(modalTit('/Atualizar com a senha/'), 5000), 'abre "Atualizar com a senha"');
    await B.ev('(function(){ const f=document.getElementById("modal"); f.elements.senha.value=' + JSON.stringify(FX.SENHAS.principal) + '; f.querySelector("button[type=submit]").click(); })()');
    await dormir(1500);
    ok(await B.ev("Sync.cfg.tokenRuim===true && Sync.cfg.pendente===true && App.S.compras.some(c=>c.desc==='B DEPOIS DA TROCA')"), 'senha antiga não religa e nada se perde');
    await B.esperar(modalTit('/Atualizar com a senha/'), 5000);
    await B.ev('(function(){ const f=document.getElementById("modal"); f.elements.senha.value=' + JSON.stringify(NOVA.p) + '; f.querySelector("button[type=submit]").click(); })()');
    ok(await B.esperar("!document.getElementById('modalFundo').hidden && /Os dois aparelhos mudaram/.test(document.getElementById('modal').textContent)", 20000), 'com a senha nova, B religa e mostra o conflito (o GitHub mudou)');
    await clicar(B, 'Manter a deste aparelho');
    ok(await B.esperar(ocioso, 15000) && remoto().compras.some(function (c) { return c.desc === 'B DEPOIS DA TROCA'; }), 'a alteração de B que estava na fila foi enviada');
    const cfgFim = remoto().notasCfg;
    ok(cfgFim.p.ct === cfgDepois.p.ct && cfgFim.l.ct === cfgDepois.l.ct && cfgFim.salt === cfgDepois.salt, 'manter a versão de B não volta a chave das notas para as senhas antigas');
    ok(await B.ev("Sync.cfg.token === " + JSON.stringify(NOVA.token) + " && !Sync.cfg.tokenRuim"), 'B usa o token novo');

    // ---------- aparelhos novos ----------
    const C = await H.novaPagina({ hoje: '2026-12-08T12:00:00' });
    await C.ir();
    ok(await C.ev("App.abrirCofre(" + JSON.stringify(FX.SENHAS.principal) + ").then(function(){ return 'abriu'; }, function(){ return 'recusou'; })") === 'recusou' &&
      await C.ev("App.abrirLeitura(" + JSON.stringify(FX.SENHAS.leitura) + ").then(function(){ return 'abriu'; }, function(){ return 'recusou'; })") === 'recusou', 'as senhas antigas não abrem o dados.js novo');
    const D = await H.novaPagina({ hoje: '2026-12-08T12:00:00' });
    ok(await D.entrar(NOVA.p) && await D.esperar("App.S.reembolsos.some(r=>r.nome==='REEMBOLSO ANTES DA TROCA') && App.S.compras.some(c=>c.desc==='B DEPOIS DA TROCA')", 20000), 'aparelho novo com a senha principal nova abre tudo, inclusive o reembolso cifrado');
    ok(await D.ev("Sync.cfg.token === " + JSON.stringify(NOVA.token)), 'aparelho novo recebe o token novo do dados.js');
    const L = await H.novaPagina({ hoje: '2026-12-08T12:00:00' });
    ok(await L.entrar(NOVA.l) && await L.esperar("App.leitura===true && App.S.reembolsos.some(r=>r.nome==='REEMBOLSO ANTES DA TROCA')", 20000), 'senha de visualização nova abre e lê o reembolso cifrado');
    ok(await L.ev("!document.querySelector('[data-act=trocarSenhas]') && (App.tab='ajustes', App.render(), !document.querySelector('[data-act=trocarSenhas]'))"), 'visualização não oferece "Trocar senhas"');

    // ---------- trocar só o token (as senhas continuam) ----------
    const TOKEN2 = 'github_pat_tokenSinteticoTerceiro0000000000';
    G.tokens.push(TOKEN2);
    await A.ev("App.fecharModal(); App.tab='ajustes'; App.render(); document.querySelector('[data-act=trocarToken]').click()");
    ok(await A.esperar(modalTit('/Trocar só o token/'), 5000), 'Ajustes tem "Trocar só o token"');
    await preencher(A, { atual: NOVA.p, token: TOKEN2 });
    ok(await A.esperar(modalTit('/Salve o dados.js novo/'), 20000), 'preparou o dados.js só com o token novo');
    const js2 = await A.ev('window.Senhas.ultimo.js');
    const env1 = JSON.parse(js.slice(js.indexOf('=') + 1, js.lastIndexOf(';'))), env2 = JSON.parse(js2.slice(js2.indexOf('=') + 1, js2.lastIndexOf(';')));
    ok(env2.ct === env1.ct && env2.salt === env1.salt && JSON.stringify(env2.leitura) === JSON.stringify(env1.leitura) && env2.sync.ct !== env1.sync.ct && js2.indexOf(TOKEN2) < 0, 'só o bloco da sincronização muda; histórico e visualização ficam iguais; token não aparece');
    await clicar(A, 'Já salvei');
    H.srv.trocarDados(js2); G.tokens = [TOKEN2];
    await A.ev('void Sync.baixar()'); // A recebe antes o que B enviou (senão a alteração seguinte vira conflito)
    ok(await A.esperar(ocioso, 15000), 'A baixa com o token novo');
    await A.ev("App.mudar(function(S){ S.compras.push({ id: FC.uid(), cartaoId:'cartaoamz01', desc:'A COM TOKEN 3', cat:'OUTROS', valor: 2, inicio:'2027-01', pIni:1, pTotal:1 }); })");
    ok(await A.esperar(ocioso, 20000) && remoto().compras.some(function (c) { return c.desc === 'A COM TOKEN 3'; }) && await A.ev("Sync.cfg.token === " + JSON.stringify(TOKEN2)), 'A grava com o token novo e a mesma senha');
    const E = await H.novaPagina({ hoje: '2026-12-08T12:00:00' });
    ok(await E.entrar(NOVA.p) && await E.esperar("App.S.compras.some(c=>c.desc==='A COM TOKEN 3') && Sync.cfg.token === " + JSON.stringify(TOKEN2), 20000), 'aparelho novo com a mesma senha recebe o token novo');
  });
})();
