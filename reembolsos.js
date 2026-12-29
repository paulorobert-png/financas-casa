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
  // as 4 fases da tela: pago (a solicitar) → solicitado → reembolsado (total) ou não reembolsado (parte ou nada)
  function fase(r) { const e = etapa(r); return e === 'pendente' ? 'pago' : e === 'solicitado' ? 'solicitado' : falta(r) > 0.004 ? 'nao' : 'reemb'; }
  const FASES = [['pago', '💳 Pago · a solicitar', 'Pagamento'], ['solicitado', '📨 Solicitado · aguardando', 'Solicitação'], ['reemb', '✅ Reembolsado', 'Reembolsado'], ['nao', '⚠️ Não reembolsado', 'Não reembolsado']];
  function falta(r) { return r.recebidoEm ? FC.r2((Number(r.valor) || 0) - (Number(r.valorRecebido) || 0)) : 0; }
  function dataPadrao(k) { return k === FC.hojeKey() ? App.hojeISO() : ''; }
  function tagsEtapa(r) {
    const e = etapa(r);
    if (e === 'pendente') return '<span class="tag or">a solicitar</span>';
    if (e === 'solicitado') return '<span class="tag blue">solicitado ' + App.dataBR(r.solicitadoEm) + '</span>';
    const f = falta(r);
    if (!(Number(r.valorRecebido) > 0)) return '<span class="tag bad">não reembolsado · ' + App.dataBR(r.recebidoEm) + '</span>';
    return '<span class="tag ok">caiu ' + App.dataBR(r.recebidoEm) + (f > 0.004 ? ' · ' + App.fmt(r.valorRecebido) : ' · total') + '</span>' +
      (f > 0.004 ? '<span class="tag bad">faltou ' + App.fmt(f) + '</span>' : f < -0.004 ? '<span class="tag blue">veio ' + App.fmt(-f) + ' a mais</span>' : '');
  }
  function anexosTags(r) {
    return App.notas ? App.notas.tagHTML('reembolso', r.id, null, r.notas) + App.notas.tagHTML('reembComp', r.id, null, r.comprov) : '';
  }
  function bloco(r, comMes) {
    return '<div class="item sem-data clic" data-act="abrirReemb" data-id="' + App.esc(r.id) + '"><div style="min-width:0"><div class="nome">' + App.esc(r.nome) + '</div>' +
      '<div class="sub">' + (comMes ? '<span class="tag">' + FC.nomeMesCurto(r.k) + '</span>' : '') + tagsEtapa(r) + anexosTags(r) + '</div></div>' +
      '<div class="valor">' + App.fmt(r.valor) + App.quandoHTML(r.pagoEm ? 'pago ' + App.dataCurta(r.pagoEm) : '') + '</div><span></span></div>';
  }
  function grupo(tit, arr) {
    if (!arr.length) return '';
    const s = arr.reduce(function (a, r) { return a + (Number(r.valor) || 0); }, 0);
    return '<div class="secao-tit">' + tit + ' (' + arr.length + ')<span class="dir">' + App.fmt(s) + '</span></div><div class="lista blocos">' + arr.map(function (r) { return bloco(r); }).join('') + '</div>';
  }

  // filtro por fase, com a quantidade de cada uma
  function filtroHTML(doMes) {
    const n = function (f) { return doMes.filter(function (r) { return fase(r) === f; }).length; };
    return '<div class="chips rolar reemb-fases">' + [['', 'Todas', doMes.length]].concat(FASES.map(function (x) { return [x[0], x[2], n(x[0])]; })).map(function (x) {
      return '<button type="button" class="chip' + ((App.ui.reembFase || '') === x[0] ? ' ativo' : '') + '" data-act="reembFase" data-f="' + x[0] + '">' + x[1] + ' · ' + x[2] + '</button>';
    }).join('') + '</div>';
  }
  App.acts.reembFase = function (el) { App.ui.reembFase = el.dataset.f || ''; App.render(); };
  // Reembolsos vindos do Gist cifrados e ainda não abertos neste aparelho (AIS-FC-05)
  function bloqueado() { return !!(App.S.reembolsosCifrado && !lista().length); }
  App.acts.reembDesbloquear = function () {
    if (!App.notas) return;
    App.notas.garantirChave().then(async function (k) {
      if (!k) return;
      try {
        window.Sync.abrirReembolsos(App.S, await App.notas.decifrarJSON(k, App.S.reembolsosCifrado));
        App.salvar(false); App.render(); App.toast('Reembolsos abertos');
      } catch (e) { App.toast('Não consegui abrir os reembolsos com esta chave'); }
    });
  };
  App.views.reembolsos = function () {
    const k = App.cur;
    if (bloqueado()) {
      return '<div class="card vazio"><p>🔒 Os reembolsos estão protegidos neste aparelho.</p>' +
        '<button class="btn pri" data-act="reembDesbloquear">Abrir com a senha</button></div>';
    }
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
      '<div class="kpi ent"><small>Reembolsado</small><b class="pos">' + App.fmt(recebido) + '</b><span class="det">' + doMes.filter(function (r) { return r.recebidoEm && Number(r.valorRecebido) > 0; }).length + ' recebido(s)</span></div>' +
      '<div class="kpi pag"><small>Aguardando</small><b>' + App.fmt(aberto) + '</b><span class="det">' + doMes.filter(function (r) { return !r.recebidoEm; }).length + ' em aberto</span></div>' +
      '<div class="kpi sob"><small>Não reembolsado</small><b class="' + (perdido ? 'neg' : '') + '">' + App.fmt(perdido) + '</b><span class="det">o que não voltou</span></div></div>' +
      '<div class="card" style="margin-top:12px"><h3>Reembolsos · ' + FC.nomeMesCurto(k) + ' <span class="cont">' + doMes.length + '</span><span class="dir"><button class="btn pri peq" data-act="novoReemb">+ Reembolso</button></span></h3>' +
      (doMes.length ? filtroHTML(doMes) + FASES.filter(function (x) { return !App.ui.reembFase || App.ui.reembFase === x[0]; }).map(function (x) {
        return grupo(x[1], doMes.filter(function (r) { return fase(r) === x[0]; }));
      }).join('') + (App.ui.reembFase && !doMes.some(function (r) { return fase(r) === App.ui.reembFase; }) ? '<div class="vazio">Nada nesta fase</div>' : '')
        : '<div class="vazio">Nenhum reembolso em ' + FC.nomeMes(k) + '</div>') + '</div>' +
      (fora.length ? '<div class="card" style="margin-top:12px"><h3>Em aberto de outros meses <span class="cont">' + fora.length + '</span><span class="dir"><b class="mono">' + App.fmt(soma(fora, function (r) { return r.valor; })) + '</b></span></h3>' +
        '<div class="lista blocos">' + fora.map(function (r) { return bloco(r, true); }).join('') + '</div></div>' : '');
  };

  // texto da nota: PDF pelo pdf.js (extrato.js), foto pelo leitor de imagem (ocr.js). Tudo no aparelho.
  function lerTextoArquivo(arq, msg) {
    if (/pdf$/i.test(arq.type || '') || /\.pdf$/i.test(arq.name || '')) {
      if (!App.extrato) return Promise.reject(new Error('leitor de PDF indisponível'));
      return App.extrato.lerLinhas(arq).then(function (L) {
        const t = L.map(function (l) { return l.cels.map(function (c) { return c.t; }).join(' '); }).join('\n');
        if (!t.trim()) throw new Error('o PDF é só imagem; tire uma foto da nota');
        return t;
      });
    }
    if (/^image\//i.test(arq.type || '') && App.ocr) {
      return App.ocr.lerTexto(arq, function (m) {
        if (m.status === 'recognizing text') msg('Lendo a nota… ' + Math.round((m.progress || 0) * 100) + '%');
        else if (/load|initializ/i.test(m.status || '')) msg('Preparando o leitor…');
      });
    }
    return Promise.reject(new Error('formato não suportado'));
  }
  App.reembolsos = { lerTextoArquivo: lerTextoArquivo };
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
    if (bloqueado()) { App.acts.reembDesbloquear(); return; }
    // os reembolsos vão cifrados para o Gist: sem a chave das notas neste aparelho, pede a senha (ou ativa) antes
    if (App.notas && !App.notas.chaveDisponivel()) { App.notas.garantirChave().then(function (kk) { if (kk) App.acts.novoReemb(); }); return; }
    App.modal({
      titulo: 'Novo reembolso · ' + FC.nomeMesCurto(k),
      corpo: '<label class="campo"><span>Nota fiscal (PDF ou foto)</span><input type="file" name="arqNf" accept="application/pdf,.pdf,image/*"></label>' +
        '<div id="nfSt" class="ocr-status" hidden></div><div class="chips" id="nfVals"></div>' +
        App.campo('Consulta ou para quem', 'nome', '', 'autofocus placeholder="Ex.: Pediatra Davi"') +
        '<div class="form-linha">' + App.campoValor('Valor pago', 'valor', '') +
        '<label class="campo"><span>Data do pagamento</span><input type="date" name="pagoEm" value="' + App.esc(dataPadrao(k)) + '"></label></div>',
      aoAbrir: function (f) {
        const inp = f.querySelector('[name=arqNf]'), st = f.querySelector('#nfSt'), vals = f.querySelector('#nfVals');
        const val = f.querySelector('[name=valor]'), dt = f.querySelector('[name=pagoEm]');
        // o que o usuário digitar não é sobrescrito pela leitura da nota
        dt.dataset.auto = '1';
        val.addEventListener('input', function () { delete val.dataset.auto; });
        dt.addEventListener('input', function () { delete dt.dataset.auto; });
        inp.onchange = function () {
          const a = inp.files[0]; if (!a) return;
          st.hidden = false; st.className = 'ocr-status'; st.textContent = 'Lendo a nota…'; vals.innerHTML = '';
          lerTextoArquivo(a, function (t) { st.textContent = t; }).then(function (txt) {
            const r = FC.lerNotaFiscal(txt, App.hojeISO());
            if (r.valor != null && (!val.value.trim() || val.dataset.auto)) { val.value = App.num(r.valor); val.dataset.auto = '1'; }
            if (r.data && (!dt.value || dt.dataset.auto)) { dt.value = r.data; dt.dataset.auto = '1'; }
            if (r.valores.length > 1) {
              vals.innerHTML = r.valores.map(function (v) { return '<button type="button" class="chip' + (v === r.valor ? ' ativo' : '') + '" data-v="' + App.esc(v) + '">' + App.fmt(v) + '</button>'; }).join('');
              vals.onclick = function (ev) {
                const b = ev.target.closest('[data-v]'); if (!b) return; ev.preventDefault();
                val.value = App.num(+b.dataset.v); delete val.dataset.auto;
                vals.querySelectorAll('.chip').forEach(function (x) { x.classList.toggle('ativo', x === b); });
              };
            }
            st.className = 'ocr-status ' + (r.valor != null ? 'ok' : 'aviso');
            st.textContent = r.valor != null ? '✓ Lido da nota: confira o valor' + (r.data ? ' e a data' : '') : 'Não achei o valor na nota: digite abaixo';
          }).catch(function (e) { st.className = 'ocr-status aviso'; st.textContent = 'Não consegui ler a nota (' + e.message + '): digite abaixo'; });
        };
      },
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
      passo(r.recebidoEm && !(Number(r.valorRecebido) > 0) ? 'Não reembolsado' : 'Recebido', !!r.recebidoEm, r.recebidoEm ? App.dataCurta(r.recebidoEm) + (f > 0.004 && r.valorRecebido > 0 ? ' · ' + App.fmt(r.valorRecebido) : '') : '—') + '</div>';
    if (App.notas) corpo += '<div class="linha-btns notas-conta">' + App.notas.botaoHTML('reembolso', r.id, null, r.notas, true) +
      (r.solicitadoEm || (r.comprov || []).length ? App.notas.botaoHTML('reembComp', r.id, null, r.comprov, true) : '') + '</div>';
    const editar = { txt: '✎ Editar', cls: 'peq', esq: true, acao: function () { setTimeout(function () { editarReemb(r); }, 30); } };
    let botoes;
    if (App.leitura) botoes = [{ txt: 'Fechar', cls: 'pri grande', principal: true }];
    else if (e === 'pendente') {
      corpo += '<div class="form-linha" style="margin-top:12px"><label class="campo"><span>Data da solicitação</span><input type="date" name="solEm" value="' + App.esc(App.hojeISO()) + '"></label>' +
        '<label class="campo"><span>Print do reembolso (opcional)</span><input type="file" name="arqPrint" accept="image/*,application/pdf,.pdf"></label></div>';
      botoes = [editar, { txt: 'Fechar', cls: 'grande' }, { txt: '📨 Solicitei o reembolso', cls: 'pri grande', principal: true, acao: function (d, fm) {
        const arq = fm.querySelector('[name=arqPrint]').files[0];
        App.mudar(function () { r.solicitadoEm = ISO.test(d.solEm || '') ? d.solEm : App.hojeISO(); r.comprov = r.comprov || []; });
        App.toast(r.nome + ': solicitado');
        enviarAnexo('reembComp', r, arq);
      } }];
    } else if (e === 'solicitado') {
      corpo += '<p class="conf-pergunta">O reembolso caiu na conta?</p>' +
        '<div class="seg" id="segRec"><button type="button" class="ativo" data-t="total">Caiu o total</button><button type="button" data-t="parcial">Caiu só uma parte</button><button type="button" data-t="nada">Não foi reembolsado</button></div><input type="hidden" name="tipoRec" value="total">' +
        '<div class="form-linha" style="margin-top:10px"><label class="campo"><span>Data em que caiu</span><input type="date" name="recEm" value="' + App.esc(App.hojeISO()) + '"></label>' +
        '<div id="boxRec" hidden>' + App.campoValor('Valor que caiu', 'valorRec', r.valor) + '</div></div>';
      botoes = [editar, { txt: 'Desfazer solicitação', cls: 'perigo grande', acao: function () { App.mudar(function () { delete r.solicitadoEm; }); App.toast(r.nome + ' voltou para A solicitar'); } },
        { txt: '✓ Confirmar reembolso', cls: 'ok grande', principal: true, acao: function (d) {
          let v = r.valor;
          if (d.tipoRec === 'parcial') { v = App.lerValor(d.valorRec, 'valor que caiu'); if (v == null) return false; if (v < 0) { App.toast('Valor inválido'); return false; } }
          if (d.tipoRec === 'nada') v = 0;
          App.mudar(function () { r.recebidoEm = ISO.test(d.recEm || '') ? d.recEm : App.hojeISO(); r.valorRecebido = v; });
          App.toast(v > 0 ? r.nome + ': reembolso de ' + App.fmt(v) + ' confirmado' : r.nome + ': marcado como não reembolsado');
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
            // só exclui depois que o GitHub confirmar a exclusão de todos os anexos (AIS-FC-08)
            const anexos = (r.notas || []).concat(r.comprov || []);
            (App.notas && anexos.length ? App.notas.apagarAnexos(anexos) : Promise.resolve([])).then(function (falhas) {
              if (falhas.length) {
                const ids = falhas.map(function (m) { return m.id; });
                App.mudar(function () {
                  (r.notas || []).concat(r.comprov || []).forEach(function (m) { if (ids.indexOf(m.id) >= 0) m.removerPendente = true; });
                  // os que já foram apagados no GitHub saem da lista
                  r.notas = (r.notas || []).filter(function (m) { return ids.indexOf(m.id) >= 0; });
                  r.comprov = (r.comprov || []).filter(function (m) { return ids.indexOf(m.id) >= 0; });
                });
                App.toast('Não consegui apagar ' + falhas.length + ' anexo(s) no GitHub. O reembolso continua; tente de novo com internet.');
                return;
              }
              App.mudar(function (S) { S.reembolsos = lista().filter(function (x) { return x !== r; }); });
              App.toast('Reembolso excluído');
            });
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
