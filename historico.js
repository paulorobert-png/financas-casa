/* Finanças Casa — aba Histórico: tudo que foi lançado, pago, alterado ou removido (nunca apaga) */
(function () {
  'use strict';
  const FC = window.FC, App = window.App;
  const TIPOS = [
    ['', 'Tudo'], ['pago', 'Pagamentos'], ['novo', 'Novos'], ['cartao', 'Cartão'], ['alterado', 'Alterações'], ['removido', 'Remoções'], ['sistema', 'Sistema']
  ];
  const ICO = { pago: '✓', novo: '+', cartao: '▤', alterado: '✎', removido: '−', sistema: '⚙' };
  const DIAS = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
  const pad = function (n) { return String(n).padStart(2, '0'); };

  function filtrar(log) {
    const ui = App.ui, ano = ui.hAno || String(new Date().getFullYear()), mes = ui.hMes || '', tipo = ui.hTipo || '', q = (ui.hBusca || '').toLowerCase();
    return log.filter(function (e) {
      const d = new Date(e.t);
      if (String(d.getFullYear()) !== ano) return false;
      if (mes && d.getMonth() + 1 !== +mes) return false;
      if (tipo && e.tipo !== tipo) return false;
      if (q && e.txt.toLowerCase().indexOf(q) < 0) return false;
      return true;
    });
  }

  App.views.historico = function () {
    const S = App.S, log = S.log || [];
    const anos = {}; log.forEach(function (e) { anos[new Date(e.t).getFullYear()] = 1; }); anos[new Date().getFullYear()] = 1;
    const lstAnos = Object.keys(anos).sort();
    if (!App.ui.hAno || lstAnos.indexOf(App.ui.hAno) < 0) App.ui.hAno = lstAnos[lstAnos.length - 1];
    const sel = filtrar(log).slice().reverse();
    const lim = App.ui.hLim || 300;
    const cont = {}; sel.forEach(function (e) { cont[e.tipo] = (cont[e.tipo] || 0) + 1; });
    const sync = window.Sync && window.Sync.configurado();

    let dia = '', html = '';
    sel.slice(0, lim).forEach(function (e) {
      const d = new Date(e.t), chave = d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
      if (chave !== dia) { dia = chave; html += '<div class="secao-tit">' + DIAS[d.getDay()] + ', ' + pad(d.getDate()) + '/' + pad(d.getMonth() + 1) + '/' + d.getFullYear() + '</div>'; }
      html += '<div class="log-item log-' + e.tipo + '"><span class="log-ico">' + (ICO[e.tipo] || '•') + '</span><span class="log-hora mono">' + pad(d.getHours()) + ':' + pad(d.getMinutes()) + '</span>' +
        '<span class="log-txt">' + App.esc(e.txt) + '</span>' + (e.k ? '<span class="tag">' + FC.nomeMesCurto(e.k) + '</span>' : '<span></span>') + '</div>';
    });

    return (sync ? '' : '<button class="faixa-alerta" data-act="tab" data-tab="ajustes"><span class="faixa-ico">!</span><span><b>Este histórico está só neste aparelho</b><small>Ligue a sincronização em Ajustes para ter uma cópia no GitHub, com todas as versões</small></span><span class="faixa-seta">›</span></button>') +
      '<div class="card" style="margin-bottom:12px"><div class="filtros"><b class="mono" style="letter-spacing:.12em">HISTÓRICO</b>' +
      '<select data-chg="hAno" aria-label="Ano">' + lstAnos.map(function (a) { return '<option' + (a === App.ui.hAno ? ' selected' : '') + '>' + a + '</option>'; }).join('') + '</select>' +
      '<span class="pill-mes"><button data-act="hMes" data-m=""' + (App.ui.hMes ? '' : ' class="ativo"') + '>ANO</button>' +
      FC.MESES_CURTO.map(function (n, i) { return '<button data-act="hMes" data-m="' + App.esc((i + 1)) + '"' + (String(i + 1) === String(App.ui.hMes || '') ? ' class="ativo"' : '') + '>' + n.toUpperCase() + '</button>'; }).join('') + '</span>' +
      '<input class="inp" data-chg="hBusca" placeholder="Buscar (ex.: Luz, Nubank)" value="' + App.esc(App.ui.hBusca || '') + '" style="max-width:240px;min-height:38px">' +
      '<button class="btn peq" data-act="hExportar" style="margin-left:auto">⬇ Exportar (Excel)</button></div>' +
      '<div class="chips" style="margin-top:10px">' + TIPOS.map(function (t) {
        const n = t[0] ? (cont[t[0]] || 0) : sel.length;
        return '<button class="chip' + ((App.ui.hTipo || '') === t[0] ? ' ativo' : '') + '" data-act="hTipo" data-t="' + App.esc(t[0]) + '">' + t[1] + ' <span class="mono">' + n + '</span></button>';
      }).join('') + '</div></div>' +
      '<div class="card"><h3>Registros <span class="cont">' + sel.length + '</span><span class="dir nota">' + log.length + ' no total, desde ' + (log.length ? new Date(log[0].t).toLocaleDateString('pt-BR') : '-') + '</span></h3>' +
      (html || '<div class="vazio">Nada registrado neste período</div>') +
      (sel.length > lim ? '<div style="text-align:center;margin-top:10px"><button class="btn" data-act="hMais">Mostrar mais (' + (sel.length - lim) + ')</button></div>' : '') + '</div>';
  };

  App.chg.hAno = function (el) { App.ui.hAno = el.value; App.ui.hLim = 0; App.render(); };
  App.chg.hBusca = function (el) { App.ui.hBusca = el.value; App.render(); };
  App.acts.hMes = function (el) { App.ui.hMes = el.dataset.m; App.ui.hLim = 0; App.render(); };
  App.acts.hTipo = function (el) { App.ui.hTipo = el.dataset.t; App.render(); };
  App.acts.hMais = function () { App.ui.hLim = (App.ui.hLim || 300) + 300; App.render(); };
  App.acts.hExportar = function () {
    const nomes = {}; TIPOS.forEach(function (t) { nomes[t[0]] = t[1]; });
    const linhas = ['Data;Hora;Tipo;Mês referente;Descrição'];
    filtrar(App.S.log).forEach(function (e) {
      const d = new Date(e.t);
      linhas.push([pad(d.getDate()) + '/' + pad(d.getMonth() + 1) + '/' + d.getFullYear(), pad(d.getHours()) + ':' + pad(d.getMinutes()), nomes[e.tipo] || e.tipo, e.k ? FC.nomeMes(e.k) : '', '"' + e.txt.replace(/"/g, '""') + '"'].join(';'));
    });
    const blob = new Blob(['\uFEFFsep=;\n' + linhas.join('\r\n')], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = 'financas-casa-historico-' + App.hojeISO() + '.csv';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 2000);
  };
})();
