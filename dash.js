/* Finanças Casa — aba Dash: cartões que giram e mostram o gráfico. Filtro por ano e mês. */
(function () {
  'use strict';
  const FC = window.FC, App = window.App;
  const COR = ['#FF9900', '#232F3E', '#2f6fec', '#0f9d58', '#e0393e', '#7c3aed', '#0891b2', '#d97706', '#db2777', '#65a30d', '#475569', '#ea580c', '#0d9488', '#9333ea', '#be123c'];
  let tiles = [];

  function anos(S) {
    const s = {};
    FC.chavesMeses(S).forEach(function (k) { s[k.slice(0, 4)] = 1; });
    s[String(new Date().getFullYear())] = 1;
    return Object.keys(s).sort();
  }
  function periodo() {
    const S = App.S, lst = anos(S);
    if (!App.ui.dashAno || lst.indexOf(App.ui.dashAno) < 0) App.ui.dashAno = App.cur.slice(0, 4);
    if (lst.indexOf(App.ui.dashAno) < 0) App.ui.dashAno = lst[lst.length - 1];
    const ano = App.ui.dashAno, mes = App.ui.dashMes || '';
    const doAno = [];
    for (let m = 1; m <= 12; m++) doAno.push(FC.mesKey(+ano, m));
    const ks = (mes ? [FC.mesKey(+ano, +mes)] : doAno).filter(function (k) { return S.meses[k]; });
    return { ano: ano, mes: mes, doAno: doAno, ks: ks, anos: lst };
  }
  function soma(obj, k, v) { obj[k] = (obj[k] || 0) + (Number(v) || 0); }
  // Lista de compras de uma categoria no período (todos os cartões ou só o do card)
  function comprasDaCategoria(t, cat) {
    const S = App.S, p = periodo(), cartId = t.id === 'cat-geral' ? null : t.id.slice(4);
    const out = [];
    p.ks.forEach(function (k) {
      S.meses[k].contas.forEach(function (ct) {
        if (ct.tipo !== 'cartao' || (cartId && ct.refId !== cartId)) return;
        const cart = FC.acharCartao(S, ct.refId), nomeCart = cart ? cart.nome : '';
        FC.lancamentos(S, ct.refId, k).forEach(function (l) {
          if ((l.c.cat || 'OUTROS') !== cat) return;
          out.push({ k: k, cartId: ct.refId, cid: l.c.id, desc: l.c.desc, valor: l.v, cartao: nomeCart, parc: l.c.fixo ? 'fixa' : (l.c.pTotal > 1 ? l.n + '/' + l.c.pTotal : ''), cor: l.c.cor, data: l.c.data });
        });
        if (cat === 'SEM DETALHE' && ct.ajuste) out.push({ k: k, cartId: ct.refId, ajusteId: ct.id, desc: 'Fatura ' + nomeCart + ' (sem detalhe)', valor: Number(ct.ajuste), cartao: nomeCart, parc: '' });
      });
    });
    return out.sort(function (a, b) { return a.k < b.k ? 1 : a.k > b.k ? -1 : b.valor - a.valor; });
  }
  function abrirCategoria(t, cat) {
    const lst = comprasDaCategoria(t, cat), geral = t.id === 'cat-geral';
    const tot = lst.reduce(function (s, x) { return s + x.valor; }, 0);
    let mes = '', h = '';
    lst.forEach(function (x, i) {
      if (x.k !== mes) { mes = x.k; const sub = lst.filter(function (y) { return y.k === mes; }).reduce(function (s, y) { return s + y.valor; }, 0); h += '<div class="secao-tit">' + FC.nomeMes(mes) + '<span class="dir">' + App.fmt(sub) + '</span></div>'; }
      h += '<div class="item sem-data clic' + (x.cor ? ' cor-' + App.esc(x.cor) : '') + '" data-ir="' + i + '"><div style="min-width:0"><div class="nome">' + App.esc(x.desc) + '</div>' +
        ((geral || x.parc) ? '<div class="sub">' + (geral ? '<span class="tag blue">💳 ' + App.esc(x.cartao) + '</span>' : '') + (x.parc ? '<span class="tag or">' + App.esc(x.parc) + '</span>' : '') + '</div>' : '') +
        '</div><div class="valor">' + App.fmt(x.valor) + App.quandoHTML(App.dataCurta(x.data)) + '</div><span></span></div>';
    });
    App.modal({
      titulo: cat + ' · ' + t.tit + ' · ' + App.fmt(tot), largo: true,
      corpo: '<p class="nota">' + lst.length + ' compras · ' + App.esc(rotuloPeriodo) + '</p><div class="lista cat-lista">' + (h || '<div class="vazio">Nenhuma compra</div>') + '</div>',
      botoes: [{ txt: 'Fechar', cls: 'pri', principal: true }],
      aoAbrir: function (f) { f.querySelectorAll('[data-ir]').forEach(function (el) { el.onclick = function (ev) { ev.preventDefault(); irParaCompra(lst[+el.dataset.ir]); }; }); }
    });
  }
  // Abre Cartões no mês e no cartão da compra e destaca a linha dela
  function irParaCompra(x) {
    if (!x || !FC.acharCartao(App.S, x.cartId)) return;
    App.fecharModal(); fecharZoomJa();
    App.ui.cartao = x.cartId;
    App.trocarAba('cartoes', x.k);
    if (App.cur !== x.k || App.ui.cartao !== x.cartId) { App.cur = x.k; App.ui.cartao = x.cartId; App.render(); window.scrollTo(0, 0); }
    setTimeout(function () {
      const main = document.getElementById('app');
      const ativo = main.querySelector('.cartao-tab.ativo'), abas = main.querySelector('.cartao-tabs');
      if (ativo && abas) abas.scrollLeft = Math.max(0, ativo.offsetLeft - abas.offsetLeft - 12);
      const act = x.cid ? 'editarCompra' : 'editarAjuste', id = x.cid || x.ajusteId;
      const alvo = Array.prototype.find.call(main.querySelectorAll('[data-act="' + App.esc(act) + '"]'), function (el) { return el.dataset.id === id; });
      if (!alvo) { App.toast('Compra não encontrada neste mês'); return; }
      alvo.scrollIntoView({ behavior: 'smooth', block: 'center' });
      alvo.classList.add('achado');
      setTimeout(function () { alvo.classList.remove('achado'); }, 2600);
    }, 60);
  }
  App.abrirCategoriaDash = function (id, cat) { const t = tiles.find(function (x) { return x.id === id; }); if (t) abrirCategoria(t, cat); };
  function catsCartao(S, k, ct, alvo) {
    FC.lancamentos(S, ct.refId, k).forEach(function (l) { soma(alvo, l.c.cat || 'OUTROS', l.v); });
    if (ct.ajuste) soma(alvo, 'SEM DETALHE', ct.ajuste);
  }
  function agregar(S, ks) {
    const r = { entradas: 0, saidas: 0, pago: 0, cartoes: 0, fin: 0, qtd: 0, qtdPagas: 0, porConta: {}, porCat: {}, porEntrada: {}, porFin: {}, porCartao: {}, catPorCartao: {}, lancPorCartao: {} };
    ks.forEach(function (k) {
      const m = S.meses[k], t = FC.totaisMes(S, k);
      if (m.parcial) { // mês só com cartões: entra só nos números de cartão
        r.cartoes += t.cartoes;
        m.contas.forEach(function (ct) {
          if (ct.tipo !== 'cartao') return;
          soma(r.porCartao, ct.refId, FC.valorConta(S, k, ct));
          r.catPorCartao[ct.refId] = r.catPorCartao[ct.refId] || {};
          catsCartao(S, k, ct, r.catPorCartao[ct.refId]); catsCartao(S, k, ct, r.porCat);
          r.lancPorCartao[ct.refId] = (r.lancPorCartao[ct.refId] || 0) + FC.lancamentos(S, ct.refId, k).length;
        });
        return;
      }
      r.entradas += t.entradas; r.saidas += t.saidas; r.pago += t.pago; r.cartoes += t.cartoes; r.qtd += t.qtd; r.qtdPagas += t.qtdPagas;
      m.entradas.forEach(function (e) { soma(r.porEntrada, FC.nomeEntrada(S, e), e.valor); });
      m.contas.forEach(function (ct) {
        const v = FC.valorConta(S, k, ct);
        soma(r.porConta, FC.grupoConta(S, ct), v);
        if (ct.tipo === 'fin') { r.fin += v; soma(r.porFin, FC.grupoConta(S, ct), v); }
        if (ct.tipo === 'cartao') {
          soma(r.porCartao, ct.refId, v);
          r.catPorCartao[ct.refId] = r.catPorCartao[ct.refId] || {};
          catsCartao(S, k, ct, r.catPorCartao[ct.refId]);
          catsCartao(S, k, ct, r.porCat);
          r.lancPorCartao[ct.refId] = (r.lancPorCartao[ct.refId] || 0) + FC.lancamentos(S, ct.refId, k).length;
        }
      });
    });
    ['entradas', 'saidas', 'pago', 'cartoes', 'fin'].forEach(function (x) { r[x] = FC.r2(r[x]); });
    r.sobra = FC.r2(r.entradas - r.saidas);
    return r;
  }
  function ordenar(obj) { return Object.keys(obj || {}).map(function (k) { return [k, FC.r2(obj[k])]; }).filter(function (x) { return x[1]; }).sort(function (a, b) { return b[1] - a[1]; }); }
  function pct(a, b) { return b ? Math.round(a / b * 100) : 0; }

  // mini gráfico de linha no verso... e na frente (tendência do ano)
  function spark(vals, cor) {
    const v = vals.map(function (x) { return x == null ? null : x; });
    const nums = v.filter(function (x) { return x != null; });
    if (nums.length < 2) return '';
    const mn = Math.min.apply(null, nums.concat(0)), mx = Math.max.apply(null, nums), amp = (mx - mn) || 1;
    const pts = []; v.forEach(function (x, i) { if (x != null) pts.push([i / (v.length - 1) * 100, 30 - (x - mn) / amp * 26 - 2]); });
    const d = pts.map(function (p, i) { return (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1); }).join(' ');
    return '<svg class="spark" viewBox="0 0 100 32" preserveAspectRatio="none"><path d="' + d + ' L' + pts[pts.length - 1][0].toFixed(1) + ' 32 L' + pts[0][0].toFixed(1) + ' 32 Z" fill="' + cor + '" opacity=".12"/><path d="' + App.esc(d) + '" fill="none" stroke="' + cor + '" stroke-width="2" vector-effect="non-scaling-stroke"/></svg>';
  }
  function barrinhas(lista, total) {
    return '<div class="t-barras">' + lista.slice(0, 3).map(function (x, i) {
      return '<div><span>' + App.esc(x[0]) + '</span><i><b style="width:' + pct(x[1], total) + '%;background:' + (x[0] === 'SEM DETALHE' ? '#cbd2dc' : COR[i % COR.length]) + '"></b></i><em>' + pct(x[1], total) + '%</em></div>';
    }).join('') + '</div>';
  }

  function montarTiles(S, p, r) {
    const tot = p.doAno.map(function (k) { return S.meses[k] && !S.meses[k].parcial ? FC.totaisMes(S, k) : null; });
    const serie = function (f) { return tot.map(function (t) { return t ? f(t) : null; }); };
    const nM = p.ks.length || 1, cont = ordenar(r.porConta), ents = ordenar(r.porEntrada), cats = ordenar(r.porCat);
    const media = p.mes ? '' : ' · média ' + App.fmt(r.saidas / nM) + '/mês';
    const T = [];
    T.push({ id: 'es', tit: 'Entradas × Saídas', cor: '#0f9d58', grupo: 'geral',
      frente: '<div class="t-par"><div><small>Entradas</small><b class="pos">' + App.fmt(r.entradas) + '</b></div><div><small>Saídas</small><b class="neg">' + App.fmt(r.saidas) + '</b></div></div>' +
        '<div class="t-det">Comprometido ' + pct(r.saidas, r.entradas) + '% da renda' + media + '</div>' + spark(serie(function (t) { return t.saidas; }), '#e0393e'),
      graf: 'es' });
    T.push({ id: 'sobra', tit: 'Sobra do mês', cor: '#FF9900', grupo: 'geral',
      frente: '<b class="t-val ' + App.classeSinal(r.sobra) + '">' + App.fmt(r.sobra) + '</b><div class="t-det">' + (p.mes ? 'no mês' : 'no período · ' + tot.filter(function (t) { return t && t.sobra < 0; }).length + ' meses no vermelho') + '</div>' + spark(serie(function (t) { return t.sobra; }), '#FF9900'),
      graf: 'sobra' });
    T.push({ id: 'pago', tit: 'Pago × a pagar', cor: '#2f6fec', grupo: 'geral',
      frente: '<b class="t-val">' + r.qtdPagas + '<span class="mut" style="font-size:.6em">/' + r.qtd + '</span></b><div class="t-det">contas pagas · falta ' + App.fmt(r.saidas - r.pago) + '</div>' +
        '<div class="segmentos" style="grid-template-columns:repeat(' + Math.min(40, Math.max(1, r.qtd)) + ',1fr)">' + Array.from({ length: Math.min(40, r.qtd) }, function (x, i) { return '<i class="' + (i < Math.round(r.qtdPagas / Math.max(1, r.qtd) * Math.min(40, r.qtd)) ? 'on' : '') + '"></i>'; }).join('') + '</div>',
      graf: 'pago' });
    T.push({ id: 'contas', tit: 'Saídas por conta', cor: '#7c3aed', grupo: 'geral',
      frente: cont.length ? '<div class="t-det">Maior gasto</div><b class="t-val">' + App.esc(cont[0][0]) + '</b><div class="t-det">' + App.fmt(cont[0][1]) + ' · ' + pct(cont[0][1], r.saidas) + '% das saídas</div>' + barrinhas(cont, r.saidas) : '<div class="vazio">Sem dados</div>',
      graf: 'contas' });
    T.push({ id: 'entr', tit: 'Entradas por fonte', cor: '#0d9488', grupo: 'geral',
      frente: ents.length ? '<div class="t-det">Maior fonte</div><b class="t-val">' + App.esc(ents[0][0]) + '</b><div class="t-det">' + App.fmt(ents[0][1]) + ' · ' + pct(ents[0][1], r.entradas) + '% das entradas</div>' + barrinhas(ents, r.entradas) : '<div class="vazio">Sem dados</div>',
      graf: 'entr' });
    T.push({ id: 'faturas', tit: 'Faturas dos cartões', cor: '#232F3E', grupo: 'geral',
      frente: '<b class="t-val">' + App.fmt(r.cartoes) + '</b><div class="t-det">' + pct(r.cartoes, r.saidas) + '% das saídas</div>' + spark(serie(function (t) { return t.cartoes; }), '#232F3E'),
      graf: 'faturas' });
    T.push({ id: 'fin', tit: 'Carro + empréstimo', cor: '#ea580c', grupo: 'geral',
      frente: '<b class="t-val">' + App.fmt(r.fin) + '</b><div class="t-det">pago no período · ' + pct(r.fin, r.saidas) + '% das saídas</div>' +
        S.financiamentos.map(function (f) { const fr = FC.finResumo(S, f); return '<div class="t-fin"><span>' + App.esc(f.nome) + '</span><span class="mono">' + fr.pagas + (fr.total ? '/' + fr.total : ' pagas') + '</span></div>'; }).join(''),
      graf: 'fin' });
    T.push({ id: 'tabela', tit: 'Contas do período', cor: '#475569', grupo: 'geral',
      frente: '<b class="t-val">' + cont.length + '</b><div class="t-det">contas diferentes · ' + App.fmt(r.saidas) + '</div>' + barrinhas(cont, r.saidas),
      tabela: '<div class="tabela-wrap t-tab"><table class="tab"><thead><tr><th>Conta</th><th class="num">Total</th><th class="num">%</th></tr></thead><tbody>' +
        cont.map(function (x) { return '<tr><td>' + App.esc(x[0]) + '</td><td class="num">' + App.fmt(x[1]) + '</td><td class="num">' + pct(x[1], r.saidas) + '%</td></tr>'; }).join('') + '</tbody></table></div>' });
    // cartões por tipo de gasto: geral + um por cartão
    const totCat = cats.reduce(function (s, x) { return s + x[1]; }, 0);
    T.push({ id: 'cat-geral', tit: 'Todos os cartões', cor: '#FF9900', grupo: 'cat', dados: cats,
      frente: catFrente(cats, totCat, Object.keys(r.lancPorCartao).reduce(function (s, id) { return s + r.lancPorCartao[id]; }, 0)), graf: 'cat' });
    S.cartoes.forEach(function (c, i) {
      const lc = ordenar(r.catPorCartao[c.id]), t = lc.reduce(function (s, x) { return s + x[1]; }, 0);
      if (!t && (c.fim && c.fim < p.doAno[0])) return;
      T.push({ id: 'cat-' + c.id, tit: c.nome, cor: COR[(i + 2) % COR.length], grupo: 'cat', dados: lc, frente: catFrente(lc, t, r.lancPorCartao[c.id] || 0), graf: 'cat' });
    });
    return T;
  }
  function catFrente(lista, total, nLanc) {
    if (!total) return '<b class="t-val">' + App.fmt(0) + '</b><div class="t-det">sem gastos no período</div>';
    const top = lista.filter(function (x) { return x[0] !== 'SEM DETALHE'; })[0];
    return '<b class="t-val">' + App.fmt(total) + '</b><div class="t-det">' + nLanc + ' lançamentos' + (top ? ' · mais gasto: <b>' + App.esc(top[0]) + '</b>' : '') + '</div>' + barrinhas(lista, total);
  }

  function frenteHTML(t) {
    return '<div class="t-tit">' + App.esc(t.tit) + '<span class="t-gira">⟳</span></div><div class="t-corpo">' + t.frente + '</div>';
  }
  function tileHTML(t) {
    return '<div class="flip" data-act="zoom" data-id="' + App.esc(t.id) + '" style="--ac:' + t.cor + '"><div class="flip-in"><div class="face frente">' + frenteHTML(t) + '</div></div></div>';
  }
  let rotuloPeriodo = '';

  App.views.dash = function () {
    const S = App.S, p = periodo(), r = agregar(S, p.ks);
    tiles = montarTiles(S, p, r);
    const rotulo = rotuloPeriodo = p.mes ? FC.nomeMes(FC.mesKey(+p.ano, +p.mes)) : 'Ano ' + p.ano + ' · ' + p.ks.length + ' meses com dados';
    return '<div class="card" style="margin-bottom:12px"><div class="filtros"><b class="mono" style="letter-spacing:.12em">DASH</b>' +
      '<select data-chg="dashAno" aria-label="Ano">' + p.anos.map(function (a) { return '<option' + (a === p.ano ? ' selected' : '') + '>' + a + '</option>'; }).join('') + '</select>' +
      '<span class="pill-mes"><button data-act="dashPill" data-m=""' + (p.mes ? '' : ' class="ativo"') + '>ANO</button>' +
      FC.MESES_CURTO.map(function (n, i) { const k = FC.mesKey(+p.ano, i + 1); const cl = (String(i + 1) === String(p.mes) ? 'ativo' : '') + (S.meses[k] ? '' : ' sem'); return '<button data-act="dashPill" data-m="' + App.esc((i + 1)) + '" class="' + App.esc(cl) + '">' + n.toUpperCase() + '</button>'; }).join('') + '</span>' +
      '<span class="nota">' + App.esc(rotulo) + '</span></div></div>' +
      '<div class="secao-tit">Visão geral</div><div class="tiles">' + tiles.filter(function (t) { return t.grupo === 'geral'; }).map(tileHTML).join('') + '</div>' +
      '<div class="secao-tit">Cartões de crédito por tipo de gasto</div><div class="tiles">' + tiles.filter(function (t) { return t.grupo === 'cat'; }).map(tileHTML).join('') + '</div>';
  };

  App.chg.dashAno = function (el) { App.ui.dashAno = el.value; App.render(); };
  App.acts.dashPill = function (el) { App.ui.dashMes = el.dataset.m; App.render(); };

  // ---------- cartão gira e cresce até ocupar a tela (como o Amazon Quick) ----------
  let zoom = null;
  function pos(c, r) { c.style.top = r.top + 'px'; c.style.left = r.left + 'px'; c.style.width = r.width + 'px'; c.style.height = r.height + 'px'; }
  function alvo() { const m = window.innerWidth <= 720 ? 6 : 14; return { top: m, left: m, width: window.innerWidth - 2 * m, height: window.innerHeight - 2 * m }; }
  function tabelaDe(cfg) {
    const ds = cfg.data.datasets, lb = cfg.data.labels;
    if (cfg.type === 'doughnut' || cfg.options.indexAxis === 'y') {
      const vals = ds[0].data, tot = vals.reduce(function (a, b) { return a + (b || 0); }, 0);
      return '<table class="tab"><thead><tr><th>Item</th><th class="num">Valor</th><th class="num">%</th></tr></thead><tbody>' +
        lb.map(function (l, i) { return '<tr><td><i class="bola" style="background:' + (Array.isArray(ds[0].backgroundColor) ? ds[0].backgroundColor[i] : ds[0].backgroundColor) + '"></i>' + App.esc(l) + '</td><td class="num">' + App.fmt(vals[i]) + '</td><td class="num">' + pct(vals[i], tot) + '%</td></tr>'; }).join('') +
        '</tbody><tfoot><tr class="total"><td>Total</td><td class="num">' + App.fmt(tot) + '</td><td class="num">100%</td></tr></tfoot></table>';
    }
    const tot = ds.map(function (d) { return d.data.reduce(function (a, b) { return a + (b || 0); }, 0); });
    return '<table class="tab"><thead><tr><th>Mês</th>' + ds.map(function (d) { return '<th class="num">' + App.esc(d.label) + '</th>'; }).join('') + '</tr></thead><tbody>' +
      lb.map(function (l, i) {
        if (ds.every(function (d) { return d.data[i] == null; })) return '';
        return '<tr><td>' + App.esc(l) + '</td>' + ds.map(function (d) { const v = d.data[i]; return '<td class="num' + (v < 0 ? ' neg' : '') + '">' + (v == null ? '-' : App.fmt(v)) + '</td>'; }).join('') + '</tr>';
      }).join('') + '</tbody><tfoot><tr class="total"><td>' + (ds.some(function (d) { return d.type === 'line'; }) ? 'Soma' : 'Total') + '</td>' +
      ds.map(function (d, j) { return '<td class="num">' + (d.type === 'line' ? '-' : App.fmt(tot[j])) + '</td>'; }).join('') + '</tr></tfoot></table>';
  }
  App.acts.zoom = function (el, ev) {
    if (zoom) return;
    const t = tiles.find(function (x) { return x.id === el.dataset.id; });
    if (!t) return;
    const r = el.getBoundingClientRect();
    const ov = document.createElement('div');
    ov.className = 'zoom-fundo';
    // AIS-FC-11: o cartão aberto é um diálogo (nome, foco dentro e volta ao cartão ao fechar)
    ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-modal', 'true'); ov.setAttribute('aria-label', t.tit);
    const versoHTML = '<div class="t-tit">' + App.esc(t.tit) + '<span class="nota zoom-per">' + App.esc(rotuloPeriodo) + '</span><button type="button" class="btn peq zoom-x">✕ Fechar</button></div>' +
      '<div class="zoom-corpo' + (t.tabela ? ' so-tabela' : '') + '">' + (t.tabela ? t.tabela : '<div class="zoom-graf"><canvas id="gz"></canvas></div><div class="zoom-lado tabela-wrap" id="zoomLado"></div>') + '</div>';
    ov.innerHTML = '<div class="zoom-card" style="--ac:' + t.cor + '"><div class="flip-in"><div class="face frente">' + frenteHTML(t) + '</div></div></div>';
    document.body.appendChild(ov);
    document.body.classList.add('com-zoom');
    const card = ov.querySelector('.zoom-card');
    pos(card, r);
    el.style.visibility = 'hidden';
    void card.offsetWidth; // aplica a posição inicial antes de animar
    requestAnimationFrame(function () { ov.classList.add('aberto'); pos(card, alvo()); });
    zoom = { ov: ov, card: card, el: el, t: t, chart: null };
    // giro: vira até ficar de lado, troca o conteúdo e termina de virar (o texto nunca fica espelhado)
    girar(card, function () {
      card.querySelector('.face').className = 'face verso'; card.querySelector('.face').innerHTML = versoHTML;
      const x = card.querySelector('.zoom-x'); if (x) x.focus({ preventScroll: true });
    });
    ov.addEventListener('click', function (e) { if (e.target === ov || e.target.closest('.zoom-x')) fecharZoom(); });
    setTimeout(function () {
      if (!zoom || zoom.t !== t || t.tabela) return;
      const cv = document.getElementById('gz');
      if (!window.Chart) { cv.parentNode.innerHTML = '<div class="vazio">Gráficos indisponíveis sem internet</div>'; return; }
      const cfg = configGrafico(t);
      if (!cfg) { cv.parentNode.innerHTML = '<div class="vazio">Sem dados neste período</div>'; return; }
      if (cfg.options.plugins && cfg.options.plugins.legend && cfg.type === 'doughnut') cfg.options.plugins.legend.position = window.innerWidth > 720 ? 'right' : 'bottom';
      // cartões por categoria: tocar na fatia ou na linha mostra cada compra daquela categoria
      if (t.grupo === 'cat') cfg.options.onClick = function (e, els) { if (els && els.length) abrirCategoria(t, cfg.data.labels[els[0].index]); };
      zoom.chart = new window.Chart(cv, cfg);
      document.getElementById('zoomLado').innerHTML = tabelaDe(cfg);
      if (t.grupo === 'cat') document.querySelectorAll('#zoomLado tbody tr').forEach(function (tr, i) {
        tr.classList.add('clic');
        tr.onclick = function () { abrirCategoria(t, cfg.data.labels[i]); };
      });
    }, 560);
  };
  const MEIO_GIRO = 330;
  function girar(card, trocar) {
    const fi = card.querySelector('.flip-in');
    fi.style.transition = 'transform ' + MEIO_GIRO + 'ms ease-in';
    fi.style.transform = 'rotateY(90deg)';
    setTimeout(function () {
      trocar();
      fi.style.transition = 'none';
      fi.style.transform = 'rotateY(-90deg)';
      void fi.offsetWidth;
      fi.style.transition = 'transform ' + (MEIO_GIRO + 80) + 'ms cubic-bezier(.2,1.25,.45,1)';
      fi.style.transform = 'rotateY(0deg)';
    }, MEIO_GIRO);
  }
  function fecharZoom() {
    if (!zoom) return;
    const z = zoom; zoom = null;
    girar(z.card, function () {
      if (z.chart) z.chart.destroy();
      const f = z.card.querySelector('.face'); f.className = 'face frente'; f.innerHTML = frenteHTML(z.t);
    });
    z.ov.classList.remove('aberto');
    pos(z.card, z.el.getBoundingClientRect());
    setTimeout(function () {
      z.ov.remove(); z.el.style.visibility = ''; document.body.classList.remove('com-zoom');
      if (z.el.isConnected) { try { z.el.focus({ preventScroll: true }); } catch (e) { /* sem foco */ } }
    }, 800);
  }
  // Tab não sai do cartão aberto
  document.addEventListener('keydown', function (ev) {
    if (ev.key !== 'Tab' || !zoom || !App.$('#modalFundo').hidden) return;
    const fs = Array.prototype.filter.call(zoom.ov.querySelectorAll('button, [href], [tabindex]:not([tabindex="-1"])'), function (x) { return x.offsetParent !== null; });
    if (!fs.length) return;
    const pri = fs[0], ult = fs[fs.length - 1];
    if (!zoom.ov.contains(document.activeElement)) { ev.preventDefault(); pri.focus(); }
    else if (ev.shiftKey && document.activeElement === pri) { ev.preventDefault(); ult.focus(); }
    else if (!ev.shiftKey && document.activeElement === ult) { ev.preventDefault(); pri.focus(); }
  });
  function fecharZoomJa() {
    if (!zoom) return;
    const z = zoom; zoom = null;
    if (z.chart) z.chart.destroy();
    z.ov.remove(); z.el.style.visibility = ''; document.body.classList.remove('com-zoom');
  }
  App.fecharZoom = fecharZoom;
  document.addEventListener('keydown', function (ev) { if (ev.key === 'Escape' && zoom) fecharZoom(); });
  window.addEventListener('resize', function () { if (zoom) pos(zoom.card, alvo()); });
  App.desenharDash = function () { if (zoom) fecharZoom(); };

  // Escreve os valores no gráfico (barras, pontos e fatias), sem precisar passar o mouse
  function rotulos(fmtK) {
    return {
      id: 'rotulosFC',
      afterDatasetsDraw: function (chart) {
        const ctx = chart.ctx, tipo = chart.config.type, horiz = chart.options.indexAxis === 'y';
        const empilhado = !!(chart.options.scales && chart.options.scales.x && chart.options.scales.x.stacked);
        const cel = window.innerWidth <= 720;
        const fonte = cel ? 11 : 12;
        ctx.save();
        ctx.font = '800 ' + fonte + 'px ui-monospace, Consolas, monospace';
        chart.data.datasets.forEach(function (ds, di) {
          const meta = chart.getDatasetMeta(di);
          if (meta.hidden) return;
          const tot = ds.data.reduce(function (a, b) { return a + (Math.abs(b) || 0); }, 0);
          meta.data.forEach(function (el, i) {
            const v = ds.data[i];
            if (v == null || !v) return;
            if (tipo === 'doughnut') {
              const pct = Math.round(v / tot * 100);
              if (pct < 4) return;
              const p = el.tooltipPosition();
              ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
              ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,.35)'; ctx.strokeText(pct + '%', p.x, p.y); ctx.fillText(pct + '%', p.x, p.y);
              return;
            }
            if (horiz) {
              ctx.fillStyle = '#1d2533'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
              ctx.fillText(App.fmt(v), el.x + 6, el.y);
              return;
            }
            const txt = fmtK(v);
            if (ds.type === 'line' && (cel || chart.data.datasets.length > 1)) return; // linha junto com barras: os números ficam na tabela
            if (empilhado && ds.type !== 'line') { // dentro do pedaço, se couber
              const h = Math.abs(el.base - el.y);
              if (h < fonte + 4 || el.width < ctx.measureText(txt).width + 4) return;
              ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
              ctx.fillText(txt, el.x, (el.y + el.base) / 2);
              return;
            }
            ctx.fillStyle = ds.type === 'line' ? '#232F3E' : '#1d2533';
            const w = ctx.measureText(txt).width;
            const acima = v >= 0 || ds.type === 'line';
            if (ds.type !== 'line' && el.width && el.width < w + 2) { // barra estreita: texto em pé
              if (cel) return; // no celular não cabe: o valor fica na tabela
              ctx.save(); ctx.translate(el.x, acima ? el.y - 4 : el.y + 4); ctx.rotate(-Math.PI / 2);
              ctx.textAlign = acima ? 'left' : 'right'; ctx.textBaseline = 'middle'; ctx.fillText(txt, 0, 0); ctx.restore();
            } else {
              ctx.textAlign = 'center'; ctx.textBaseline = acima ? 'bottom' : 'top';
              ctx.fillText(txt, el.x, acima ? el.y - 4 : el.y + 4);
            }
          });
        });
        ctx.restore();
      }
    };
  }
  function configGrafico(t) {
    const S = App.S, p = periodo(), r = agregar(S, p.ks), Chart = window.Chart;
    Chart.defaults.font.family = getComputedStyle(document.body).fontFamily;
    Chart.defaults.color = '#2b3a50';
    Chart.defaults.font.size = window.innerWidth <= 720 ? 12 : 13;
    Chart.defaults.maintainAspectRatio = false;
    const fmtK = function (v) { return Math.abs(v) >= 1000 ? (v / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + ' mil' : String(Math.round(v)); };
    const tip = { callbacks: { label: function (c) { return ' ' + (c.dataset.label || c.label) + ': ' + App.fmt(c.chart.options.indexAxis === 'y' ? c.parsed.x : c.parsed.y); } } };
    const tipPizza = { callbacks: { label: function (c) { const s = c.dataset.data.reduce(function (a, b) { return a + b; }, 0); return ' ' + c.label + ': ' + App.fmt(c.parsed) + ' (' + pct(c.parsed, s) + '%)'; } } };
    const labels = p.doAno.map(function (k) { return FC.MESES_CURTO[FC.parseMes(k).m - 1]; });
    const tot = p.doAno.map(function (k) { return S.meses[k] && !S.meses[k].parcial ? FC.totaisMes(S, k) : null; });
    const real = function (cor) { return p.doAno.map(function (k, i) { return !p.mes || +p.mes === i + 1 ? cor : cor + '44'; }); };
    const eixo = { ticks: { callback: function (v) { return fmtK(v); } }, grid: { color: '#eef1f5' } };
    const semGrade = { grid: { display: false } };
    const legenda = { position: 'bottom', labels: { boxWidth: 12, font: { size: 13, weight: '600' } } };
    const anim = { duration: 900, easing: 'easeOutQuart' };
    let cfg = null;
    if (t.graf === 'es') cfg = { type: 'bar', data: { labels: labels, datasets: [
      { label: 'Entradas', data: tot.map(function (x) { return x ? x.entradas : null; }), backgroundColor: real('#0f9d58'), borderRadius: 4 },
      { label: 'Saídas', data: tot.map(function (x) { return x ? x.saidas : null; }), backgroundColor: real('#e0393e'), borderRadius: 4 }] },
      options: { animation: anim, plugins: { tooltip: tip, legend: legenda }, scales: { y: eixo, x: semGrade } } };
    if (t.graf === 'sobra') {
      let ac = 0;
      cfg = { type: 'bar', data: { labels: labels, datasets: [
        { type: 'line', label: 'Acumulada', data: tot.map(function (x) { if (!x) return null; ac += x.sobra; return FC.r2(ac); }), borderColor: '#232F3E', backgroundColor: '#232F3E', tension: .3, spanGaps: true, pointRadius: 2 },
        { label: 'Sobra do mês', data: tot.map(function (x) { return x ? x.sobra : null; }), backgroundColor: tot.map(function (x, i) { const c = x && x.sobra < 0 ? '#e0393e' : '#FF9900'; return !p.mes || +p.mes === i + 1 ? c : c + '44'; }), borderRadius: 4 }] },
        options: { animation: anim, plugins: { tooltip: tip, legend: legenda }, scales: { y: eixo, x: semGrade } } };
    }
    if (t.graf === 'pago') cfg = { type: 'bar', data: { labels: labels, datasets: [
      { label: 'Pago', data: tot.map(function (x) { return x ? x.pago : null; }), backgroundColor: real('#0f9d58'), borderRadius: 2 },
      { label: 'A pagar', data: tot.map(function (x) { return x ? x.aPagar : null; }), backgroundColor: real('#e0393e'), borderRadius: 2 }] },
      options: { animation: anim, plugins: { tooltip: tip, legend: legenda }, scales: { x: Object.assign({ stacked: true }, semGrade), y: Object.assign({ stacked: true }, eixo) } } };
    if (t.graf === 'contas' || t.graf === 'entr') {
      const lst = ordenar(t.graf === 'contas' ? r.porConta : r.porEntrada).slice(0, 12);
      cfg = { type: 'bar', data: { labels: lst.map(function (x) { return x[0]; }), datasets: [{ data: lst.map(function (x) { return x[1]; }), backgroundColor: lst.map(function (x, i) { return COR[i % COR.length]; }), borderRadius: 4 }] },
        options: { animation: anim, indexAxis: 'y', plugins: { legend: { display: false }, tooltip: tip }, scales: { x: eixo, y: Object.assign({ ticks: { font: { size: 13, weight: '600' } } }, semGrade) } } };
    }
    if (t.graf === 'faturas') cfg = { type: 'bar', data: { labels: labels, datasets: S.cartoes.map(function (c, i) {
      return { label: c.nome, backgroundColor: COR[i % COR.length], borderRadius: 2, data: p.doAno.map(function (k) {
        const m = S.meses[k]; if (!m) return null;
        const ct = m.contas.find(function (x) { return x.tipo === 'cartao' && x.refId === c.id; });
        return ct ? FC.valorConta(S, k, ct) : 0;
      }) };
    }) }, options: { animation: anim, plugins: { tooltip: tip, legend: legenda }, scales: { x: Object.assign({ stacked: true }, semGrade), y: Object.assign({ stacked: true }, eixo) } } };
    if (t.graf === 'fin') cfg = { type: 'bar', data: { labels: labels, datasets: S.financiamentos.map(function (f, i) {
      return { label: f.nome, backgroundColor: ['#ea580c', '#232F3E', '#2f6fec'][i % 3], borderRadius: 2, data: p.doAno.map(function (k) {
        const m = S.meses[k]; if (!m) return null;
        const ct = m.contas.find(function (x) { return x.tipo === 'fin' && x.refId === f.id; });
        return ct ? ct.valor : 0;
      }) };
    }) }, options: { animation: anim, plugins: { tooltip: tip, legend: legenda }, scales: { x: Object.assign({ stacked: true }, semGrade), y: Object.assign({ stacked: true }, eixo) } } };
    if (t.graf === 'cat') {
      const lst = t.dados || [];
      if (!lst.length) return null;
      cfg = { type: 'doughnut', data: { labels: lst.map(function (x) { return x[0]; }), datasets: [{ data: lst.map(function (x) { return x[1]; }), backgroundColor: lst.map(function (x, i) { return x[0] === 'SEM DETALHE' ? '#cbd2dc' : COR[i % COR.length]; }), borderWidth: 2, hoverOffset: 8 }] },
        options: { animation: { animateRotate: true, duration: 1000 }, cutout: '60%', plugins: { legend: { position: 'right', labels: { boxWidth: 12, font: { size: 13, weight: '600' } } }, tooltip: tipPizza } } };
    }
    if (cfg) {
      cfg.plugins = [rotulos(fmtK)];
      cfg.options.layout = { padding: cfg.type === 'doughnut' ? 8 : (cfg.options.indexAxis === 'y' ? { right: 96, top: 6 } : { top: 26 }) };
    }
    return cfg;
  }
})();
