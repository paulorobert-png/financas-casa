/* Finanças Casa — aba Cartões (fatura = soma dos lançamentos, parcelas que avançam sozinhas, compras fixas) */
(function () {
  'use strict';
  const FC = window.FC, App = window.App;

  function cartoesDoMes(S, k) {
    return S.cartoes.filter(function (c) {
      return FC.noIntervalo(k, c.inicio, c.fim) || App.mes().contas.some(function (ct) { return ct.tipo === 'cartao' && ct.refId === c.id; });
    });
  }
  function contaCartao(m, id) { return m.contas.find(function (ct) { return ct.tipo === 'cartao' && ct.refId === id; }); }
  function descricoesUsadas(S) {
    const vistos = {};
    S.compras.forEach(function (c) { vistos[c.desc] = 1; });
    return Object.keys(vistos).sort().slice(0, 300);
  }

  App.views.cartoes = function () {
    const S = App.S, k = App.cur, m = App.mes();
    const lista = cartoesDoMes(S, k);
    if (!lista.length) return '<div class="card vazio">Nenhum cartão. <button class="btn pri peq" data-act="novoCartao">+ Cartão</button></div>';
    if (!lista.some(function (c) { return c.id === App.ui.cartao; })) App.ui.cartao = lista[0].id;
    const cart = FC.acharCartao(S, App.ui.cartao);
    const ct = contaCartao(m, cart.id);
    const lanc = FC.lancamentos(S, cart.id, k);
    const totLanc = FC.totalLancamentos(S, cart.id, k);
    const total = ct ? FC.valorConta(S, k, ct) : totLanc;
    const cats = S.categorias;
    if (!App.ui.cat || cats.indexOf(App.ui.cat) < 0) App.ui.cat = cats[0];

    const abas = lista.map(function (c) {
      const cc = contaCartao(m, c.id);
      const v = cc ? FC.valorConta(S, k, cc) : FC.totalLancamentos(S, c.id, k);
      return '<button class="cartao-tab' + (c.id === cart.id ? ' ativo' : '') + '" data-act="selCartao" data-id="' + App.esc(c.id) + '"><b>' + App.esc(c.nome) + '</b><small>' + App.fmt(v) + (cc && cc.pago ? ' · pago ✓' : '') + '</small></button>';
    }).join('') + '<button class="cartao-tab" data-act="novoCartao" style="min-width:auto"><b>+</b><small>Cartão</small></button>';

    // agrupamento dos lançamentos
    const fixas = lanc.filter(function (l) { return l.c.fixo; });
    const parc = lanc.filter(function (l) { return !l.c.fixo && (l.c.pTotal || 1) > 1; });
    const vista = lanc.filter(function (l) { return !l.c.fixo && (l.c.pTotal || 1) <= 1; });
    function linha(l) {
      const c = l.c;
      const badge = c.fixo ? '<span class="tag blue">📌 fixa</span>' : (c.pTotal > 1 ? '<span class="tag or">' + l.n + '/' + c.pTotal + '</span>' : '');
      const resto = !c.fixo && c.pTotal > 1 && l.n < c.pTotal ? '<span>falta ' + App.fmt(FC.restoCompra(c, l.n)) + '</span>' : '';
      const nt = App.notas ? App.notas.tagHTML('compra', c.id, null, c.notas) : '';
      return '<div class="item clic' + (c.cor ? ' cor-' + App.esc(c.cor) : '') + '" data-act="editarCompra" data-id="' + App.esc(c.id) + '"><div style="min-width:0"><div class="nome">' + App.esc(c.desc) + '</div>' +
        (badge || resto || nt ? '<div class="sub">' + badge + nt + resto + '</div>' : '') + '</div><div class="valor">' + App.fmt(l.v) + App.quandoHTML(App.dataCurta(c.data)) + '</div><span></span></div>';
    }
    function grupo(tit, arr) {
      if (!arr.length) return '';
      const s = arr.reduce(function (a, l) { return a + l.v; }, 0);
      return '<div class="secao-tit">' + tit + ' (' + arr.length + ')<span class="dir">' + App.fmt(s) + '</span></div><div class="lista blocos">' + arr.map(linha).join('') + '</div>';
    }
    // resumo por categoria
    const porCat = {};
    lanc.forEach(function (l) { const c = l.c.cat || 'OUTROS'; porCat[c] = (porCat[c] || 0) + l.v; });
    if (ct && ct.ajuste) porCat['SEM DETALHE'] = (porCat['SEM DETALHE'] || 0) + Number(ct.ajuste);
    const catOrd = Object.keys(porCat).sort(function (a, b) { return porCat[b] - porCat[a]; });
    const maxCat = catOrd.length ? porCat[catOrd[0]] : 1;
    const resumoCat = catOrd.map(function (c) {
      return '<div style="display:grid;grid-template-columns:110px 1fr 90px;gap:8px;align-items:center;font-size:12px"><b>' + App.esc(c) + '</b>' +
        '<div class="barra" style="margin:0"><span style="width:' + Math.round(porCat[c] / maxCat * 100) + '%"></span></div><span style="text-align:right">' + App.fmt(porCat[c]) + '</span></div>';
    }).join('') || '<div class="nota">Sem lançamentos</div>';

    const chips = cats.map(function (c) { return '<button type="button" class="chip' + (c === App.ui.cat ? ' ativo' : '') + '" data-act="selCat" data-cat="' + App.esc(c) + '">' + App.esc(c) + '</button>'; }).join('') +
      '<button type="button" class="chip add" data-act="novaCat">+ categoria</button>';

    const fatura = ct
      ? '<div class="cartao-visual"><div class="topo-cc"><span class="chipcc"></span><span class="nome-cc">' + App.esc(cart.nome) + ' · gastos ' + App.esc(FC.nomeMesCurto(k)) + '</span>' +
        '<button class="btn peq" data-act="editarCartao" data-id="' + App.esc(cart.id) + '">Editar</button></div>' +
        '<div class="fatura-total">' + App.fmt(total) + '</div>' +
        '<div class="rod-cc">' + (ct.pago ? '<span class="tag ok">paga ' + App.dataBR(ct.pagoEm) + '</span>' : '<span class="tag">vence ' + App.dataBR(ct.venc) + '</span>') +
        '<span class="tag">lançamentos ' + App.fmt(totLanc) + '</span>' +
        '<button class="btn ' + (ct.pago ? '' : 'ok') + ' peq" data-act="pagar" data-id="' + App.esc(ct.id) + '" style="margin-left:auto">' + (ct.pago ? 'Desfazer pagamento' : '✓ Fatura paga') + '</button></div></div>' +
        '<div class="linha-btns" style="margin-top:10px">' + (ct.ajuste ? '' : '<button class="btn peq" data-act="editarAjuste" data-id="' + App.esc(ct.id) + '">+ Valor total sem detalhar</button>') +
        '<button class="btn peq" data-act="conferirPdf">🧾 Conferir com o PDF do banco</button></div>'
      : '<div class="vazio">A fatura deste cartão não está em ' + FC.nomeMes(k) + '. <button class="btn peq" data-act="incluirFatura" data-id="' + App.esc(cart.id) + '">Incluir neste mês</button></div>';

    // atalhos: fatura em que estou gastando (mês de hoje) × fatura que vence agora
    const kg = App.mesGasto(), kp = App.mesPagando();
    const ctP = S.meses[kp] ? contaCartao(S.meses[kp], cart.id) : null;
    const ciclo = '<div class="seg ciclo-cartao">' +
      '<button type="button" class="' + (k === kg ? 'ativo' : '') + '" data-act="irMes" data-k="' + App.esc(kg) + '">🛒 Gastando · ' + FC.nomeMesCurto(kg) + '</button>' +
      (kp !== kg ? '<button type="button" class="' + (k === kp ? 'ativo' : '') + '" data-act="irMes" data-k="' + App.esc(kp) + '">💸 Pagando · ' + FC.nomeMesCurto(kp) +
        (ctP ? (ctP.pago ? ' · paga ✓' : ' · vence ' + App.dataBR(ctP.venc)) : '') + '</button>' : '') + '</div>';

    return ciclo + '<div class="cartao-tabs">' + abas + '</div>' +
      '<div class="mes-layout" style="margin-top:12px">' +
      '<div class="col-esq">' +
      '<div class="card"><h3>Fatura<span class="dir"><button class="btn peq" data-act="histFaturas" data-id="' + App.esc(cart.id) + '">📜 Histórico de faturas</button></span></h3>' + fatura + '</div>' +
      '<div class="card"><h3>Novo lançamento · ' + FC.nomeMesCurto(k) + '<span class="dir"><button type="button" class="btn peq" data-act="gastoFoto">📷 Foto ou print</button></span></h3><form id="formCompra" class="grade" style="gap:8px" autocomplete="off">' +
      '<div class="form-linha l4"><label class="campo"><span>Descrição (opcional)</span><input name="desc" list="listaDesc" placeholder="Opcional"></label>' +
      '<label class="campo"><span>Valor (parcela)</span><input name="valor" inputmode="decimal" placeholder="0,00" required></label>' +
      '<label class="campo"><span>Parcela</span><input name="parc" placeholder="1/5"></label>' +
      '<label class="campo"><span>Data</span><input type="date" name="data" value="' + App.esc(dataPadrao(k)) + '"></label></div>' +
      '<datalist id="listaDesc">' + descricoesUsadas(S).map(function (d) { return '<option value="' + App.esc(d) + '">'; }).join('') + '</datalist>' +
      '<div class="chips">' + chips + '</div>' +
      '<div class="linha-btns" style="align-items:center"><label class="check"><input type="checkbox" name="fixa"> 📌 Fixa todo mês (até eu remover)</label>' +
      '<label class="check"><input type="checkbox" name="dividir"> Valor é o total (dividir)</label>' +
      '<button class="btn pri" style="margin-left:auto">Adicionar</button></div></form></div>' +
      '<div class="card"><h3>Por categoria</h3><div class="grade" style="gap:6px">' + resumoCat + '</div></div>' +
      proximaFatura(S, cart, k) + '</div>' +
      '<div class="col-esq"><div class="card"><h3>Lançamentos <span class="cont">' + (lanc.length + (ct && ct.ajuste ? 1 : 0)) + '</span><span class="dir"><b class="mono">' + App.fmt(total) + '</b></span></h3>' +
      (ct && ct.ajuste ? '<div class="secao-tit">Da planilha<span class="dir">' + App.fmt(ct.ajuste) + '</span></div><div class="lista blocos">' +
        '<div class="item sem-data clic" data-act="editarAjuste" data-id="' + App.esc(ct.id) + '"><div style="min-width:0"><div class="nome">Fatura ' + App.esc(cart.nome) + ' ' + FC.nomeMesCurto(k) + '</div><div class="sub"><span class="tag">SEM DETALHE</span><span>diferença entre o total da planilha e os gastos anotados</span></div></div><div class="valor">' + App.fmt(ct.ajuste) + '</div><span></span></div></div>' : '') +
      (lanc.length ? grupo('📌 Fixas', fixas) + grupo('🔁 Parceladas', parc) + grupo('🛒 À vista', vista) : (ct && ct.ajuste ? '' : '<div class="vazio">Nenhum lançamento neste mês.</div>')) +
      '</div></div></div>';
  };

  // Todas as faturas do cartão, mês a mês (planilha + o que for lançado)
  function historicoCartao(S, cart, kAtual) {
    const hoje = App.hojeISO();
    let tot = 0, totPago = 0, n = 0;
    const linhas = FC.chavesMeses(S).slice().reverse().map(function (k) {
      const ct = contaCartao(S.meses[k], cart.id);
      if (!ct) return '';
      const v = FC.valorConta(S, k, ct), nl = FC.lancamentos(S, cart.id, k).length;
      if (!v && !nl && k > kAtual) return '';
      tot += v; n++; if (ct.pago) totPago += v;
      const st = ct.pago ? '<span class="tag ok">paga</span>' : (ct.venc && ct.venc < hoje ? '<span class="tag bad">vencida</span>' : '<span class="tag">aberta</span>');
      return '<tr class="clic' + (k === kAtual ? ' atual' : '') + '" data-fat="' + App.esc(k) + '"><td><b>' + FC.nomeMesCurto(k) + '</b></td><td>' + App.dataBR(ct.venc) + '</td><td class="num">' + App.fmt(v) + '</td>' +
        '<td class="num">' + (nl ? nl + ' lanç.' : (ct.ajuste ? 'planilha' : '-')) + '</td><td>' + st + '</td></tr>';
    }).join('');
    return '<p class="nota">' + n + ' faturas · total <b class="mono">' + App.fmt(tot) + '</b></p>' +
      '<div class="tabela-wrap" style="max-height:60vh;overflow:auto"><table class="tab"><thead><tr><th>Gastos</th><th>Venc.</th><th class="num">Fatura</th><th class="num">Detalhe</th><th>Status</th></tr></thead><tbody>' +
      (linhas || '<tr><td colspan="5" class="mut">Sem faturas</td></tr>') + '</tbody>' +
      (n ? '<tfoot><tr class="total"><td colspan="2">Média por fatura</td><td class="num">' + App.fmt(tot / n) + '</td><td class="num">pago</td><td class="num">' + App.fmt(totPago) + '</td></tr></tfoot>' : '') + '</table></div>';
  }
  function linhaGasto(l) {
    const c = l.c;
    const badge = c.fixo ? '<span class="tag blue">📌 fixa</span>' : (c.pTotal > 1 ? '<span class="tag or">' + l.n + '/' + c.pTotal + '</span>' : '');
    return '<div class="item sem-data' + (c.cor ? ' cor-' + App.esc(c.cor) : '') + '"><div style="min-width:0"><div class="nome">' + App.esc(c.desc) + '</div>' + ((badge || (c.notas || []).length) ? '<div class="sub">' + badge + (App.notas ? App.notas.tagHTML('compra', c.id, null, c.notas) : '') + '</div>' : '') + '</div><div class="valor">' + App.fmt(l.v) + App.quandoHTML(App.dataCurta(c.data)) + '</div><span></span></div>';
  }
  // Gastos anotados numa fatura (para a tela suspensa)
  function gastosFatura(S, cart, k) {
    const ct = contaCartao(S.meses[k], cart.id), lanc = FC.lancamentos(S, cart.id, k);
    let h = '';
    if (ct && ct.ajuste) h += '<div class="secao-tit">Da planilha<span class="dir">' + App.fmt(ct.ajuste) + '</span></div><div class="item sem-data"><div style="min-width:0"><div class="nome">Valor total da fatura</div><div class="sub"><span class="tag">SEM DETALHE</span></div></div><div class="valor">' + App.fmt(ct.ajuste) + '</div><span></span></div>';
    if (lanc.length) h += '<div class="secao-tit">Lançamentos<span class="dir">' + App.fmt(FC.totalLancamentos(S, cart.id, k)) + '</span></div><div class="lista">' + lanc.map(linhaGasto).join('') + '</div>';
    return h || '<div class="vazio">Nenhum gasto anotado nesta fatura</div>';
  }
  App.acts.histFaturas = function (el) {
    const S = App.S, cart = FC.acharCartao(S, el.dataset.id || App.ui.cartao);
    if (!cart) return;
    App.modal({
      titulo: 'Histórico de faturas · ' + cart.nome, largo: true, corpo: historicoCartao(S, cart, App.cur),
      aoAbrir: function (f) {
        f.querySelectorAll('tr[data-fat]').forEach(function (tr) {
          tr.onclick = function () { abrirFatura(cart, tr.dataset.fat); };
        });
      },
      botoes: [{ txt: 'Fechar', principal: true }]
    });
  };
  function abrirFatura(cart, k) {
    const S = App.S, ct = contaCartao(S.meses[k], cart.id);
    App.modal({
      titulo: cart.nome + ' · ' + FC.nomeMes(k) + ' · ' + App.fmt(ct ? FC.valorConta(S, k, ct) : 0), largo: true,
      corpo: '<p class="nota">' + (ct ? (ct.pago ? 'Paga em ' + App.dataBR(ct.pagoEm) : 'Vence ' + App.dataBR(ct.venc)) : '') + '</p>' + gastosFatura(S, cart, k),
      botoes: [
        { txt: '‹ Voltar', esq: true, acao: function () { setTimeout(function () { App.acts.histFaturas({ dataset: { id: cart.id } }); }, 0); } },
        { txt: 'Abrir este mês', acao: function () { App.cur = k; App.ui.cartao = cart.id; App.tab = 'cartoes'; setTimeout(function () { App.render(); window.scrollTo(0, 0); }, 0); } },
        { txt: 'Fechar', cls: 'pri', principal: true }
      ]
    });
  }
  // O que já vai entrar na próxima fatura (parcelas que continuam e fixas)
  function proximaFatura(S, cart, k) {
    const prox = FC.addMes(k, 1), lanc = FC.lancamentos(S, cart.id, prox);
    // no computador já vem aberta; no celular vem minimizada (toque no título para abrir)
    const aberta = App.ui.proxAberta != null ? App.ui.proxAberta : window.innerWidth > 720;
    return '<details class="card dobra" id="proxFatura"' + (aberta ? ' open' : '') + '><summary><h3>Próxima fatura · ' + FC.nomeMesCurto(prox) + ' <span class="cont">' + lanc.length + '</span><span class="dir"><b class="mono">' + App.fmt(FC.totalLancamentos(S, cart.id, prox)) + '</b><i class="seta-dobra">⌄</i></span></h3></summary>' +
      (lanc.length ? '<div class="lista">' + lanc.map(linhaGasto).join('') + '</div>' : '<div class="vazio">Nenhuma parcela ou fixa para o próximo mês ainda</div>') + '</details>';
  }
  App.acts.irMes = function (el) { App.cur = el.dataset.k; App.render(); window.scrollTo(0, 0); };
  App.acts.editarAjuste = function (el) {
    const m = App.mes(), ct = m.contas.find(function (c) { return c.id === el.dataset.id; });
    if (!ct) return;
    App.modal({
      titulo: 'Valor sem detalhar · ' + FC.rotuloConta(App.S, App.cur, ct) + ' ' + FC.nomeMesCurto(App.cur),
      corpo: App.campoValor('Valor', 'valor', ct.ajuste || '', 'autofocus'),
      botoes: [
        { txt: 'Zerar', cls: 'perigo peq', esq: true, acao: function () { App.mudar(function () { ct.ajuste = 0; }); } },
        { txt: 'Cancelar' },
        { txt: 'Salvar', cls: 'pri', principal: true, acao: function (d) {
          const v = d.valor.trim() ? App.lerValor(d.valor, 'valor') : 0; if (v == null) return false;
          App.mudar(function () { ct.ajuste = v; });
        } }
      ]
    });
  };

  // depois de desenhar, liga o formulário de lançamento
  const renderOrig = App.render;
  App.render = function () {
    renderOrig();
    const pf = document.getElementById('proxFatura');
    if (pf) pf.addEventListener('toggle', function () { App.ui.proxAberta = pf.open; App.salvarUI(); });
    const f = document.getElementById('formCompra');
    if (f) f.onsubmit = function (ev) { ev.preventDefault(); adicionarCompra(f); };
    const at = document.querySelector('.cartao-tab.ativo');
    if (at) at.parentNode.scrollLeft = Math.max(0, at.offsetLeft - at.parentNode.offsetLeft - 12);
  };

  // data sugerida: hoje, quando o lançamento é no mês de hoje
  function dataPadrao(k) { return k === FC.hojeKey() ? App.hojeISO() : ''; }
  function adicionarCompra(f) {
    return salvarCompra({ desc: f.desc.value, valor: f.valor.value, parc: f.parc.value, fixa: f.fixa.checked, dividir: f.dividir.checked, data: f.data ? f.data.value : '' });
  }
  let ultimoLanc = null; // trava contra toque duplo no Adicionar
  // d = { desc, valor, parc, fixa, dividir } (vem do formulário da tela ou da janela do "+")
  function salvarCompra(d) {
    const S = App.S, k = App.cur;
    // descrição OU categoria: sem descrição, o lançamento leva o nome da categoria escolhida (ex.: MERCADO)
    const desc = FC.normNome(d.desc) || App.ui.cat;
    if (!desc) { App.toast('Escolha uma categoria ou escreva a descrição'); return false; }
    let v = App.lerValor(d.valor, 'valor'); if (v == null) return false;
    const fixa = !!d.fixa;
    let p = { ini: 1, total: 1 };
    if (!fixa && String(d.parc || '').trim()) {
      p = FC.parseParcela(d.parc);
      if (!p) { App.toast('Parcela no formato 1/5'); return false; }
    }
    let totalCompra = null;
    if (d.dividir && p.total > 1) { totalCompra = v; v = FC.r2(v / p.total); }
    const c = { id: FC.uid(), cartaoId: App.ui.cartao, desc: desc, cat: App.ui.cat, valor: v, inicio: k };
    if (fixa) { c.fixo = true; c.fim = null; } else { c.pIni = p.ini; c.pTotal = p.total; }
    if (/^\d{4}-\d{2}-\d{2}$/.test(d.data || '')) c.data = d.data;
    if (totalCompra != null) c.total = totalCompra; // guarda o total: as parcelas fecham nos centavos
    // o mesmo lançamento de novo em menos de 2 s é toque duplo: não grava outra vez
    const chave = [c.cartaoId, k, c.desc, c.valor, c.pIni || '', c.pTotal || '', c.fixo ? 1 : 0, c.data || ''].join('|'), agora = Date.now();
    if (ultimoLanc && ultimoLanc.chave === chave && agora - ultimoLanc.t < 2000) return true;
    ultimoLanc = { chave: chave, t: agora };
    // já tem um lançamento com o mesmo valor neste cartão e mês: pergunta antes de gravar
    const dup = d.semAviso ? null : FC.duplicadoDe(S, c, k);
    if (dup) {
      const cn = (FC.acharCartao(S, c.cartaoId) || {}).nome || '';
      setTimeout(function () { App.confirmar('Já tem "' + dup.c.desc + '" de ' + App.fmt(dup.v) + ' no ' + cn + ' em ' + FC.nomeMes(k) + '. Lançar mesmo assim?', gravar, 'Lançar mesmo assim'); }, 40);
      return true;
    }
    gravar();
    return true;
    function gravar() {
    App.mudar(function () { S.compras.push(c); });
    App.toast(desc + ' lançado' + (fixa ? ' (fixa)' : p.total > 1 ? ' (' + p.ini + '/' + p.total + ')' : ''), {
      txt: 'Desfazer', fn: function () { App.mudar(function (S2) { S2.compras = S2.compras.filter(function (x) { return x !== c; }); }); }
    });
    const nf = document.getElementById('formCompra');
    if (nf && window.matchMedia('(min-width: 721px)').matches) nf.desc.focus();
    }
  }
  // Janela de lançamento (celular, botão "+"): escolhe o cartão, a categoria e o valor
  App.acts.novoLancamento = function () {
    const S = App.S, k = App.cur;
    const lista = S.cartoes.filter(function (c) { return FC.noIntervalo(k, c.inicio, c.fim); });
    if (!lista.length) { App.toast('Crie um cartão primeiro'); return; }
    if (!lista.some(function (c) { return c.id === App.ui.cartao; })) App.ui.cartao = lista[0].id;
    if (!App.ui.cat || S.categorias.indexOf(App.ui.cat) < 0) App.ui.cat = S.categorias[0];
    App.modal({
      titulo: 'Novo gasto · ' + FC.nomeMesCurto(k), folha: true,
      corpo: '<div class="foto-linha"><button type="button" class="btn foto-btn" id="lcFoto">📷 Foto ou print</button><input type="file" id="lcArq" accept="image/*" hidden>' +
        '<img id="lcPrev" class="foto-prev" alt="" hidden><div id="lcOcr" class="ocr-status" hidden></div></div><div class="chips" id="lcVals"></div>' +
        '<div class="chips rolar" id="lcCartoes">' + lista.map(function (c) { return '<button type="button" class="chip' + (c.id === App.ui.cartao ? ' ativo' : '') + '" data-c="' + App.esc(c.id) + '">💳 ' + App.esc(c.nome) + '</button>'; }).join('') + '</div>' +
        '<label class="campo"><span>Valor</span><input name="valor" class="valor-grande" inputmode="decimal" placeholder="0,00" autofocus></label>' +
        '<div class="chips" id="lcCats">' + S.categorias.map(function (c) { return '<button type="button" class="chip' + (c === App.ui.cat ? ' ativo' : '') + '" data-cat="' + App.esc(c) + '">' + App.esc(c) + '</button>'; }).join('') + '</div>' +
        '<div class="form-linha l3"><label class="campo"><span>Descrição (opcional)</span><input name="desc" list="listaDesc" placeholder="Opcional"></label>' +
        '<label class="campo"><span>Parcela</span><input name="parc" placeholder="1/5"></label>' +
        '<label class="campo"><span>Data</span><input type="date" name="data" value="' + App.esc(dataPadrao(k)) + '"></label></div>' +
        '<div class="linha-btns"><label class="check"><input type="checkbox" name="fixa"> 📌 Fixa todo mês</label><label class="check"><input type="checkbox" name="dividir"> Valor é o total (dividir)</label></div>',
      aoAbrir: function (f) {
        f.querySelector('#lcCartoes').onclick = function (ev) {
          const b = ev.target.closest('[data-c]'); if (!b) return; ev.preventDefault();
          App.ui.cartao = b.dataset.c; f.querySelectorAll('#lcCartoes .chip').forEach(function (x) { x.classList.toggle('ativo', x === b); });
        };
        f.querySelector('#lcCats').onclick = function (ev) {
          const b = ev.target.closest('[data-cat]'); if (!b) return; ev.preventDefault();
          App.ui.cat = b.dataset.cat; f.querySelectorAll('#lcCats .chip').forEach(function (x) { x.classList.toggle('ativo', x === b); });
        };
        // foto/print: escolher arquivo, tirar foto (celular) ou colar o print (Ctrl+V no computador)
        const arq = f.querySelector('#lcArq');
        f.querySelector('#lcFoto').onclick = function (ev) { ev.preventDefault(); arq.value = ''; arq.click(); };
        arq.onchange = function () { if (arq.files[0] && App.ocr) App.ocr.processar(arq.files[0], f); };
        f.addEventListener('paste', function (ev) {
          const it = Array.prototype.find.call((ev.clipboardData || {}).items || [], function (x) { return /^image\//.test(x.type); });
          if (it && App.ocr) { ev.preventDefault(); App.ocr.processar(it.getAsFile(), f); }
        });
        if (App.ui.abrirFoto) { App.ui.abrirFoto = false; arq.click(); }
        else setTimeout(function () { const v = f.querySelector('[name=valor]'); if (v) v.focus(); }, 250);
      },
      botoes: [{ txt: 'Cancelar', cls: 'grande' }, { txt: 'Adicionar', cls: 'pri grande', principal: true, acao: function (d) {
        const ok = salvarCompra(d); App.salvarUI(); return ok === false ? false : undefined;
      } }]
    });
  };

  App.acts.selCartao = function (el) { App.ui.cartao = el.dataset.id; App.render(); };
  App.acts.selCat = function (el) {
    App.ui.cat = el.dataset.cat;
    document.querySelectorAll('#formCompra .chip[data-cat]').forEach(function (b) { b.classList.toggle('ativo', b.dataset.cat === App.ui.cat); });
    App.salvarUI();
  };
  App.acts.novaCat = function () {
    App.modal({
      titulo: 'Nova categoria', corpo: App.campo('Nome', 'nome', '', 'autofocus placeholder="Ex.: PADARIA"'),
      botoes: [{ txt: 'Cancelar' }, { txt: 'Criar', cls: 'pri', principal: true, acao: function (d) {
        const n = FC.normNome(d.nome).toUpperCase(); if (!n) return false;
        App.mudar(function (S) { if (S.categorias.indexOf(n) < 0) S.categorias.push(n); App.ui.cat = n; });
      } }]
    });
  };
  App.chg.ajuste = function (el) {
    const m = App.mes(), ct = m.contas.find(function (c) { return c.id === el.dataset.id; });
    if (!ct) return;
    const v = el.value.trim() ? FC.parseValor(el.value) : 0;
    if (v == null) { App.toast('Valor inválido'); return; }
    App.mudar(function () { ct.ajuste = v; });
  };
  App.acts.incluirFatura = function (el) {
    App.mudar(function (S) {
      const m = App.mes(); delete m.excluidos['c:' + el.dataset.id];
      const cart = FC.acharCartao(S, el.dataset.id);
      if (cart && !FC.noIntervalo(App.cur, cart.inicio, cart.fim)) {
        m.contas.push({ id: FC.uid(), tipo: 'cartao', refId: cart.id, nome: cart.nome, ajuste: 0, venc: FC.vencDe(App.S, App.cur, cart.dia), pago: false, pagoEm: null });
      } else FC.preencherMes(S, App.cur);
    });
  };

  App.acts.novoCartao = function () {
    const k = App.cur;
    App.modal({
      titulo: 'Novo cartão',
      corpo: '<div class="form-linha">' + App.campo('Nome', 'nome', '', 'autofocus placeholder="Ex.: Nubank"') + App.campo('Dia do vencimento', 'dia', '10', 'inputmode="numeric"') + '</div>',
      botoes: [{ txt: 'Cancelar' }, { txt: 'Criar', cls: 'pri', principal: true, acao: function (d) {
        const nome = FC.normNome(d.nome); if (!nome) { App.toast('Informe o nome'); return false; }
        const c = { id: FC.uid(), nome: nome, dia: Math.min(31, Math.max(1, parseInt(d.dia, 10) || 10)), inicio: k, fim: null };
        App.mudar(function (S) { S.cartoes.push(c); FC.reconciliar(S, k); App.ui.cartao = c.id; });
      } }]
    });
  };
  App.acts.editarCartao = function (el) {
    const S = App.S, k = App.cur, cart = FC.acharCartao(S, el.dataset.id);
    if (!cart) return;
    App.modal({
      titulo: 'Cartão ' + cart.nome,
      corpo: '<div class="form-linha">' + App.campo('Nome', 'nome', cart.nome) + App.campo('Dia do vencimento', 'dia', cart.dia, 'inputmode="numeric"') + '</div>' +
        '<label class="check"><input type="checkbox" name="ajVenc" checked> Atualizar o vencimento das faturas não pagas a partir deste mês</label>',
      botoes: [
        { txt: 'Encerrar cartão', cls: 'perigo peq', esq: true, acao: function () {
          App.confirmar('Encerrar ' + cart.nome + ' a partir de ' + FC.nomeMes(k) + '? Meses anteriores ficam como estão.', function () {
            App.mudar(function (S2) { cart.fim = FC.addMes(k, -1); FC.reconciliar(S2, k); });
          }, 'Encerrar');
          return false;
        } },
        { txt: 'Cancelar' },
        { txt: 'Salvar', cls: 'pri', principal: true, acao: function (d) {
          App.mudar(function (S2) {
            cart.nome = FC.normNome(d.nome) || cart.nome;
            cart.dia = Math.min(31, Math.max(1, parseInt(d.dia, 10) || cart.dia));
            FC.chavesMeses(S2).forEach(function (x) {
              S2.meses[x].contas.forEach(function (c) {
                if (c.tipo === 'cartao' && c.refId === cart.id) { c.nome = cart.nome; if (d.ajVenc && x >= k && !c.pago) c.venc = FC.vencDe(App.S, x, cart.dia); }
              });
            });
          });
        } }
      ]
    });
  };

  const CORES = [['', 'Sem cor'], ['vermelho', 'Vermelho'], ['laranja', 'Laranja'], ['amarelo', 'Amarelo'], ['verde', 'Verde'], ['azul', 'Azul'], ['roxo', 'Roxo'], ['rosa', 'Rosa'], ['cinza', 'Cinza']];
  App.acts.editarCompra = function (el) {
    const S = App.S, k = App.cur;
    const c = S.compras.find(function (x) { return x.id === el.dataset.id; });
    if (!c) return;
    const n = FC.compraEm(c, k);
    const catOpts = S.categorias.concat(S.categorias.indexOf(c.cat) < 0 && c.cat ? [c.cat] : []).map(function (x) { return '<option' + (x === c.cat ? ' selected' : '') + '>' + App.esc(x) + '</option>'; }).join('');
    const cartOpts = S.cartoes.map(function (x) { return '<option value="' + App.esc(x.id) + '"' + (x.id === c.cartaoId ? ' selected' : '') + '>' + App.esc(x.nome) + '</option>'; }).join('');
    let corpo = App.campo('Descrição', 'desc', c.desc) +
      '<div class="form-linha">' + App.campoValor(c.fixo ? 'Valor por mês' : 'Valor da parcela', 'valor', c.valor, 'autofocus') +
      '<label class="campo"><span>Categoria</span><select name="cat">' + catOpts + '</select></label></div>' +
      '<div class="form-linha"><label class="campo"><span>Cartão</span><select name="cartaoId">' + cartOpts + '</select></label>' +
      '<label class="campo"><span>Data da compra</span><input type="date" name="data" value="' + App.esc(c.data || '') + '"></label></div>' +
      '<div class="campo"><span>Cor</span><div class="cores">' + CORES.map(function (x) {
        return '<label class="cor-op' + (x[0] ? ' cor-' + x[0] : ' sem-cor') + '" title="' + App.esc(x[1]) + '"><input type="radio" name="cor" value="' + x[0] + '"' + ((c.cor || '') === x[0] ? ' checked' : '') + '><i></i></label>';
      }).join('') + '</div></div>';
    if (!c.fixo) corpo += App.campo('Parcela neste mês / total', 'parc', n + '/' + (c.pTotal || 1)) +
      '<p class="nota">Começou em ' + FC.nomeMes(c.inicio) + '. Total da compra: ' + App.fmt(FC.totalCompra(c)) + '.</p>';
    else corpo += '<p class="nota">Fixa desde ' + FC.nomeMes(c.inicio) + '.</p>';

    const botoes = [];
    if (c.fixo) {
      botoes.push({ txt: 'Tirar só deste mês', cls: 'perigo peq', esq: true, acao: function () { App.mudar(function () { c.pular = c.pular || {}; c.pular[k] = true; }); } });
      botoes.push({ txt: 'Remover (deste mês em diante)', cls: 'perigo peq', esq: true, acao: function () {
        App.mudar(function (S2) { if (c.inicio >= k) S2.compras = S2.compras.filter(function (x) { return x !== c; }); else c.fim = FC.addMes(k, -1); });
        App.toast(c.desc + ' não entra mais a partir de ' + FC.nomeMes(k));
      } });
    } else {
      botoes.push({ txt: 'Excluir compra', cls: 'perigo peq', esq: true, acao: function () {
        App.confirmar('Excluir "' + c.desc + '"' + (c.pTotal > 1 ? ' e todas as ' + c.pTotal + ' parcelas' : '') + '?', function () {
          App.mudar(function (S2) { S2.compras = S2.compras.filter(function (x) { return x !== c; }); });
        }, 'Excluir');
        return false;
      } });
    }
    botoes.push({ txt: 'Cancelar' });
    botoes.push({ txt: 'Salvar', cls: 'pri', principal: true, acao: function (d) {
      const v = App.lerValor(d.valor, 'valor'); if (v == null) return false;
      let p = null;
      if (!c.fixo) { p = FC.parseParcela(d.parc); if (!p) { App.toast('Parcela no formato 2/5'); return false; } }
      App.mudar(function (S2) {
        const desc = FC.normNome(d.desc) || c.desc;
        if (c.fixo && v !== c.valor && c.inicio < k) {
          // valor novo só daqui pra frente: fecha a antiga e abre uma nova
          const nova = Object.assign({}, c, { id: FC.uid(), inicio: k, valor: v, desc: desc, cat: d.cat, cartaoId: d.cartaoId, pular: {} });
          if (d.cor) nova.cor = d.cor; else delete nova.cor;
          if (/^\d{4}-\d{2}-\d{2}$/.test(d.data || '')) nova.data = d.data; else delete nova.data;
          c.fim = FC.addMes(k, -1);
          S2.compras.push(nova);
          return;
        }
        if (c.total != null && (v !== c.valor || (p && p.total !== (c.pTotal || 1)))) delete c.total; // mudou o valor ou o nº de parcelas: vale o valor digitado
        c.desc = desc; c.cat = d.cat; c.valor = v; c.cartaoId = d.cartaoId;
        if (d.cor) c.cor = d.cor; else delete c.cor;
        if (/^\d{4}-\d{2}-\d{2}$/.test(d.data || '')) c.data = d.data; else delete c.data;
        if (p && c.soMes) { c.pIni = p.ini; c.pTotal = p.total; }
        else if (p) {
          c.pTotal = p.total;
          let ini = p.ini - FC.difMes(c.inicio, k);
          if (ini < 1) { c.inicio = FC.addMes(c.inicio, 1 - ini); ini = 1; }
          c.pIni = ini;
        }
      });
    } });
    if (App.notas) corpo += '<div class="linha-btns" style="margin-top:8px">' + App.notas.botaoHTML('compra', c.id, null, c.notas, true) + '</div>';
    App.modal({ titulo: c.desc, corpo: corpo, botoes: botoes });
  };
})();
