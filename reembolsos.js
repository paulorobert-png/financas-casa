/* Finanças Casa — aba Reembolsos médicos (só acompanhamento, sem ligação com as outras contas).
   Etapas: pago (com nota fiscal) → solicitado (com o print do pedido) → recebido (total ou parcial).
   Cada reembolso fica no mês da data do pagamento. Os anexos usam o cofre das notas fiscais (notas.js). */
(function () {
  'use strict';
  const FC = window.FC, App = window.App;
  const ISO = /^\d{4}-\d{2}-\d{2}$/;

  function lista() { return App.S.reembolsos || (App.S.reembolsos = []); }
  function achar(id) { return lista().find(function (r) { return r.id === id; }); }
  function etapa(r) { return r.recebidoEm ? 'recebido' : r.solicitadoEm ? 'solicitado' : 'pendente'; }
  function falta(r) { return r.recebidoEm ? FC.r2((Number(r.valor) || 0) - (Number(r.valorRecebido) || 0)) : 0; }
  function dataPadrao(k) { return k === FC.hojeKey() ? App.hojeISO() : ''; }
  function tagsEtapa(r) {
    const e = etapa(r);
    if (e === 'pendente') return '<span class="tag or">a solicitar</span>';
    if (e === 'solicitado') return '<span class="tag blue">solicitado ' + App.dataBR(r.solicitadoEm) + '</span>';
    const f = falta(r);
    return '<span class="tag ok">caiu ' + App.dataBR(r.recebidoEm) + (f > 0.004 ? ' · ' + App.fmt(r.valorRecebido) : ' · total') + '</span>' +
      (f > 0.004 ? '<span class="tag bad">faltou ' + App.fmt(f) + '</span>' : f < -0.004 ? '<span class="tag blue">veio ' + App.fmt(-f) + ' a mais</span>' : '');
  }
  function anexosTags(r) {
    return App.notas ? App.notas.tagHTML('reembolso', r.id, null, r.notas) + App.notas.tagHTML('reembComp', r.id, null, r.comprov) : '';
  }
  function bloco(r, comMes) {
    return '<div class="item sem-data clic" data-act="abrirReemb" data-id="' + r.id + '"><div style="min-width:0"><div class="nome">' + App.esc(r.nome) + '</div>' +
      '<div class="sub">' + (comMes ? '<span class="tag">' + FC.nomeMesCurto(r.k) + '</span>' : '') + tagsEtapa(r) + anexosTags(r) + '</div></div>' +
      '<div class="valor">' + App.fmt(r.valor) + App.quandoHTML(r.pagoEm ? 'pago ' + App.dataCurta(r.pagoEm) : '') + '</div><span></span></div>';
  }
  function grupo(tit, arr) {
    if (!arr.length) return '';
    const s = arr.reduce(function (a, r) { return a + (Number(r.valor) || 0); }, 0);
    return '<div class="secao-tit">' + tit + ' (' + arr.length + ')<span class="dir">' + App.fmt(s) + '</span></div><div class="lista blocos">' + arr.map(function (r) { return bloco(r); }).join('') + '</div>';
  }

  App.views.reembolsos = function () {
    const k = App.cur;
    const ord = function (a, b) { return (a.pagoEm || a.k) < (b.pagoEm || b.k) ? -1 : 1; };
    const doMes = lista().filter(function (r) { return r.k === k; }).sort(ord);
    const soma = function (arr, f) { return FC.r2(arr.reduce(function (s, r) { return s + (Number(f(r)) || 0); }, 0)); };
    const pago = soma(doMes, function (r) { return r.valor; });
    const recebido = soma(doMes, function (r) { return r.recebidoEm ? r.valorRecebido : 0; });
    const aberto = soma(doMes, function (r) { return r.recebidoEm ? 0 : r.valor; });
    const perdido = soma(doMes, function (r) { return Math.max(0, falta(r)); });
    const fora = lista().filter(function (r) { return r.k !== k && !r.recebidoEm; }).sort(ord);
    return '<div class="kpis reemb-kpis">' +
      '<div class="kpi sai"><small>Pago</small><b>' + App.fmt(pago) + '</b><span class="det">' + doMes.length + ' consulta' + (doMes.length === 1 ? '' : 's') + '</span></div>' +
      '<div class="kpi ent"><small>Reembolsado</small><b class="pos">' + App.fmt(recebido) + '</b><span class="det">' + doMes.filter(function (r) { return r.recebidoEm; }).length + ' recebido(s)</span></div>' +
      '<div class="kpi pag"><small>Aguardando</small><b>' + App.fmt(aberto) + '</b><span class="det">' + doMes.filter(function (r) { return !r.recebidoEm; }).length + ' em aberto</span></div>' +
      '<div class="kpi sob"><small>Não reembolsado</small><b class="' + (perdido ? 'neg' : '') + '">' + App.fmt(perdido) + '</b><span class="det">diferença dos parciais</span></div></div>' +
      '<div class="card" style="margin-top:12px"><h3>Reembolsos · ' + FC.nomeMesCurto(k) + ' <span class="cont">' + doMes.length + '</span><span class="dir"><button class="btn pri peq" data-act="novoReemb">+ Reembolso</button></span></h3>' +
      (doMes.length ? grupo('📝 A solicitar', doMes.filter(function (r) { return etapa(r) === 'pendente'; })) +
        grupo('⏳ Solicitados', doMes.filter(function (r) { return etapa(r) === 'solicitado'; })) +
        grupo('✅ Recebidos', doMes.filter(function (r) { return etapa(r) === 'recebido'; })) : '<div class="vazio">Nenhum reembolso em ' + FC.nomeMes(k) + '</div>') + '</div>' +
      (fora.length ? '<div class="card" style="margin-top:12px"><h3>Em aberto de outros meses <span class="cont">' + fora.length + '</span><span class="dir"><b class="mono">' + App.fmt(soma(fora, function (r) { return r.valor; })) + '</b></span></h3>' +
        '<div class="lista blocos">' + fora.map(function (r) { return bloco(r, true); }).join('') + '</div></div>' : '');
  };

  // ---------- lançar ----------
  function enviarAnexo(tipo, r, arq) {
    if (!arq || !App.notas) return;
    App.toast('Enviando ' + (tipo === 'reembComp' ? 'o print' : 'a nota') + '…');
    App.notas.enviarArquivo({ tipo: tipo, id: r.id }, arq, function () { /* progresso no toast */ })
      .then(function (m) { App.toast((tipo === 'reembComp' ? 'Print anexado: ' : 'Nota anexada: ') + m.nome); })
      .catch(function (e) { if (e.message !== 'cancelado') App.toast('Não anexei: ' + e.message); });
  }
  App.acts.novoReemb = function () {
    const k = App.cur;
    App.modal({
      titulo: 'Novo reembolso · ' + FC.nomeMesCurto(k),
      corpo: App.campo('Consulta ou para quem', 'nome', '', 'autofocus placeholder="Ex.: Pediatra Davi"') +
        '<div class="form-linha">' + App.campoValor('Valor pago', 'valor', '') +
        '<label class="campo"><span>Data do pagamento</span><input type="date" name="pagoEm" value="' + dataPadrao(k) + '"></label></div>' +
        '<label class="campo"><span>Nota fiscal (PDF ou foto)</span><input type="file" name="arqNf" accept="application/pdf,.pdf,image/*"></label>',
      botoes: [{ txt: 'Cancelar' }, { txt: 'Adicionar', cls: 'pri', principal: true, acao: function (d, f) {
        const nome = FC.normNome(d.nome); if (!nome) { App.toast('Informe a consulta ou para quem'); return false; }
        const v = App.lerValor(d.valor, 'valor'); if (v == null) return false;
        if (v <= 0) { App.toast('Valor inválido'); return false; }
        const pagoEm = ISO.test(d.pagoEm || '') ? d.pagoEm : null;
        const r = { id: FC.uid(), k: pagoEm ? pagoEm.slice(0, 7) : k, nome: nome, valor: v, pagoEm: pagoEm, notas: [], comprov: [] };
        const arq = f.querySelector('[name=arqNf]').files[0];
        App.mudar(function () { lista().push(r); });
        App.toast(nome + ' adicionado' + (r.k !== k ? ' em ' + FC.nomeMes(r.k) : ''));
        enviarAnexo('reembolso', r, arq);
      } }]
    });
  };

  // ---------- acompanhar (solicitar, confirmar, desfazer) ----------
  function passo(rot, feito, txt) { return '<div class="reemb-passo' + (feito ? ' feito' : '') + '"><i>' + (feito ? '✓' : '') + '</i><b>' + rot + '</b><small>' + txt + '</small></div>'; }
  App.acts.abrirReemb = function (el) {
    const r = achar(el.dataset.id); if (!r) return;
    const e = etapa(r), f = falta(r);
    let corpo = '<div class="conf-conta"><div style="min-width:0"><div class="conf-valor">' + App.fmt(r.valor) + '</div><div class="sub">' + tagsEtapa(r) + '</div></div></div>' +
      '<div class="reemb-passos">' +
      passo('Pago', true, r.pagoEm ? App.dataCurta(r.pagoEm) : FC.nomeMesCurto(r.k)) +
      passo('Solicitado', !!r.solicitadoEm, r.solicitadoEm ? App.dataCurta(r.solicitadoEm) : '—') +
      passo('Recebido', !!r.recebidoEm, r.recebidoEm ? App.dataCurta(r.recebidoEm) + (f > 0.004 ? ' · ' + App.fmt(r.valorRecebido) : '') : '—') + '</div>';
    if (App.notas) corpo += '<div class="linha-btns notas-conta">' + App.notas.botaoHTML('reembolso', r.id, null, r.notas, true) +
      (r.solicitadoEm || (r.comprov || []).length ? App.notas.botaoHTML('reembComp', r.id, null, r.comprov, true) : '') + '</div>';
    const editar = { txt: '✎ Editar', cls: 'peq', esq: true, acao: function () { setTimeout(function () { editarReemb(r); }, 30); } };
    let botoes;
    if (App.leitura) botoes = [{ txt: 'Fechar', cls: 'pri grande', principal: true }];
    else if (e === 'pendente') {
      corpo += '<div class="form-linha" style="margin-top:12px"><label class="campo"><span>Data da solicitação</span><input type="date" name="solEm" value="' + App.hojeISO() + '"></label>' +
        '<label class="campo"><span>Print do reembolso (opcional)</span><input type="file" name="arqPrint" accept="image/*,application/pdf,.pdf"></label></div>';
      botoes = [editar, { txt: 'Fechar', cls: 'grande' }, { txt: '📨 Solicitei o reembolso', cls: 'pri grande', principal: true, acao: function (d, fm) {
        const arq = fm.querySelector('[name=arqPrint]').files[0];
        App.mudar(function () { r.solicitadoEm = ISO.test(d.solEm || '') ? d.solEm : App.hojeISO(); r.comprov = r.comprov || []; });
        App.toast(r.nome + ': solicitado');
        enviarAnexo('reembComp', r, arq);
      } }];
    } else if (e === 'solicitado') {
      corpo += '<p class="conf-pergunta">O reembolso caiu na conta?</p>' +
        '<div class="seg" id="segRec"><button type="button" class="ativo" data-t="total">Caiu o total</button><button type="button" data-t="parcial">Caiu só uma parte</button></div><input type="hidden" name="tipoRec" value="total">' +
        '<div class="form-linha" style="margin-top:10px"><label class="campo"><span>Data em que caiu</span><input type="date" name="recEm" value="' + App.hojeISO() + '"></label>' +
        '<div id="boxRec" hidden>' + App.campoValor('Valor que caiu', 'valorRec', r.valor) + '</div></div>';
      botoes = [editar, { txt: 'Desfazer solicitação', cls: 'perigo grande', acao: function () { App.mudar(function () { delete r.solicitadoEm; }); App.toast(r.nome + ' voltou para A solicitar'); } },
        { txt: '✓ Confirmar reembolso', cls: 'ok grande', principal: true, acao: function (d) {
          let v = r.valor;
          if (d.tipoRec === 'parcial') { v = App.lerValor(d.valorRec, 'valor que caiu'); if (v == null) return false; if (v < 0) { App.toast('Valor inválido'); return false; } }
          App.mudar(function () { r.recebidoEm = ISO.test(d.recEm || '') ? d.recEm : App.hojeISO(); r.valorRecebido = v; });
          App.toast(r.nome + ': reembolso de ' + App.fmt(v) + ' confirmado');
        } }];
    } else {
      botoes = [editar, { txt: 'Desfazer recebimento', cls: 'perigo grande', acao: function () { App.mudar(function () { delete r.recebidoEm; delete r.valorRecebido; }); App.toast(r.nome + ' voltou para Solicitados'); } },
        { txt: 'Fechar', cls: 'pri grande', principal: true }];
    }
    App.modal({
      titulo: r.nome, folha: true, corpo: corpo, botoes: botoes,
      aoAbrir: function (fm) {
        const seg = fm.querySelector('#segRec'); if (!seg) return;
        seg.onclick = function (ev) {
          const b = ev.target.closest('button'); if (!b) return; ev.preventDefault();
          seg.querySelectorAll('button').forEach(function (x) { x.classList.toggle('ativo', x === b); });
          fm.querySelector('[name=tipoRec]').value = b.dataset.t;
          fm.querySelector('#boxRec').hidden = b.dataset.t !== 'parcial';
        };
      }
    });
  };

  function editarReemb(r) {
    App.modal({
      titulo: 'Editar reembolso',
      corpo: App.campo('Consulta ou para quem', 'nome', r.nome) +
        '<div class="form-linha">' + App.campoValor('Valor pago', 'valor', r.valor) +
        '<label class="campo"><span>Data do pagamento</span><input type="date" name="pagoEm" value="' + App.esc(r.pagoEm || '') + '"></label></div>',
      botoes: [
        { txt: 'Excluir', cls: 'perigo peq', esq: true, acao: function () {
          const n = (r.notas || []).length + (r.comprov || []).length;
          App.confirmar('Excluir o reembolso "' + r.nome + '"' + (n ? ' e ' + n + ' anexo(s)' : '') + '?', function () {
            if (App.notas) (r.notas || []).concat(r.comprov || []).forEach(function (m) { App.notas.rede.apagar(m.g).catch(function () { /* sem internet: fica órfão, cifrado */ }); });
            App.mudar(function (S) { S.reembolsos = lista().filter(function (x) { return x !== r; }); });
            App.toast('Reembolso excluído');
          }, 'Excluir');
          return false;
        } },
        { txt: 'Cancelar' },
        { txt: 'Salvar', cls: 'pri', principal: true, acao: function (d) {
          const nome = FC.normNome(d.nome); if (!nome) { App.toast('Informe a consulta ou para quem'); return false; }
          const v = App.lerValor(d.valor, 'valor'); if (v == null) return false;
          const pagoEm = ISO.test(d.pagoEm || '') ? d.pagoEm : null, kAnt = r.k;
          App.mudar(function () {
            if (r.recebidoEm && FC.r2(r.valorRecebido) === FC.r2(r.valor)) r.valorRecebido = v; // tinha caído o total: continua total
            r.nome = nome; r.valor = v; r.pagoEm = pagoEm;
            if (pagoEm) r.k = pagoEm.slice(0, 7);
          });
          if (r.k !== kAnt) App.toast(nome + ' foi para ' + FC.nomeMes(r.k));
        } }
      ]
    });
  }
})();
