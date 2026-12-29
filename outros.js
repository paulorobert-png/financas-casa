/* Finanças Casa — abas Carro/Empréstimo, Aluguel e Ajustes */
(function () {
  'use strict';
  const FC = window.FC, App = window.App;

  // ================= Carro / Empréstimo =================
  // Cronograma completo (todas as parcelas da planilha): pagas, antecipadas e as que faltam
  function blocoCronograma(S, f, r) {
    const hoje = App.hojeISO();
    const linhas = f.parcelas.map(function (p) {
      const st = p.pago ? (p.antecipada ? '<span class="tag blue">antecipada' + (p.pagoEm ? ' ' + App.dataBR(p.pagoEm) + '/' + p.pagoEm.slice(2, 4) : '') + '</span>' : '<span class="tag ok">paga</span>')
        : (p.venc && p.venc < hoje ? '<span class="tag bad">vencida</span>' : (r.proxima && r.proxima.n === p.n ? '<span class="tag or">próxima</span>' : '<span class="tag">a pagar</span>'));
      return '<tr class="' + (r.proxima && r.proxima.n === p.n ? 'atual' : '') + '"><td class="mono"><b>' + p.n + '</b>/' + f.parcelas.length + '</td><td>' + (p.venc ? App.dataBR(p.venc) + '/' + p.venc.slice(0, 4) : '-') + '</td>' +
        '<td class="num">' + App.fmt(p.valor) + '</td><td>' + st + '</td>' +
        '<td><button class="btn-pagar' + (p.pago ? ' feito' : '') + '" style="width:30px;height:30px;font-size:13px" data-act="pagarParc" data-fid="' + App.esc(f.id) + '" data-n="' + App.esc(p.n) + '" title="' + (p.pago ? 'Desmarcar' : 'Marcar como paga') + '">✓</button></td></tr>';
    }).join('');
    const ant = r.antecipadas.length ? '<div class="lembrete" style="background:var(--blue2);border-color:#c9d8ff;color:#1e4fc2">⏩ ' + r.antecipadas.length + ' parcelas antecipadas (' + r.antecipadas.map(function (p) { return p.n + 'ª'; }).join(', ') + ') · ' + App.fmt(r.antecipadas.reduce(function (s, p) { return s + p.valor; }, 0)) + (r.antecipadas[0].pagoEm ? ' em ' + App.dataBR(r.antecipadas[0].pagoEm) + '/' + r.antecipadas[0].pagoEm.slice(0, 4) : '') + '</div>' : '';
    const ent = f.entrada ? '<div class="nota">Entrada: ' + App.fmt(f.entrada.valor) + (f.entrada.pago ? ' (paga)' : ' (a pagar)') + '</div>' : '';
    return '<div class="card"><h3>' + App.esc(f.nome) + '<span class="cont">' + r.pagas + '/' + r.total + '</span>' + (r.restantes === 0 ? ' <span class="tag ok">QUITADO</span>' : '') + '</h3>' +
      '<div class="kpis" style="grid-template-columns:repeat(3,1fr)">' +
      '<div class="kpi ent"><small>Parcelas pagas</small><b>' + r.pagas + ' / ' + r.total + '</b></div>' +
      '<div class="kpi sob"><small>Faltam</small><b>' + r.restantes + '</b></div>' +
      '<div class="kpi pag"><small>Quitação</small><b>' + (r.quitacao ? FC.nomeMesCurto(r.quitacao) : '-') + '</b></div>' +
      '<div class="kpi ent"><small>Valor já pago</small><b class="pos">' + App.fmt(r.valorPago) + '</b></div>' +
      '<div class="kpi sai"><small>Valor que falta</small><b class="neg">' + App.fmt(r.valorRestante) + '</b></div>' +
      '<div class="kpi"><small>Próxima</small><b>' + (r.proxima ? r.proxima.n + 'ª · ' + App.dataBR(r.proxima.venc) : '-') + '</b></div></div>' +
      '<div class="segmentos" style="grid-template-columns:repeat(' + r.total + ',1fr);height:12px;margin:12px 0 4px">' + f.parcelas.map(function (p) { return '<i class="' + (p.pago ? 'on' : (r.proxima && r.proxima.n === p.n ? 'atual' : '')) + '" title="' + p.n + 'ª"></i>'; }).join('') + '</div>' +
      '<div class="nota">' + r.pct + '% quitado · total ' + App.fmt(r.valorTotal) + '</div>' + ent + ant +
      '<div class="secao-tit">Todas as parcelas</div><div class="tabela-wrap" style="max-height:440px;overflow:auto"><table class="tab"><thead><tr><th>Parcela</th><th>Vencimento</th><th class="num">Valor</th><th>Status</th><th></th></tr></thead><tbody>' + linhas + '</tbody></table></div></div>';
  }
  App.acts.pagarParc = function (el) {
    const S = App.S, f = FC.acharFin(S, el.dataset.fid), n = +el.dataset.n;
    const p = f && f.parcelas.find(function (x) { return x.n === n; });
    if (!p) return;
    const pagar = !p.pago, hoje = App.hojeISO();
    // a conta do mês M vence em M+1: só é antecipação se vencer depois disso
    const antecipa = !!(pagar && p.venc && p.venc.slice(0, 7) > FC.addMes(hoje.slice(0, 7), 2));
    App.modal({
      titulo: f.nome + ' · ' + n + 'ª parcela', folha: true,
      corpo: '<div class="conf-conta">' + App.dataBadge(p.venc) + '<div><div class="conf-valor">' + App.fmt(p.valor) + '</div><div class="sub">' +
        (p.pago ? '<span class="tag ok">paga' + (p.pagoEm ? ' em ' + App.dataBR(p.pagoEm) : '') + '</span>' : '<span class="tag">vence ' + App.dataBR(p.venc) + '/' + p.venc.slice(0, 4) + '</span>') + '</div></div></div>' +
        '<p class="conf-pergunta">' + (pagar ? (antecipa ? 'Confirmar que você ANTECIPOU esta parcela?' : 'Você já pagou esta parcela?') : 'Desfazer o pagamento desta parcela?') + '</p>',
      botoes: [{ txt: 'Não', cls: 'grande' }, { txt: pagar ? '✓ Sim, paguei' : 'Sim, desfazer', cls: (pagar ? 'ok' : 'perigo') + ' grande', principal: true, acao: function () {
        App.mudar(function (S2) {
          FC.marcarParcela(S2, f, n, pagar, hoje);
          // pagar uma parcela que só venceria lá na frente = antecipação (some do mês dela)
          p.antecipada = antecipa;
          FC.reconciliar(S2, FC.chavesMeses(S2)[0]);
        });
        if (pagar) App.toast(f.nome + ' ' + n + 'ª parcela paga' + (antecipa ? ' (antecipada)' : ''));
      } }]
    });
  };

  App.views.fin = function () {
    const S = App.S;
    if (!S.financiamentos.length) return '<div class="card vazio">Nenhum financiamento ou empréstimo. <button class="btn pri peq" data-act="novoFin">+ Adicionar</button></div>';
    let totPago = 0, totRest = 0, totParc = 0;
    const blocos = S.financiamentos.map(function (f) {
      const r = FC.finResumo(S, f);
      if (r.cronograma) {
        totPago += r.valorPago; totRest += r.valorRestante;
        if (r.proxima) totParc += r.proxima.valor;
        return blocoCronograma(S, f, r);
      }
      totPago += r.valorPago; totRest += r.valorRestante || 0;
      if (!f.fim || f.fim >= App.cur) totParc += f.parcela || 0;
      const aviso = !f.totalParcelas ? '<div class="vazio" style="border-color:#f6d28f;background:var(--warn2);color:var(--warn)">Informe o <b>total de parcelas</b> para calcular quanto falta. <button class="btn peq" data-act="editarFin" data-id="' + App.esc(f.id) + '">Informar</button></div>' : '';
      const linhas = r.instancias.map(function (it, i) {
        const n = (f.pagasAntes || 0) + i + 1;
        return '<tr><td>' + FC.nomeMes(it.k) + '</td><td>' + n + (f.totalParcelas ? '/' + f.totalParcelas : '') + '</td><td class="num">' + App.fmt(it.ct.valor) + '</td>' +
          '<td>' + (it.ct.pago ? '<span class="tag ok">paga' + (it.ct.pagoEm ? ' ' + App.dataBR(it.ct.pagoEm) : '') + '</span>' : '<span class="tag">a pagar · ' + App.dataBR(it.ct.venc) + '</span>') + '</td>' +
          '<td><button class="btn-pagar' + (it.ct.pago ? ' feito' : '') + '" style="width:28px;height:28px;font-size:13px" data-act="pagarFin" data-k="' + App.esc(it.k) + '" data-id="' + App.esc(it.ct.id) + '">✓</button></td></tr>';
      }).reverse().join('');
      return '<div class="card"><h3>' + (/carro|moto/i.test(f.nome) ? '🚗' : '🏦') + ' ' + App.esc(f.nome) + (f.fim && f.fim < App.cur ? ' <span class="tag">encerrado</span>' : '') +
        '<span class="dir"><button class="btn peq" data-act="editarFin" data-id="' + App.esc(f.id) + '">Editar</button></span></h3>' + aviso +
        '<div class="kpis" style="grid-template-columns:repeat(3,1fr)">' +
        '<div class="kpi"><small>Parcela</small><b>' + App.fmt(f.parcela) + '</b></div>' +
        '<div class="kpi ent"><small>Pagas</small><b>' + r.pagas + (r.total ? ' / ' + r.total : '') + '</b></div>' +
        '<div class="kpi sob"><small>Faltam</small><b>' + (r.restantes != null ? r.restantes : '?') + '</b></div>' +
        '<div class="kpi ent"><small>Valor já pago</small><b class="pos">' + App.fmt(r.valorPago) + '</b></div>' +
        '<div class="kpi sai"><small>Valor que falta</small><b class="neg">' + (r.valorRestante != null ? App.fmt(r.valorRestante) : '?') + '</b></div>' +
        '<div class="kpi pag"><small>Quitação prevista</small><b>' + (r.quitacao ? FC.nomeMes(r.quitacao) : '?') + '</b></div></div>' +
        (r.total ? '<div class="barra verde" style="height:12px;margin:10px 0 4px"><span style="width:' + r.pct + '%"></span></div><div class="nota">' + r.pct + '% quitado · total ' + App.fmt(r.valorTotal) + (f.pagasAntes ? ' · ' + f.pagasAntes + ' parcelas pagas antes do app' : '') + '</div>' : '') +
        '<div class="secao-tit">Histórico de parcelas</div><div class="tabela-wrap" style="max-height:340px;overflow:auto"><table class="tab"><thead><tr><th>Mês</th><th>Parcela</th><th class="num">Valor</th><th>Status</th><th></th></tr></thead><tbody>' +
        (linhas || '<tr><td colspan="5" class="mut">Sem parcelas registradas</td></tr>') + '</tbody></table></div></div>';
    }).join('');
    return '<div class="kpis" style="grid-template-columns:repeat(3,1fr)">' +
      '<div class="kpi ent"><small>Total já pago</small><b class="pos">' + App.fmt(totPago) + '</b></div>' +
      '<div class="kpi sai"><small>Total que falta</small><b class="neg">' + App.fmt(totRest) + '</b></div>' +
      '<div class="kpi sob"><small>Parcelas por mês</small><b>' + App.fmt(totParc) + '</b></div></div>' +
      '<div class="linha-btns" style="margin:10px 0"><button class="btn pri" data-act="novoFin">+ Financiamento / empréstimo</button></div>' +
      '<div class="grade g2">' + blocos + '</div>';
  };

  App.acts.pagarFin = function (el) {
    const m = App.S.meses[el.dataset.k];
    const ct = m && m.contas.find(function (c) { return c.id === el.dataset.id; });
    if (!ct) return;
    App.mudar(function () { App.definirPago(ct, !ct.pago); });
  };

  function formFin(f) {
    f = f || {};
    return '<div class="form-linha">' + App.campo('Nome', 'nome', f.nome || '', 'autofocus placeholder="Ex.: CARRO"') + App.campoValor('Valor da parcela', 'parcela', f.parcela) + '</div>' +
      '<div class="form-linha l3">' + App.campo('Total de parcelas do contrato', 'total', f.totalParcelas || '', 'inputmode="numeric" placeholder="Ex.: 48"') +
      App.campo('Pagas antes do app', 'antes', f.pagasAntes || 0, 'inputmode="numeric"') + App.campo('Dia venc.', 'dia', f.dia || 10, 'inputmode="numeric"') + '</div>';
  }
  function lerFin(d) {
    const nome = FC.normNome(d.nome); if (!nome) { App.toast('Informe o nome'); return null; }
    const parcela = App.lerValor(d.parcela, 'parcela'); if (parcela == null) return null;
    return { nome: nome, parcela: parcela, totalParcelas: Math.max(0, parseInt(d.total, 10) || 0), pagasAntes: Math.max(0, parseInt(d.antes, 10) || 0), dia: Math.min(31, Math.max(1, parseInt(d.dia, 10) || 10)) };
  }
  App.acts.novoFin = function () {
    const k = App.cur;
    App.modal({
      titulo: 'Novo financiamento / empréstimo · começa em ' + FC.nomeMes(k), corpo: formFin(),
      botoes: [{ txt: 'Cancelar' }, { txt: 'Criar', cls: 'pri', principal: true, acao: function (d) {
        const v = lerFin(d); if (!v) return false;
        App.mudar(function (S) { S.financiamentos.push(Object.assign({ id: FC.uid(), inicio: k, fim: null }, v)); FC.reconciliar(S, k); });
      } }]
    });
  };
  App.acts.editarFin = function (el) {
    const S = App.S, k = App.cur, f = FC.acharFin(S, el.dataset.id);
    if (!f) return;
    App.modal({
      titulo: f.nome, corpo: formFin(f) + '<label class="check"><input type="checkbox" name="prop" checked> Aplicar o valor da parcela nas parcelas não pagas a partir de ' + FC.nomeMes(k) + '</label>',
      botoes: [
        { txt: 'Encerrar', cls: 'perigo peq', esq: true, acao: function () {
          App.confirmar('Encerrar ' + f.nome + ' a partir de ' + FC.nomeMes(k) + '? (use quando quitar antes do prazo)', function () {
            App.mudar(function (S2) { f.fim = FC.addMes(k, -1); FC.reconciliar(S2, k); });
          }, 'Encerrar');
          return false;
        } },
        { txt: 'Cancelar' },
        { txt: 'Salvar', cls: 'pri', principal: true, acao: function (d) {
          const v = lerFin(d); if (!v) return false;
          App.mudar(function (S2) {
            Object.assign(f, v);
            FC.chavesMeses(S2).forEach(function (x) {
              S2.meses[x].contas.forEach(function (c) {
                if (c.tipo === 'fin' && c.refId === f.id) { c.nome = f.nome; if (d.prop && x >= k && !c.pago) { c.valor = f.parcela; c.venc = FC.vencDe(App.S, x, f.dia); } }
              });
            });
            FC.reconciliar(S2, FC.chavesMeses(S2)[0]);
          });
        } }
      ]
    });
  };

  // ================= Aluguel =================
  function contaAluguelPadrao(S) {
    const ativos = S.modelos.contas.filter(function (m) { return !m.fim || m.fim >= App.cur; });
    const a = ativos.find(function (m) { return /aluguel/i.test(m.nome); });
    return a ? a.id : (ativos[0] ? ativos[0].id : '');
  }
  App.views.aluguel = function () {
    const S = App.S, a = S.aluguel;
    const liq = FC.aluguelLiquido(a);
    const somaTaxas = FC.r2((a.valorFixo || 0) - liq);
    if (!App.ui.aluguelConta || !FC.acharModeloConta(S, App.ui.aluguelConta)) App.ui.aluguelConta = contaAluguelPadrao(S);
    const opts = S.modelos.contas.filter(function (m) { return !m.fim || m.fim >= App.cur; }).map(function (m) {
      return '<option value="' + App.esc(m.id) + '"' + (m.id === App.ui.aluguelConta ? ' selected' : '') + '>' + App.esc(m.nome) + ' (' + App.fmt(m.valor) + ')</option>';
    }).join('');
    const mes = App.mes();
    const inst = mes.contas.find(function (c) { return c.modeloId === App.ui.aluguelConta; });
    const taxas = a.taxas.map(function (t) {
      return '<div class="taxa"><input class="inp" data-chg="taxaNome" data-id="' + App.esc(t.id) + '" value="' + App.esc(t.nome) + '">' +
        '<input class="inp" data-chg="taxaValor" data-id="' + App.esc(t.id) + '" inputmode="decimal" value="' + App.esc(App.num(t.valor)) + '" style="text-align:right">' +
        '<button class="btn circ perigo" data-act="taxaDel" data-id="' + App.esc(t.id) + '" title="Remover">×</button></div>';
    }).join('');
    return '<div class="grade g2">' +
      '<div class="card"><h3>Calculadora do aluguel</h3>' +
      '<label class="campo"><span>VALOR FIXO DO ALUGUEL</span><input class="inp" data-chg="aluguelFixo" inputmode="decimal" value="' + App.esc(App.num(a.valorFixo)) + '" style="font-size:18px;font-weight:700"></label>' +
      '<div class="secao-tit">Taxas descontadas<span class="dir"><button class="btn peq" data-act="taxaAdd">+ Taxa</button></span></div>' +
      '<div class="grade" style="gap:6px">' + (taxas || '<div class="vazio">Sem taxas</div>') + '</div>' +
      '<table class="tab" style="margin-top:12px"><tbody>' +
      '<tr><td>Valor fixo</td><td class="num">' + App.fmt(a.valorFixo) + '</td></tr>' +
      '<tr><td>(−) Taxas</td><td class="num neg">' + App.fmt(somaTaxas) + '</td></tr>' +
      '<tr><td><b>Aluguel sem taxas</b></td><td class="num"><span class="aluguel-res">' + App.fmt(liq) + '</span></td></tr></tbody></table></div>' +
      '<div class="card"><h3>Lançar nas contas</h3>' +
      (opts ? '<label class="campo"><span>Conta que recebe o valor</span><select data-chg="aluguelConta" class="inp">' + opts + '</select></label>' +
        '<p>Em ' + FC.nomeMes(App.cur) + ': ' + (inst ? '<b>' + App.fmt(inst.valor) + '</b>' + (inst.pago ? ' <span class="tag ok">paga</span>' : '') : '<span class="mut">a conta não está neste mês</span>') + '</p>' +
        '<div class="linha-btns"><button class="btn" data-act="aluguelAplicar" data-todos="0">Usar ' + App.fmt(liq) + ' em ' + FC.nomeMes(App.cur) + '</button>' +
        '<button class="btn pri" data-act="aluguelAplicar" data-todos="1">Usar neste e nos próximos meses</button></div>' + ''
        : '<div class="vazio">Crie uma conta fixa "Aluguel" na aba Mês.</div>') +
      '</div></div>';
  };
  function taxa(id) { return App.S.aluguel.taxas.find(function (t) { return t.id === id; }); }
  App.chg.aluguelFixo = function (el) { const v = App.lerValor(el.value); if (v != null) App.mudar(function (S) { S.aluguel.valorFixo = v; }); };
  App.chg.taxaNome = function (el) { const t = taxa(el.dataset.id); if (t) App.mudar(function () { t.nome = FC.normNome(el.value) || t.nome; }); };
  App.chg.taxaValor = function (el) { const t = taxa(el.dataset.id), v = App.lerValor(el.value); if (t && v != null) App.mudar(function () { t.valor = v; }); };
  App.chg.aluguelConta = function (el) { App.ui.aluguelConta = el.value; App.render(); };
  App.acts.taxaAdd = function () { App.mudar(function (S) { S.aluguel.taxas.push({ id: FC.uid(), nome: 'NOVA TAXA', valor: 0 }); }); };
  App.acts.taxaDel = function (el) { App.mudar(function (S) { S.aluguel.taxas = S.aluguel.taxas.filter(function (t) { return t.id !== el.dataset.id; }); }); };
  App.acts.aluguelAplicar = function (el) {
    const S = App.S, k = App.cur, liq = FC.aluguelLiquido(S.aluguel);
    const mod = FC.acharModeloConta(S, App.ui.aluguelConta);
    if (!mod) return;
    const todos = el.dataset.todos === '1';
    App.mudar(function (S2) {
      const inst = App.mes().contas.find(function (c) { return c.modeloId === mod.id; });
      if (inst && !inst.pago) inst.valor = liq;
      if (todos) { mod.valor = liq; FC.propagarValorModelo(S2, 'conta', mod.id, liq, k); }
    });
    App.toast(mod.nome + ' = ' + App.fmt(liq) + (todos ? ' a partir de ' + FC.nomeMes(k) : ' em ' + FC.nomeMes(k)));
  };

  // ================= Ajustes =================
  // Modo visualização: Ajustes mostra só o status e o botão de sair
  App.acts.atualizarLeitura = function () { window.Sync.baixarLeitura(true).then(function (ok) { if (ok) App.toast('Atualizado'); }); };
  App.acts.sairLeitura = function () {
    App.confirmar('Sair do modo visualização neste aparelho?', function () { App.sairLeitura(); }, 'Sair');
  };
  const ajustesEdicao = function () { return ajustesCompleto(); };
  App.views.ajustes = function () {
    if (!App.leitura) return ajustesEdicao();
    const c = window.Sync.cfg, ult = c.ultimo ? new Date(c.ultimo).toLocaleString('pt-BR') : '—';
    return '<div class="grade g2"><div class="card"><h3>Modo visualização</h3>' +
      '<p><span class="tag blue">somente leitura</span></p>' +
      '<p class="nota" id="syncMsg">' + App.esc(window.Sync.msg) + ' · última atualização: ' + ult + '</p>' +
      '<div class="linha-btns"><button class="btn pri" data-act="atualizarLeitura">🔄 Atualizar agora</button><button class="btn perigo" data-act="sairLeitura">Sair</button></div></div></div>';
  };
  function ajustesCompleto() {
    const S = App.S, k = App.cur;
    const ativo = function (m) { return !m.fim || m.fim >= k; };
    const contas = S.modelos.contas.filter(ativo).map(function (m) {
      return '<tr><td>' + App.esc(m.nome) + (m.pTotal ? ' <span class="tag or">' + m.pTotal + 'x desde ' + FC.nomeMesCurto(m.inicio) + '</span>' : '') + '</td><td class="num">' + App.fmt(m.valor) + '</td><td>dia ' + (m.dia || '') + '</td>' +
        '<td><button class="btn peq perigo" data-act="pararModelo" data-tipo="conta" data-id="' + App.esc(m.id) + '">Parar</button></td></tr>';
    }).join('');
    const ents = S.modelos.entradas.filter(ativo).map(function (m) {
      return '<tr><td>' + App.esc(m.nome) + '</td><td class="num">' + App.fmt(m.valor) + '</td><td></td><td><button class="btn peq perigo" data-act="pararModelo" data-tipo="entrada" data-id="' + App.esc(m.id) + '">Parar</button></td></tr>';
    }).join('');
    const fixas = S.compras.filter(function (c) { return c.fixo && (!c.fim || c.fim >= k); }).map(function (c) {
      const cart = FC.acharCartao(S, c.cartaoId);
      return '<tr><td>📌 ' + App.esc(c.desc) + ' <span class="tag">' + App.esc(c.cat) + '</span></td><td class="num">' + App.fmt(c.valor) + '</td><td>' + App.esc(cart ? cart.nome : '') + '</td>' +
        '<td><button class="btn peq perigo" data-act="pararFixa" data-id="' + App.esc(c.id) + '">Remover</button></td></tr>';
    }).join('');
    const cats = S.categorias.map(function (c) { return '<span class="chip">' + App.esc(c) + '<a href="#" class="x" data-act="catDel" data-cat="' + App.esc(c) + '" title="Remover">×</a></span>'; }).join('') +
      '<button class="chip add" data-act="novaCat">+ categoria</button>';
    const nMeses = Object.keys(S.meses).length;
    return '<div class="grade g2">' +
      '<div class="col-esq">' + window.Sync.html() + window.Avisos.htmlAjustes() + (window.Senhas ? window.Senhas.htmlAjustes() : '') +
      '<div class="card"><h3>Backup e planilha</h3><div class="linha-btns">' +
      '<button class="btn" data-act="exportarJSON">⬇ Baixar backup (.json)</button><button class="btn" data-act="importarJSON">♻️ Restaurar backup</button>' +
      '<button class="btn" data-act="importarCSV">📄 Importar planilha (CSV)</button>' +
      (window.DADOS_CRIPT ? '<button class="btn" data-act="recarregarHistorico">🔁 Recarregar histórico da planilha</button>' : '') + '</div>' +
      '<p class="nota">' + nMeses + ' meses salvos neste aparelho.</p></div>' +
      '<div class="card"><h3>Categorias do cartão</h3><div class="chips">' + cats + '</div></div>' +
      '<div class="card"><h3>Apagar deste aparelho</h3><p class="nota">Remove deste aparelho; não apaga o Gist.</p><button class="btn perigo" data-act="apagarTudo">Apagar dados deste aparelho</button></div>' +
      '</div><div class="col-esq">' +
      '<div class="card"><h3>Contas que repetem (a partir de ' + FC.nomeMes(k) + ')</h3><div class="tabela-wrap"><table class="tab"><thead><tr><th>Conta</th><th class="num">Valor</th><th>Venc.</th><th></th></tr></thead><tbody>' + (contas || '<tr><td colspan="4" class="mut">Nenhuma</td></tr>') + '</tbody></table></div></div>' +
      '<div class="card"><h3>Entradas que repetem</h3><div class="tabela-wrap"><table class="tab"><tbody>' + (ents || '<tr><td class="mut">Nenhuma</td></tr>') + '</tbody></table></div></div>' +
      '<div class="card"><h3>Fixas no cartão</h3><div class="tabela-wrap"><table class="tab"><tbody>' + (fixas || '<tr><td class="mut">Nenhuma. Marque "Fixa todo mês" ao lançar no cartão.</td></tr>') + '</tbody></table></div></div>' +
      '</div></div>';
  };
  App.acts.pararModelo = function (el) {
    const S = App.S, k = App.cur;
    const lista = el.dataset.tipo === 'entrada' ? S.modelos.entradas : S.modelos.contas;
    const mod = lista.find(function (m) { return m.id === el.dataset.id; });
    if (!mod) return;
    App.confirmar('Parar "' + mod.nome + '" a partir de ' + FC.nomeMes(k) + '?', function () {
      App.mudar(function (S2) {
        mod.fim = FC.addMes(k, -1);
        if (mod.fim < mod.inicio) {
          if (el.dataset.tipo === 'entrada') S2.modelos.entradas = S2.modelos.entradas.filter(function (m) { return m !== mod; });
          else S2.modelos.contas = S2.modelos.contas.filter(function (m) { return m !== mod; });
          FC.chavesMeses(S2).forEach(function (x) {
            const mm = S2.meses[x];
            mm.entradas = mm.entradas.filter(function (e) { return e.modeloId !== mod.id; });
            mm.contas = mm.contas.filter(function (c) { return c.modeloId !== mod.id || c.pago; });
          });
        }
        FC.reconciliar(S2, k);
      });
    }, 'Parar');
  };
  App.acts.pararFixa = function (el) {
    const S = App.S, k = App.cur, c = S.compras.find(function (x) { return x.id === el.dataset.id; });
    if (!c) return;
    App.confirmar('Remover "' + c.desc + '" do cartão a partir de ' + FC.nomeMes(k) + '?', function () {
      App.mudar(function (S2) { if (c.inicio >= k) S2.compras = S2.compras.filter(function (x) { return x !== c; }); else c.fim = FC.addMes(k, -1); });
    }, 'Remover');
  };
  App.acts.catDel = function (el) {
    App.mudar(function (S) { S.categorias = S.categorias.filter(function (c) { return c !== el.dataset.cat; }); });
  };
  App.acts.recarregarHistorico = function () {
    App.modal({
      titulo: 'Recarregar histórico da planilha',
      corpo: '<p>Substitui os dados deste aparelho pelo histórico original da planilha. O que você lançou depois se perde (faça um backup antes).</p>' +
        '<input class="inp" name="senha" type="password" placeholder="Senha" autofocus>',
      botoes: [{ txt: 'Cancelar' }, { txt: 'Recarregar', cls: 'pri', principal: true, acao: function (d) {
        App.abrirCofre(d.senha).then(function (S) { App.fecharModal(); App.substituirEstado(S, true, 'Histórico da planilha recarregado'); App.toast('Histórico recarregado'); })
          .catch(function () { App.toast('Senha incorreta'); });
        return false;
      } }]
    });
  };
  // AIS-FC-04: remove TUDO deste aparelho (estado, sincronização, token, chave dos anexos, modo de visualização,
  // telas salvas, timers, caches e cópias em memória). Não chama o GitHub: o Gist continua como está.
  App.acts.apagarTudo = function () {
    App.confirmar('Apagar os dados deste aparelho? Remove deste aparelho; não apaga o Gist. Para usar de novo aqui, será preciso digitar a senha.', function () {
      App.apagarLocal();
    }, 'Apagar deste aparelho');
  };
  App.apagarLocal = async function (semRecarregar) {
    App.apagando = true; // App.salvar e App.salvarUI param de gravar
    try { if (window.Sync && window.Sync.esquecer) window.Sync.esquecer(); } catch (e) { /* segue */ }
    try { if (App.notas) App.notas.esquecerChave(); } catch (e) { /* segue */ }
    App.notasSenha = null; App.S = null; App.ui = {}; App.leitura = false;
    try { const ks = []; for (let i = 0; i < localStorage.length; i++) ks.push(localStorage.key(i)); ks.filter(function (k) { return /^financasCasa\./.test(k); }).forEach(function (k) { localStorage.removeItem(k); }); } catch (e) { /* sem acesso */ }
    try { sessionStorage.clear(); } catch (e) { /* sem acesso */ }
    try { if (window.caches) { const ks = await caches.keys(); await Promise.all(ks.map(function (k) { return caches.delete(k); })); } } catch (e) { /* sem cache */ }
    try { if (window.indexedDB && indexedDB.databases) { const ds = await indexedDB.databases(); ds.forEach(function (d) { if (d.name) indexedDB.deleteDatabase(d.name); }); } } catch (e) { /* sem IndexedDB */ }
    const app = document.getElementById('app'); if (app) app.innerHTML = '';
    if (!semRecarregar) location.replace(location.pathname); // recarrega para não sobrar nada em memória
  };
})();
