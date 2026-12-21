/* Finanças Casa — confere a fatura do app com o PDF do banco.
   O PDF é lido no próprio aparelho (pdf.js); só o programa de leitura é baixado. */
(function () {
  'use strict';
  const FC = window.FC, App = window.App;
  const BASE = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/';
  const TITULO = 'Conferir com o PDF do banco';
  let carregando = null, ult = null; // ult = { cartaoId, k, lido, nomeArq }

  function carregar() {
    if (carregando) return carregando;
    carregando = new Promise(function (ok, erro) {
      if (window.pdfjsLib) return ok();
      const s = document.createElement('script');
      s.src = BASE + 'pdf.min.js'; s.async = true;
      s.onload = function () { ok(); };
      s.onerror = function () { erro(new Error('sem internet para baixar o leitor de PDF')); };
      document.head.appendChild(s);
    }).then(function () {
      // o worker vem do CDN e roda como blob do próprio site (worker de outro domínio é bloqueado)
      return fetch(BASE + 'pdf.worker.min.js').then(function (r) { if (!r.ok) throw new Error('leitor de PDF indisponível'); return r.text(); });
    }).then(function (t) {
      window.pdfjsLib.GlobalWorkerOptions.workerSrc = URL.createObjectURL(new Blob([t], { type: 'text/javascript' }));
      return window.pdfjsLib;
    }).catch(function (e) { carregando = null; throw e; });
    return carregando;
  }

  // Linhas do PDF de cima para baixo: [{ cels: [{ x, t }] }]. Pedaços de texto colados viram uma célula só.
  function lerLinhas(arquivo) {
    return Promise.all([carregar(), arquivo.arrayBuffer()]).then(function (r) {
      return r[0].getDocument({ data: new Uint8Array(r[1]) }).promise;
    }).then(function (pdf) {
      const pags = [];
      for (let i = 1; i <= pdf.numPages; i++) pags.push(pdf.getPage(i).then(function (p) { return p.getTextContent(); }));
      return Promise.all(pags);
    }).then(function (conts) {
      const out = [];
      conts.forEach(function (tc) {
        const linhas = [];
        tc.items.forEach(function (it) {
          if (!it.str || !it.str.trim()) return;
          const x = it.transform[4], y = it.transform[5];
          let l = linhas.find(function (q) { return Math.abs(q.y - y) <= 2; });
          if (!l) { l = { y: y, its: [] }; linhas.push(l); }
          l.its.push({ x: x, w: it.width || 0, t: it.str });
        });
        linhas.sort(function (a, b) { return b.y - a.y; });
        linhas.forEach(function (l) {
          l.its.sort(function (a, b) { return a.x - b.x; });
          const cels = [];
          l.its.forEach(function (it) {
            const ant = cels[cels.length - 1];
            if (ant && it.x - ant.fim < 4) { ant.t += (it.x - ant.fim > 0.8 ? ' ' : '') + it.t; ant.fim = Math.max(ant.fim, it.x + it.w); }
            else cels.push({ x: it.x, fim: it.x + it.w, t: it.t });
          });
          out.push({ cels: cels.map(function (c) { return { x: c.x, t: c.t.replace(/\s+/g, ' ').trim() }; }).filter(function (c) { return c.t; }) });
        });
      });
      return out;
    });
  }

  const semAc = function (s) { return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(); };
  function cartoesOp(k) { return App.S.cartoes.filter(function (c) { return FC.noIntervalo(k, c.inicio, c.fim) || c.id === App.ui.cartao; }); }
  // o cabeçalho do PDF cita um cartão só? (ex.: "AMAZON MASTERCARD")
  function cartaoDoCabecalho(cab, k) {
    const t = semAc(cab);
    const lst = cartoesOp(k).filter(function (c) { const n = semAc(c.nome).replace(/^cartao\s+/, '').trim(); return n.length >= 3 && t.indexOf(n) >= 0; });
    return lst.length === 1 ? lst[0].id : null;
  }
  function seletores(cartaoId, k) {
    const ks = [FC.addMes(k, -1), k, FC.addMes(k, 1)];
    return '<div class="form-linha"><label class="campo"><span>Cartão</span><select name="cartaoId">' + cartoesOp(k).map(function (c) {
      return '<option value="' + c.id + '"' + (c.id === cartaoId ? ' selected' : '') + '>' + App.esc(c.nome) + '</option>'; }).join('') + '</select></label>' +
      '<label class="campo"><span>Gastos de</span><select name="mesK">' + ks.map(function (x) {
        return '<option value="' + x + '"' + (x === k ? ' selected' : '') + '>' + FC.nomeMes(x) + '</option>'; }).join('') + '</select></label></div>';
  }
  function ligarSeletores(f, aoMudar) {
    f.querySelector('[name=cartaoId]').onchange = function (ev) { aoMudar(ev.target.value, f.querySelector('[name=mesK]').value); };
    f.querySelector('[name=mesK]').onchange = function (ev) { aoMudar(f.querySelector('[name=cartaoId]').value, ev.target.value); };
  }

  App.acts.conferirPdf = function () {
    const k = App.cur;
    if (!cartoesOp(k).length) { App.toast('Nenhum cartão neste mês'); return; }
    let cid = App.ui.cartao, kk = k;
    App.modal({
      titulo: TITULO, largo: true,
      corpo: seletores(cid, kk) +
        '<input type="file" id="pdfArq" accept="application/pdf,.pdf" hidden>' +
        '<div class="linha-btns" style="margin-top:10px"><button type="button" class="btn pri" id="pdfEsc">🧾 Escolher o PDF da fatura</button></div>' +
        '<div id="pdfSt" class="ocr-status" hidden></div>',
      aoAbrir: function (f) {
        ligarSeletores(f, function (c, x) { cid = c; kk = x; });
        const arq = f.querySelector('#pdfArq'), st = f.querySelector('#pdfSt'), btn = f.querySelector('#pdfEsc');
        btn.onclick = function (ev) { ev.preventDefault(); arq.value = ''; arq.click(); };
        arq.onchange = function () {
          const a = arq.files[0]; if (!a) return;
          st.hidden = false; st.className = 'ocr-status'; st.textContent = 'Lendo o PDF…'; btn.disabled = true;
          lerLinhas(a).then(function (linhas) {
            const lido = FC.lerExtrato(linhas, App.hojeISO());
            if (!lido.itens.length) { st.className = 'ocr-status aviso'; st.textContent = 'Não achei compras neste PDF'; btn.disabled = false; return; }
            App.extrato.mostrar(lido, cartaoDoCabecalho(lido.cabecalho, kk) || cid, kk);
          }).catch(function (e) { st.className = 'ocr-status aviso'; st.textContent = 'Não consegui ler o PDF (' + e.message + ')'; btn.disabled = false; });
        };
      },
      botoes: [{ txt: 'Fechar', principal: true }]
    });
  };

  function tagParc(x) { return x.t > 1 ? '<span class="tag or">' + x.n + '/' + x.t + '</span>' : (x.fixo ? '<span class="tag blue">📌 fixa</span>' : ''); }
  function linhaHTML(x, valor, botao) {
    return '<div class="item sem-data"><div style="min-width:0"><div class="nome">' + App.esc(x.desc) + '</div>' +
      (tagParc(x) ? '<div class="sub">' + tagParc(x) + '</div>' : '') + '</div>' +
      '<div class="valor">' + App.fmt(valor) + App.quandoHTML(App.dataCurta(x.data)) + '</div>' + (botao || '<span></span>') + '</div>';
  }
  function compraDoBanco(b) {
    const S = App.S, desc = FC.normNome(b.desc) || 'COMPRA';
    const cat = FC.sugerirCategoria(b.desc, S.categorias) || (S.categorias.indexOf('OUTROS') >= 0 ? 'OUTROS' : S.categorias[0]);
    const c = { id: FC.uid(), cartaoId: ult.cartaoId, desc: desc, cat: cat, valor: FC.r2(b.valor), inicio: ult.k, pIni: b.t > 1 ? b.n : 1, pTotal: b.t > 1 ? b.t : 1 };
    if (b.data) c.data = b.data;
    return c;
  }

  // Tela do resultado: o que bate, o que falta no app e o que sobra no app
  App.extrato = {
    lerLinhas: lerLinhas,
    mostrar: function (lido, cartaoId, k) {
      if (lido) ult = { lido: lido, cartaoId: cartaoId, k: k };
      if (!ult) return;
      const S = App.S, r = FC.conferirExtrato(S, ult.cartaoId, ult.k, ult.lido.itens);
      const cart = FC.acharCartao(S, ult.cartaoId), m = S.meses[ult.k];
      const ct = m ? m.contas.find(function (x) { return x.tipo === 'cartao' && x.refId === ult.cartaoId; }) : null;
      const dif = FC.r2(r.totalApp - r.totalBanco), edita = !App.leitura;
      let h = seletores(ult.cartaoId, ult.k) +
        '<div class="conf-ext"><div><small>Banco</small><b class="mono">' + App.fmt(r.totalBanco) + '</b><span>' + ult.lido.itens.length + ' compras</span></div>' +
        '<div><small>App · ' + App.esc(cart ? cart.nome : '') + ' ' + FC.nomeMesCurto(ult.k) + '</small><b class="mono">' + App.fmt(r.totalApp) + '</b><span>' + r.nApp + ' lançamentos</span></div>' +
        '<div class="' + (dif ? 'ruim' : 'bom') + '"><small>Diferença</small><b class="mono">' + (dif ? App.fmt(dif) : '✓ bate') + '</b><span>' + r.batem.length + ' iguais</span></div></div>';
      if (ult.lido.total != null && FC.r2(ult.lido.total) !== r.totalBanco) h += '<p class="nota">O total do PDF é ' + App.fmt(ult.lido.total) + '.</p>';
      if (ct && ct.ajuste) h += '<p class="nota">No app esta fatura também tem ' + App.fmt(ct.ajuste) + ' sem detalhe (fora da comparação).</p>';
      if (ult.lido.pagamentos.length) h += '<p class="nota">Fora da conta: ' + ult.lido.pagamentos.map(function (p) { return App.esc(p.desc) + ' ' + App.fmt(p.valor); }).join(' · ') + '</p>';
      h += '<div class="secao-tit">Faltam no app (' + r.faltam.length + ')<span class="dir">' +
        (edita && r.faltam.length > 1 ? '<button type="button" class="btn ok" data-todos="1">+ Lançar todos</button>' : '') + '</span></div>' +
        '<div class="lista">' + (r.faltam.map(function (b, i) { return linhaHTML(b, b.valor, edita ? '<button type="button" class="btn ok" data-lancar="' + i + '">+ Lançar</button>' : ''); }).join('') || '<div class="vazio">Nada faltando ✓</div>') + '</div>' +
        '<div class="secao-tit">Sobram no app (' + r.sobram.length + ')</div>' +
        '<div class="lista">' + (r.sobram.map(function (a) {
          return linhaHTML(Object.assign({}, a, { desc: a.desc + (a.dup ? ' · duplicado?' : '') }), a.v, edita ? '<button type="button" class="btn perigo" data-apagar="' + a.id + '">Apagar</button>' : '');
        }).join('') || '<div class="vazio">Nada sobrando ✓</div>') + '</div>' +
        '<details class="conf-batem"><summary>Iguais nos dois (' + r.batem.length + ')</summary><div class="lista">' +
        r.batem.map(function (b) { return linhaHTML(b, b.valor); }).join('') + '</div></details>';
      App.modal({
        titulo: TITULO, largo: true, corpo: h,
        aoAbrir: function (f) {
          ligarSeletores(f, function (c, x) { ult.cartaoId = c; ult.k = x; App.extrato.mostrar(); });
          const lancar = function (lst) {
            const novas = lst.map(compraDoBanco);
            App.mudar(function (S2) { novas.forEach(function (c) { S2.compras.push(c); }); });
            App.toast(novas.length === 1 ? novas[0].desc + ' lançado' : novas.length + ' compras lançadas');
            App.extrato.mostrar();
          };
          f.querySelectorAll('[data-lancar]').forEach(function (b) { b.onclick = function (ev) { ev.preventDefault(); lancar([r.faltam[+b.dataset.lancar]]); }; });
          const tb = f.querySelector('[data-todos]'); if (tb) tb.onclick = function (ev) { ev.preventDefault(); lancar(r.faltam); };
          // apagar pede um segundo toque
          f.querySelectorAll('[data-apagar]').forEach(function (b) {
            b.onclick = function (ev) {
              ev.preventDefault();
              const c = App.S.compras.find(function (x) { return x.id === b.dataset.apagar; }); if (!c) return;
              if (!b.dataset.conf) { b.dataset.conf = '1'; b.textContent = (c.pTotal > 1 && !c.soMes ? 'Apagar as ' + c.pTotal + ' parcelas?' : 'Tocar de novo'); return; }
              App.mudar(function (S2) { S2.compras = S2.compras.filter(function (x) { return x !== c; }); });
              App.toast(c.desc + ' apagado');
              App.extrato.mostrar();
            };
          });
        },
        botoes: [{ txt: 'Fechar', principal: true }]
      });
    }
  };
})();
