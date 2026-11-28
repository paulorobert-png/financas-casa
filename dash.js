/* Finanças Casa — aba Dash (filtro por ano e mês) */
(function () {
  'use strict';
  const FC = window.FC, App = window.App;
  const COR = ['#FF9900', '#232F3E', '#2f6fec', '#0f9d58', '#e0393e', '#7c3aed', '#0891b2', '#d97706', '#db2777', '#65a30d', '#475569', '#ea580c', '#0d9488', '#9333ea', '#be123c'];
  let graficos = [];

  function anos(S) {
    const s = {};
    FC.chavesMeses(S).forEach(function (k) { s[k.slice(0, 4)] = 1; });
    s[String(new Date().getFullYear())] = 1;
    return Object.keys(s).sort();
  }
  function periodo() {
    const S = App.S;
    const lst = anos(S);
    if (!App.ui.dashAno || lst.indexOf(App.ui.dashAno) < 0) App.ui.dashAno = App.cur.slice(0, 4);
    if (lst.indexOf(App.ui.dashAno) < 0) App.ui.dashAno = lst[lst.length - 1];
    const ano = App.ui.dashAno, mes = App.ui.dashMes || '';
    const doAno = [];
    for (let m = 1; m <= 12; m++) doAno.push(FC.mesKey(+ano, m));
    const ks = (mes ? [FC.mesKey(+ano, +mes)] : doAno).filter(function (k) { return S.meses[k]; });
    return { ano: ano, mes: mes, doAno: doAno, ks: ks, anos: lst };
  }

  function agregar(S, ks) {
    const r = { entradas: 0, saidas: 0, pago: 0, cartoes: 0, fin: 0, qtd: 0, qtdPagas: 0, porConta: {}, porCat: {}, porEntrada: {} };
    ks.forEach(function (k) {
      const m = S.meses[k], t = FC.totaisMes(S, k);
      r.entradas += t.entradas; r.saidas += t.saidas; r.pago += t.pago; r.cartoes += t.cartoes; r.qtd += t.qtd; r.qtdPagas += t.qtdPagas;
      m.entradas.forEach(function (e) { const n = FC.nomeEntrada(S, e); r.porEntrada[n] = (r.porEntrada[n] || 0) + (Number(e.valor) || 0); });
      m.contas.forEach(function (ct) {
        const v = FC.valorConta(S, k, ct), g = FC.grupoConta(S, ct);
        r.porConta[g] = (r.porConta[g] || 0) + v;
        if (ct.tipo === 'fin') r.fin += v;
        if (ct.tipo === 'cartao') {
          FC.lancamentos(S, ct.refId, k).forEach(function (l) { const c = l.c.cat || 'OUTROS'; r.porCat[c] = (r.porCat[c] || 0) + (Number(l.c.valor) || 0); });
          if (ct.ajuste) r.porCat['SEM DETALHE'] = (r.porCat['SEM DETALHE'] || 0) + Number(ct.ajuste);
        }
      });
    });
    ['entradas', 'saidas', 'pago', 'cartoes', 'fin'].forEach(function (x) { r[x] = FC.r2(r[x]); });
    r.sobra = FC.r2(r.entradas - r.saidas);
    return r;
  }
  function ordenar(obj) { return Object.keys(obj).map(function (k) { return [k, FC.r2(obj[k])]; }).filter(function (x) { return x[1]; }).sort(function (a, b) { return b[1] - a[1]; }); }

  App.views.dash = function () {
    const S = App.S, p = periodo();
    const r = agregar(S, p.ks);
    const nM = p.ks.length || 1;
    const optAnos = p.anos.map(function (a) { return '<option' + (a === p.ano ? ' selected' : '') + '>' + a + '</option>'; }).join('');
    const optMes = '<option value="">Ano todo</option>' + FC.MESES.map(function (n, i) { return '<option value="' + (i + 1) + '"' + (String(i + 1) === String(p.mes) ? ' selected' : '') + '>' + n + '</option>'; }).join('');
    const rotulo = p.mes ? FC.nomeMes(FC.mesKey(+p.ano, +p.mes)) : 'Ano ' + p.ano + ' (' + p.ks.length + ' meses com dados)';
    const pct = r.saidas ? Math.round(r.pago / r.saidas * 100) : 0;

    const contas = ordenar(r.porConta);
    const tabela = contas.map(function (x) {
      return '<tr><td>' + App.esc(x[0]) + '</td><td class="num">' + App.fmt(x[1]) + '</td><td class="num">' + (r.saidas ? (x[1] / r.saidas * 100).toFixed(1) : '0') + '%</td>' +
        (p.mes ? '' : '<td class="num">' + App.fmt(x[1] / nM) + '</td>') + '</tr>';
    }).join('');
    const fins = S.financiamentos.map(function (f) {
      const fr = FC.finResumo(S, f);
      return '<div style="margin-bottom:10px"><div style="display:flex;justify-content:space-between;gap:8px"><b>' + App.esc(f.nome) + '</b><span class="nota">' + fr.pagas + (fr.total ? '/' + fr.total : '') + ' · falta ' + (fr.valorRestante != null ? App.fmt(fr.valorRestante) : '?') + '</span></div>' +
        '<div class="barra verde" style="height:10px"><span style="width:' + (fr.pct || 0) + '%"></span></div></div>';
    }).join('') || '<div class="nota">Nenhum</div>';
    const ents = ordenar(r.porEntrada).map(function (x) { return '<tr><td>' + App.esc(x[0]) + '</td><td class="num pos">' + App.fmt(x[1]) + '</td></tr>'; }).join('');

    return '<div class="card" style="margin-bottom:12px"><div class="filtros"><b class="mono" style="letter-spacing:.12em">DASH</b>' +
      '<select data-chg="dashAno" aria-label="Ano">' + optAnos + '</select><select data-chg="dashMes" aria-label="Mês">' + optMes + '</select>' +
      '<span class="pill-mes"><button data-act="dashPill" data-m=""' + (p.mes ? '' : ' class="ativo"') + '>ANO</button>' +
      FC.MESES_CURTO.map(function (n, i) { const k = FC.mesKey(+p.ano, i + 1); const cl = (String(i + 1) === String(p.mes) ? 'ativo' : '') + (S.meses[k] ? '' : ' sem'); return '<button data-act="dashPill" data-m="' + (i + 1) + '" class="' + cl + '">' + n.toUpperCase() + '</button>'; }).join('') + '</span>' +
      '<span class="nota">' + App.esc(rotulo) + '</span></div></div>' +
      '<div class="kpis k8">' +
      '<div class="kpi ent"><small>Entradas</small><b class="pos">' + App.fmt(r.entradas) + '</b>' + (p.mes ? '' : '<span class="det">média ' + App.fmt(r.entradas / nM) + '/mês</span>') + '</div>' +
      '<div class="kpi sai"><small>Saídas</small><b class="neg">' + App.fmt(r.saidas) + '</b>' + (p.mes ? '' : '<span class="det">média ' + App.fmt(r.saidas / nM) + '/mês</span>') + '</div>' +
      '<div class="kpi sob"><small>Sobra</small><b class="' + App.classeSinal(r.sobra) + '">' + App.fmt(r.sobra) + '</b></div>' +
      '<div class="kpi pag"><small>Pago ' + r.qtdPagas + '/' + r.qtd + ' contas</small><b>' + pct + '%</b><div class="barra verde"><span style="width:' + pct + '%"></span></div></div>' +
      '<div class="kpi"><small>Cartões de crédito</small><b>' + App.fmt(r.cartoes) + '</b><span class="det">' + (r.saidas ? Math.round(r.cartoes / r.saidas * 100) : 0) + '% das saídas</span></div>' +
      '<div class="kpi"><small>Carro + empréstimo</small><b>' + App.fmt(r.fin) + '</b><span class="det">' + (r.saidas ? Math.round(r.fin / r.saidas * 100) : 0) + '% das saídas</span></div>' +
      '<div class="kpi"><small>Falta pagar</small><b class="neg">' + App.fmt(r.saidas - r.pago) + '</b></div>' +
      '<div class="kpi"><small>Comprometido da renda</small><b>' + (r.entradas ? Math.round(r.saidas / r.entradas * 100) : 0) + '%</b></div></div>' +
      '<div class="grade g2" style="margin-top:12px">' +
      '<div class="card"><h3>Entradas × Saídas · ' + p.ano + '</h3><div class="graf"><canvas id="gMes"></canvas></div></div>' +
      '<div class="card"><h3>Sobra do mês e acumulada · ' + p.ano + '</h3><div class="graf"><canvas id="gSobra"></canvas></div></div>' +
      '<div class="card"><h3>Saídas por conta · ' + App.esc(p.mes ? FC.MESES[p.mes - 1] : p.ano) + '</h3><div class="graf alto"><canvas id="gContas"></canvas></div></div>' +
      '<div class="card"><h3>Cartão por categoria · ' + App.esc(p.mes ? FC.MESES[p.mes - 1] : p.ano) + '</h3><div class="graf alto"><canvas id="gCat"></canvas></div></div>' +
      '<div class="card"><h3>Faturas por cartão · ' + p.ano + '</h3><div class="graf"><canvas id="gCart"></canvas></div></div>' +
      '<div class="card"><h3>Financiamentos</h3>' + fins + '<div class="secao-tit">Entradas do período</div><table class="tab"><tbody>' + (ents || '<tr><td class="mut">Sem entradas</td></tr>') + '</tbody></table></div>' +
      '</div>' +
      '<div class="card" style="margin-top:12px"><h3>Contas do período</h3><div class="tabela-wrap"><table class="tab"><thead><tr><th>Conta</th><th class="num">Total</th><th class="num">% saídas</th>' + (p.mes ? '' : '<th class="num">Média/mês</th>') + '</tr></thead><tbody>' +
      (tabela || '<tr><td colspan="4" class="mut">Sem dados no período</td></tr>') + '</tbody></table></div></div>';
  };

  App.chg.dashAno = function (el) { App.ui.dashAno = el.value; App.render(); };
  App.chg.dashMes = function (el) { App.ui.dashMes = el.value; App.render(); };
  App.acts.dashPill = function (el) { App.ui.dashMes = el.dataset.m; App.render(); };

  App.desenharDash = function () {
    graficos.forEach(function (g) { g.destroy(); }); graficos = [];
    if (!window.Chart) {
      document.querySelectorAll('.graf').forEach(function (g) { g.innerHTML = '<div class="vazio">Gráficos indisponíveis sem internet</div>'; });
      return;
    }
    const S = App.S, p = periodo(), Chart = window.Chart;
    const r = agregar(S, p.ks);
    const fmtK = function (v) { return Math.abs(v) >= 1000 ? (v / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + ' mil' : String(Math.round(v)); };
    const tip = { callbacks: { label: function (c) { return ' ' + (c.dataset.label || c.label) + ': ' + App.fmt(c.chart.options.indexAxis === 'y' ? c.parsed.x : c.parsed.y); } } };
    Chart.defaults.font.family = getComputedStyle(document.body).fontFamily;
    Chart.defaults.color = '#5b6474';
    Chart.defaults.maintainAspectRatio = false;
    const labels = p.doAno.map(function (k) { return FC.MESES_CURTO[FC.parseMes(k).m - 1]; });
    const tot = p.doAno.map(function (k) { return S.meses[k] ? FC.totaisMes(S, k) : null; });
    const destaque = function (cor) { return p.doAno.map(function (k, i) { return !p.mes || +p.mes === i + 1 ? cor : cor + '44'; }); };
    const eixo = { ticks: { callback: function (v) { return fmtK(v); } }, grid: { color: '#eef1f5' } };
    function novo(id, cfg) { const el = document.getElementById(id); if (el) graficos.push(new Chart(el, cfg)); }

    novo('gMes', {
      type: 'bar',
      data: { labels: labels, datasets: [
        { label: 'Entradas', data: tot.map(function (t) { return t ? t.entradas : null; }), backgroundColor: destaque('#15803d'), borderRadius: 4 },
        { label: 'Saídas', data: tot.map(function (t) { return t ? t.saidas : null; }), backgroundColor: destaque('#c62828'), borderRadius: 4 }
      ] },
      options: { plugins: { tooltip: tip, legend: { position: 'bottom' } }, scales: { y: eixo, x: { grid: { display: false } } } }
    });
    let ac = 0;
    novo('gSobra', {
      type: 'bar',
      data: { labels: labels, datasets: [
        { type: 'line', label: 'Acumulada', data: tot.map(function (t) { if (!t) return null; ac += t.sobra; return FC.r2(ac); }), borderColor: '#232F3E', backgroundColor: '#232F3E', tension: .3, spanGaps: true, pointRadius: 3 },
        { label: 'Sobra do mês', data: tot.map(function (t) { return t ? t.sobra : null; }), backgroundColor: tot.map(function (t, i) { const c = t && t.sobra < 0 ? '#c62828' : '#FF9900'; return !p.mes || +p.mes === i + 1 ? c : c + '44'; }), borderRadius: 4 }
      ] },
      options: { plugins: { tooltip: tip, legend: { position: 'bottom' } }, scales: { y: eixo, x: { grid: { display: false } } } }
    });
    const contas = ordenar(r.porConta).slice(0, 14);
    novo('gContas', {
      type: 'bar',
      data: { labels: contas.map(function (x) { return x[0]; }), datasets: [{ data: contas.map(function (x) { return x[1]; }), backgroundColor: contas.map(function (x, i) { return COR[i % COR.length]; }), borderRadius: 4 }] },
      options: { indexAxis: 'y', plugins: { legend: { display: false }, tooltip: tip }, scales: { x: eixo, y: { grid: { display: false } } } }
    });
    const cats = ordenar(r.porCat);
    if (cats.length) novo('gCat', {
      type: 'doughnut',
      data: { labels: cats.map(function (x) { return x[0]; }), datasets: [{ data: cats.map(function (x) { return x[1]; }), backgroundColor: cats.map(function (x, i) { return x[0] === 'SEM DETALHE' ? '#cbd2dc' : COR[i % COR.length]; }), borderWidth: 2 }] },
      options: { cutout: '58%', plugins: { legend: { position: 'right', labels: { boxWidth: 12 } }, tooltip: { callbacks: { label: function (c) { const s = c.dataset.data.reduce(function (a, b) { return a + b; }, 0); return ' ' + c.label + ': ' + App.fmt(c.parsed) + ' (' + Math.round(c.parsed / s * 100) + '%)'; } } } } }
    });
    else { const g = document.getElementById('gCat'); if (g) g.parentNode.innerHTML = '<div class="vazio">Sem lançamentos de cartão no período</div>'; }
    novo('gCart', {
      type: 'bar',
      data: { labels: labels, datasets: S.cartoes.map(function (c, i) {
        return { label: c.nome, backgroundColor: COR[i % COR.length], borderRadius: 2, data: p.doAno.map(function (k) {
          const m = S.meses[k]; if (!m) return null;
          const ct = m.contas.find(function (x) { return x.tipo === 'cartao' && x.refId === c.id; });
          return ct ? FC.valorConta(S, k, ct) : 0;
        }) };
      }) },
      options: { plugins: { tooltip: tip, legend: { position: 'bottom', labels: { boxWidth: 12 } } }, scales: { x: { stacked: true, grid: { display: false } }, y: Object.assign({ stacked: true }, eixo) } }
    });
  };
})();
