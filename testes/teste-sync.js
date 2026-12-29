// Sincronização entre aparelhos (AIS-FC-02/03/05) com GitHub SIMULADO e estado sintético.
// Cada "aparelho" é um contexto isolado do navegador (localStorage próprio). Nada sai para a internet.
const { iniciar } = require('./lib/harness.js');

(async function () {
  const H = await iniciar('teste-sync');
  // esperado: a etapa "queda de rede" faz o GitHub simulado responder como sem internet
  H.errosEsperados = /ERR_INTERNET_DISCONNECTED/;
  H.rodar(async function () {
    const { FX, ok, dormir, github: G } = H;
    const GID = FX.SYNC.gistId, ARQ = 'financas-casa.json';
    G.criarComo(GID, JSON.stringify(FX.estadoSintetico()));
    const remoto = function () { return JSON.parse(G.ler(GID, ARQ)); };
    const patches = function () { return G.log.filter(function (l) { return /^PATCH /.test(l); }).length; };
    // A: relógio 2 dias adiantado · B: relógio 3 dias atrasado (os dois em volta de 08/12/2026)
    const A = await H.novaPagina({ hoje: '2026-12-08T12:00:00', relogioMs: 2 * 864e5 });
    const B = await H.novaPagina({ hoje: '2026-12-08T12:00:00', relogioMs: -3 * 864e5 });
    ok(await A.entrar(FX.SENHAS.principal) && await B.entrar(FX.SENHAS.principal), 'dois aparelhos entraram com a senha sintética');
    const ocioso = "!Sync.ocupado && !Sync.cfg.pendente && Sync.status==='ok'";
    ok(await A.esperar(ocioso, 15000) && await B.esperar(ocioso, 15000), 'os dois começam sincronizados (revisão do GitHub guardada)');
    const lancar = function (P, desc) { return P.ev("App.mudar(function(S){ S.compras.push({ id: FC.uid(), cartaoId:'cartaoamz01', desc:" + JSON.stringify(desc) + ", cat:'OUTROS', valor: 11.11, inicio:'2027-01', pIni:1, pTotal:1 }); })"); };
    const tem = function (S, desc) { return (S.compras || []).some(function (c) { return c.desc === desc; }); };
    const conflito = function (P) { return P.esperar("!document.getElementById('modalFundo').hidden && /Os dois aparelhos mudaram/.test(document.getElementById('modal').textContent)", 15000); };
    const escolher = function (P, txt) { return P.ev("[...document.querySelectorAll('#modal [data-mi]')].find(b=>b.textContent===" + JSON.stringify(txt) + ").click()"); };

    // 1) relógio atrasado (B) e adiantado (A): a alteração vai mesmo assim
    await lancar(B, 'RELOGIO ATRASADO');
    ok(await B.esperar(ocioso, 15000) && tem(remoto(), 'RELOGIO ATRASADO'), 'aparelho com relógio atrasado envia a alteração (não fica presa)');
    await A.ev('void Sync.baixar()');
    ok(await A.esperar("App.S.compras.some(c=>c.desc==='RELOGIO ATRASADO') && " + ocioso, 15000), 'aparelho com relógio adiantado recebe a alteração');
    await lancar(A, 'RELOGIO ADIANTADO');
    ok(await A.esperar(ocioso, 15000) && tem(remoto(), 'RELOGIO ADIANTADO'), 'aparelho com relógio adiantado envia a alteração');
    await B.ev('void Sync.baixar()');
    ok(await B.esperar("App.S.compras.some(c=>c.desc==='RELOGIO ADIANTADO') && " + ocioso, 15000), 'aparelho atrasado recebe a do adiantado');

    // 2) dois aparelhos alterando ao mesmo tempo
    await A.ev('Sync.cfg.auto=false');
    await lancar(A, 'SO NO A');
    ok(await A.ev('Sync.cfg.pendente===true'), 'alteração do A entra na fila (sem envio automático)');
    await lancar(B, 'SO NO B');
    ok(await B.esperar(ocioso, 15000) && tem(remoto(), 'SO NO B'), 'B envia primeiro');
    const p0 = patches();
    await A.ev('void Sync.enviar()');
    ok(await conflito(A), 'A percebe que o GitHub mudou e abre a tela de conflito');
    ok(patches() === p0 && tem(remoto(), 'SO NO B') && !tem(remoto(), 'SO NO A'), 'A NÃO gravou por cima do B');
    const rec = JSON.parse(await A.ev("localStorage.getItem('financasCasa.recuperacao')"));
    ok(rec && tem(rec.local, 'SO NO A') && tem(rec.remoto, 'SO NO B'), 'as duas versões ficam guardadas no aparelho');
    await escolher(A, 'Manter a deste aparelho');
    ok(await A.esperar(ocioso, 15000) && tem(remoto(), 'SO NO A'), 'escolher "deste aparelho" grava a versão do A');
    await B.ev('void Sync.baixar()');
    ok(await B.esperar("App.S.compras.some(c=>c.desc==='SO NO A') && " + ocioso, 15000), 'B recebe a versão escolhida');

    // 3) conflito seguido de recuperação pela versão do GitHub
    await lancar(A, 'A DE NOVO');
    await lancar(B, 'B DE NOVO');
    await B.esperar(ocioso, 15000);
    await A.ev('void Sync.enviar()');
    ok(await conflito(A), 'novo conflito');
    await escolher(A, 'Decidir depois');
    ok(await A.ev("Sync.cfg.conflito===true && Sync.cfg.pendente===true && App.S.compras.some(c=>c.desc==='A DE NOVO')"), '"Decidir depois" não perde nada e mantém o aviso');
    await A.ev("App.tab='mes'; App.render()");
    ok(await A.ev("[...document.querySelectorAll('.faixa-alerta')].some(f=>/Conflito/.test(f.textContent))"), 'faixa "Conflito de sincronização" no Mês');
    await A.ev('void Sync.baixar()');
    ok(await conflito(A), 'sincronizar de novo reabre a escolha');
    await escolher(A, 'Manter a do GitHub');
    ok(await A.esperar("App.S.compras.some(c=>c.desc==='B DE NOVO') && !App.S.compras.some(c=>c.desc==='A DE NOVO') && !Sync.cfg.pendente", 15000), '"Manter a do GitHub" aplica a versão do B');
    const rec2 = JSON.parse(await A.ev("localStorage.getItem('financasCasa.recuperacao')"));
    ok(rec2 && tem(rec2.local, 'A DE NOVO'), 'a alteração descartada do A continua recuperável na cópia guardada');
    ok(await A.ev("(function(){ App.tab='ajustes'; App.render(); return !!document.querySelector('[data-act=syncRecBaixar]'); })()"), 'Ajustes oferece baixar a cópia guardada');

    // 4) outra gravação entre a leitura e a escrita (a API não tem gravação condicional)
    await A.ev("Sync.cfg.conflito=false; App.tab='mes'; App.render()");
    await lancar(A, 'CORRIDA A');
    G.antesDeEscrever = async function () { const S = remoto(); S.compras.push({ id: 'corridab01', cartaoId: 'cartaoamz01', desc: 'CORRIDA B', cat: 'OUTROS', valor: 1, inicio: '2027-01', pIni: 1, pTotal: 1 }); G.escrever(GID, { [ARQ]: JSON.stringify(S) }); };
    await A.ev('void Sync.enviar()');
    ok(await A.esperar("!document.getElementById('modalFundo').hidden && /ao mesmo tempo/.test(document.getElementById('modal').textContent)", 15000), 'gravação simultânea é detectada depois de gravar e abre o conflito');
    const rec3 = JSON.parse(await A.ev("localStorage.getItem('financasCasa.recuperacao')"));
    ok(rec3 && tem(rec3.remoto, 'CORRIDA B') && tem(remoto(), 'CORRIDA A'), 'a versão do outro aparelho fica guardada');
    await escolher(A, 'Manter a do outro aparelho');
    ok(await A.esperar(ocioso, 15000) && tem(remoto(), 'CORRIDA B') && await A.ev("App.S.compras.some(c=>c.desc==='CORRIDA B')"), '"Manter a do outro aparelho" grava a versão dele de volta (aparelhos convergem)');

    // 5) fechar a página com alteração pendente não grava às cegas
    await B.ev('void Sync.baixar()');
    ok(await B.esperar("App.S.compras.some(c=>c.desc==='CORRIDA B') && " + ocioso, 15000), 'B recebe a versão que convergiu');
    await A.ev('Sync.cfg.auto=false; Sync.salvarCfg()');
    await lancar(A, 'PENDENTE AO FECHAR');
    await lancar(B, 'B ENQUANTO A FECHA');
    ok(await B.esperar(ocioso, 15000) && tem(remoto(), 'B ENQUANTO A FECHA'), 'B grava enquanto A tem pendência');
    const p1 = patches();
    await A.ev("window.dispatchEvent(new PageTransitionEvent('pagehide', { persisted: false }))");
    await dormir(1500);
    ok(patches() === p1 && tem(remoto(), 'B ENQUANTO A FECHA') && !tem(remoto(), 'PENDENTE AO FECHAR'), 'pagehide não envia nada por cima do outro aparelho');
    await A.cdp('Page.reload');
    ok(await A.esperar("!!(window.App && App.S)", 20000) && await A.ev("App.S.compras.some(c=>c.desc==='PENDENTE AO FECHAR') && Sync.cfg.pendente===true"), 'ao reabrir, a alteração pendente continua no aparelho');
    await A.ev('Sync.cfg.auto=true; Sync.salvarCfg(); void Sync.baixar()');
    ok(await conflito(A), 'ao reabrir, a pendência contra o GitHub mudado vira conflito (não sobrescreve)');
    await escolher(A, 'Manter a deste aparelho');
    ok(await A.esperar(ocioso, 15000) && tem(remoto(), 'PENDENTE AO FECHAR'), 'depois da escolha, a pendência é enviada');

    // 6) queda de rede: fica só no aparelho e envia quando volta
    G.offline = true;
    await lancar(A, 'SEM REDE');
    ok(await A.esperar("Sync.cfg.pendente===true && /sem conexão/i.test(Sync.msg)", 15000), 'sem rede: "Alterações só neste aparelho" e a fila continua');
    ok(!tem(remoto(), 'SEM REDE'), 'nada foi gravado sem rede');
    G.offline = false;
    await A.ev("window.dispatchEvent(new Event('online'))");
    ok(await A.esperar(ocioso, 15000) && tem(remoto(), 'SEM REDE'), 'a rede voltou: a fila é enviada');

    // 7) o Gist não leva telefone/apikey e leva os reembolsos cifrados (AIS-FC-05)
    const txt = G.ler(GID, ARQ);
    ok(txt.indexOf('5500000000000') < 0 && !/"apikey"/.test(txt) && !/"fone"/.test(txt), 'o Gist não guarda telefone nem apikey do WhatsApp');
    ok(await A.ev("App.S.config.wa.fone === '5500000000000'"), 'o telefone continua no aparelho');
    // registro antigo (v22–v24, sem r:1) também não pode ir aberto
    await A.ev("App.S.log.push({ t: Date.now() - 864e5, tipo: 'novo', txt: 'Reembolso lançado: ANTIGO SIGILOSO R$ 1,00', k: '2026-11' }); App.salvar(false)");
    // ativa as notas (as duas senhas) e lança um reembolso
    await A.ev("App.tab='reembolsos'; App.cur='2027-01'; App.render(); document.querySelector('[data-act=novoReemb]').click()");
    await A.esperar("/Ativar notas fiscais/.test((document.querySelector('#modal h2')||{}).textContent||'')", 10000);
    await A.ev('(function(){ const f=document.getElementById("modal"); f.sp.value=' + JSON.stringify(FX.SENHAS.principal) + '; f.sl.value=' + JSON.stringify(FX.SENHAS.leitura) + '; f.querySelector("button[type=submit]").click(); })()');
    ok(await A.esperar("/Novo reembolso/.test((document.querySelector('#modal h2')||{}).textContent||'')", 45000), 'criar reembolso pede a proteção e depois abre o formulário');
    await A.ev("(function(){ const f=document.getElementById('modal'); f.nome.value='CONSULTA SIGILOSA TESTE'; f.valor.value='321,00'; f.pagoEm.value='2027-01-05'; f.querySelector('button[type=submit]').click(); })()");
    ok(await A.esperar(ocioso + " && App.S.reembolsos.length===1", 15000), 'reembolso sincronizado');
    const txt2 = G.ler(GID, ARQ), obj2 = JSON.parse(txt2);
    const valorAberto = /321[,.]00|"valor":321\b/.test(txt2); // (o texto cifrado em base64 pode ter "321" por acaso)
    const cifOk = txt2.indexOf('CONSULTA SIGILOSA') < 0 && txt2.indexOf('ANTIGO SIGILOSO') < 0 && !valorAberto && !obj2.reembolsos && !!obj2.reembolsosCifrado && obj2.reembolsosCifrado.v === 1;
    ok(cifOk, 'no Gist o reembolso está cifrado (nome e valor ilegíveis)' + (cifOk ? '' : ' ' + JSON.stringify({ nome: txt2.indexOf('CONSULTA SIGILOSA') >= 0, valor: valorAberto, aberto: !!obj2.reembolsos, cif: obj2.reembolsosCifrado ? Object.keys(obj2.reembolsosCifrado).join(',') + ' v=' + obj2.reembolsosCifrado.v : null })));
    await B.ev('void Sync.baixar()');
    ok(await B.esperar("App.S.reembolsos.some(r=>r.nome==='CONSULTA SIGILOSA TESTE')", 20000), 'outro aparelho com a senha principal abre os reembolsos');
    ok(await B.ev("App.S.log.some(e=>e.r===1 && /CONSULTA SIGILOSA TESTE/.test(e.txt)) && App.S.log.some(e=>/ANTIGO SIGILOSO/.test(e.txt))"), 'o histórico do reembolso chega ao outro aparelho pelo bloco cifrado');
    ok(!(obj2.log || []).some(function (e) { return e.r || /Reembolso/.test(e.txt); }), 'o histórico aberto do Gist não tem nenhum registro de reembolso');
    const L = await H.novaPagina({ hoje: '2026-12-08T12:00:00' });
    ok(await L.entrar(FX.SENHAS.leitura) && await L.esperar("App.leitura===true && App.S.reembolsos.some(r=>r.nome==='CONSULTA SIGILOSA TESTE')", 20000), 'aparelho com a senha de visualização também abre os reembolsos');
    ok(await L.ev("!Sync.cfg.token"), 'visualização não tem token');
    // aparelho sem nenhuma senha na sessão: reembolsos ficam protegidos e o bloco cifrado passa adiante intacto
    const sem = JSON.parse(await B.ev("(async function(){ App.notas.esquecerChave(); App.notasSenha=null; const S=await Sync.desserializar(" + JSON.stringify(obj2) + "); App.S.reembolsos=S.reembolsos; App.S.reembolsosCifrado=S.reembolsosCifrado; App.tab='reembolsos'; App.render();" +
      " const enviado = JSON.parse(await Sync.serializar(App.S)); return JSON.stringify({ trancado: /protegidos/.test(document.getElementById('app').textContent), igual: JSON.stringify(enviado.reembolsosCifrado)===JSON.stringify(" + JSON.stringify(obj2.reembolsosCifrado) + ") }); })()"));
    ok(sem.trancado && sem.igual, 'sem a chave: tela "protegidos" e o bloco cifrado é preservado ao enviar');
  });
})();
