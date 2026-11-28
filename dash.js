/* Finanças Casa — aba Dash: cartões que giram e mostram o gráfico. Filtro por ano e mês. */
(function () {
  'use strict';
  const FC = window.FC, App = window.App;
  const COR = ['#FF9900', '#232F3E', '#2f6fec', '#0f9d58', '#e0393e', '#7c3aed', '#0891b2', '#d97706', '#db2777', '#65a30d', '#475569', '#ea580c', '#0d9488', '#9333ea', '#be123c'];
  const graficos = {};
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
  function catsCartao(S, k, ct, alvo) {
    FC.lancamentos(S, ct.refId, k).forEach(function (l) { soma(alvo, l.c.cat || 'OUTROS', l.c.valor); });
    if (ct.ajuste) soma(alvo, 'SEM DETALHE', ct.ajuste);
  }
  function agregar(S, ks) {
    const r = { entradas: 0, saidas: 0, pago: 0, cartoes: 0, fin: 0, qtd: 0, qtdPagas: 0, porConta: {}, porCat: {}, porEntrada: {}, porFin: {}, porCartao: {}, catPorCartao: {}, lancPorCartao: {} };
    ks.forEach(function (k) {
      const m = S.meses[k], t = FC.totaisMes(S, k);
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
    return '<svg class="spark" viewBox="0 0 100 32" preserveAspectRatio="none"><path d="' + d + ' L' + pts[pts.length - 1][0].toFixed(1) + ' 32 L' + pts[0][0].toFixed(1) + ' 32 Z" fill="' + cor + '" opacity=".12"/><path d="' + d + '" fill="none" stroke="' + cor + '" stroke-width="2" vector-effect="non-scaling-stroke"/></svg>';
  }
  function barrinhas(lista, total) {
    return '<div class="t-barras">' + lista.slice(0, 3).map(function (x, i) {
      return '<div><span>' + App.esc(x[0]) + '</span><i><b style="width:' + pct(x[1], total) + '%;background:' + (x[0] === 'SEM DETALHE' ? '#cbd2dc' : COR[i % COR.length]) + '"></b></i><em>' + pct(x[1], total) + '%</em></div>';
    }).join('') + '</div>';
  }

  function montarTiles(S, p, r) {
    const tot = p.doAno.map(function (k) { return S.meses[k] ? FC.totaisMes(S, k) : null; });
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

  function tileHTML(t) {
    const virado = App.ui.dashVirados && App.ui.dashVirados[t.id];
    return '<div class="flip' + (virado ? ' virado' : '') + '" data-act="virar" data-id="' + t.id + '" style="--ac:' + t.cor + '"><div class="flip-in">' +
      '<div class="face frente"><div class="t-tit">' + App.esc(t.tit) + '<span class="t-gira">⟳</span></div><div class="t-corpo">' + t.frente + '</div><div class="t-dica">toque para ver o ' + (t.tabela ? 'detalhe' : 'gráfico') + '</div></div>' +
      '<div class="face verso"><div class="t-tit">' + App.esc(t.tit) + '<span class="t-gira">⟲</span></div>' + (t.tabela || '<div class="graf"><canvas id="g-' + t.id + '"></canvas></div>') + '</div>' +
      '</div></div>';
  }

  App.views.dash = function () {
    const S = App.S, p = periodo(), r = agregar(S, p.ks);
    tiles = montarTiles(S, p, r);
    const rotulo = p.mes ? FC.nomeMes(FC.mesKey(+p.ano, +p.mes)) : 'Ano ' + p.ano + ' · ' + p.ks.length + ' meses com dados';
    return '<div class="card" style="margin-bottom:12px"><div class="filtros"><b class="mono" style="letter-spacing:.12em">DASH</b>' +
      '<select data-chg="dashAno" aria-label="Ano">' + p.anos.map(function (a) { return '<option' + (a === p.ano ? ' selected' : '') + '>' + a + '</option>'; }).join('') + '</select>' +
      '<span class="pill-mes"><button data-act="dashPill" data-m=""' + (p.mes ? '' : ' class="ativo"') + '>ANO</button>' +
      FC.MESES_CURTO.map(function (n, i) { const k = FC.mesKey(+p.ano, i + 1); const cl = (String(i + 1) === String(p.mes) ? 'ativo' : '') + (S.meses[k] ? '' : ' sem'); return '<button data-act="dashPill" data-m="' + (i + 1) + '" class="' + cl + '">' + n.toUpperCase() + '</button>'; }).join('') + '</span>' +
      '<span class="nota">' + App.esc(rotulo) + '</span>' +
      '<button class="btn peq" data-act="virarTodos" style="margin-left:auto">⟳ Virar todos</button></div></div>' +
      '<div class="secao-tit">Visão geral</div><div class="tiles">' + tiles.filter(function (t) { return t.grupo === 'geral'; }).map(tileHTML).join('') + '</div>' +
      '<div class="secao-tit">Cartões de crédito por tipo de gasto</div><div class="tiles">' + tiles.filter(function (t) { return t.grupo === 'cat'; }).map(tileHTML).join('') + '</div>';
  };

  App.chg.dashAno = function (el) { App.ui.dashAno = el.value; App.render(); };
  App.acts.dashPill = function (el) { App.ui.dashMes = el.dataset.m; App.render(); };
  App.acts.virar = function (el, ev) {
    if (ev && ev.target.closest('.t-tab')) return; // rolar a tabela não gira o cartão
    App.ui.dashVirados = App.ui.dashVirados || {};
    const id = el.dataset.id, vira = !el.classList.contains('virado');
    el.classList.toggle('virado', vira);
    if (vira) { App.ui.dashVirados[id] = 1; setTimeout(function () { desenhar(id); }, 120); }
    else delete App.ui.dashVirados[id];
    App.salvarUI();
  };
  App.acts.virarTodos = function () {
    const todos = tiles.every(function (t) { return App.ui.dashVirados && App.ui.dashVirados[t.id]; });
    App.ui.dashVirados = {};
    if (!todos) tiles.forEach(function (t) { App.ui.dashVirados[t.id] = 1; });
    App.render();
  };

  App.desenharDash = function () {
    Object.keys(graficos).forEach(function (id) { graficos[id].destroy(); delete graficos[id]; });
    tiles.forEach(function (t) { if (App.ui.dashVirados && App.ui.dashVirados[t.id]) desenhar(t.id); });
  };

  function desenhar(id) {
    const t = tiles.find(function (x) { return x.id === id; });
    const el = document.getElementById('g-' + id);
    if (!t || !el || graficos[id]) return;
    if (!window.Chart) { el.parentNode.innerHTML = '<div class="vazio">Gráficos indisponíveis sem internet</div>'; return; }
    const S = App.S, p = periodo(), r = agregar(S, p.ks), Chart = window.Chart;
    Chart.defaults.font.family = getComputedStyle(document.body).fontFamily;
    Chart.defaults.color = '#5b6474';
    Chart.defaults.maintainAspectRatio = false;
    const fmtK = function (v) { return Math.abs(v) >= 1000 ? (v / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + ' mil' : String(Math.round(v)); };
    const tip = { callbacks: { label: function (c) { return ' ' + (c.dataset.label || c.label) + ': ' + App.fmt(c.chart.options.indexAxis === 'y' ? c.parsed.x : c.parsed.y); } } };
    const tipPizza = { callbacks: { label: function (c) { const s = c.dataset.data.reduce(function (a, b) { return a + b; }, 0); return ' ' + c.label + ': ' + App.fmt(c.parsed) + ' (' + pct(c.parsed, s) + '%)'; } } };
    const labels = p.doAno.map(function (k) { return FC.MESES_CURTO[FC.parseMes(k).m - 1]; });
    const tot = p.doAno.map(function (k) { return S.meses[k] ? FC.totaisMes(S, k) : null; });
    const real = function (cor) { return p.doAno.map(function (k, i) { return !p.mes || +p.mes === i + 1 ? cor : cor + '44'; }); };
    const eixo = { ticks: { callback: function (v) { return fmtK(v); } }, grid: { color: '#eef1f5' } };
    const semGrade = { grid: { display: false } };
    const legenda = { position: 'bottom', labels: { boxWidth: 10, font: { size: 11 } } };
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
        options: { animation: anim, indexAxis: 'y', plugins: { legend: { display: false }, tooltip: tip }, scales: { x: eixo, y: Object.assign({ ticks: { font: { size: 11 } } }, semGrade) } } };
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
      if (!lst.length) { el.parentNode.innerHTML = '<div class="vazio">Sem gastos neste período</div>'; return; }
      cfg = { type: 'doughnut', data: { labels: lst.map(function (x) { return x[0]; }), datasets: [{ data: lst.map(function (x) { return x[1]; }), backgroundColor: lst.map(function (x, i) { return x[0] === 'SEM DETALHE' ? '#cbd2dc' : COR[i % COR.length]; }), borderWidth: 2, hoverOffset: 8 }] },
        options: { animation: { animateRotate: true, duration: 1000 }, cutout: '60%', plugins: { legend: { position: 'right', labels: { boxWidth: 10, font: { size: 11 } } }, tooltip: tipPizza } } };
    }
    if (cfg) graficos[id] = new Chart(el, cfg);
  }
})();
