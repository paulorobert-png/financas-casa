/* Finanças Casa — lê foto ou print de gasto no próprio aparelho (Tesseract.js) e preenche o "Novo gasto".
   A imagem não sai do aparelho. O leitor e o idioma vêm do próprio site (vendor/, versões em vendor/VERSOES.md). */
(function () {
  'use strict';
  const FC = window.FC, App = window.App;
  // tudo do próprio site (vendor/), nada de CDN (AIS-FC-06)
  const BASE = new URL('vendor/', document.baseURI).href;
  const LIB = BASE + 'tesseract/tesseract.min.js';
  let carregando = null, worker = null, progresso = function () {};

  function carregar() {
    if (worker) return Promise.resolve(worker);
    if (carregando) return carregando;
    carregando = new Promise(function (ok, erro) {
      const s = document.createElement('script');
      s.src = LIB; s.async = true;
      s.onload = function () { ok(); };
      s.onerror = function () { erro(new Error('leitor indisponível')); };
      document.head.appendChild(s);
    }).then(function () {
      return window.Tesseract.createWorker('por', 1, {
        workerPath: BASE + 'tesseract/worker.min.js', corePath: BASE + 'tesseract-core/', langPath: BASE + 'tessdata/',
        workerBlobURL: false, gzip: true, logger: function (m) { progresso(m); }
      });
    }).then(function (w) { worker = w; return w; })
      .catch(function (e) { carregando = null; throw e; });
    return carregando;
  }

  // reduz e clareia a imagem antes de ler (prints grandes ficam lentos; contraste ajuda o OCR)
  function preparar(arquivo) {
    return new Promise(function (ok, erro) {
      const url = URL.createObjectURL(arquivo), img = new Image();
      img.onload = function () {
        const max = 2000, esc = Math.min(1, max / Math.max(img.width, img.height));
        const c = document.createElement('canvas');
        c.width = Math.round(img.width * esc); c.height = Math.round(img.height * esc);
        const ctx = c.getContext('2d');
        ctx.filter = 'grayscale(1) contrast(1.35)';
        ctx.drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url);
        ok(c);
      };
      img.onerror = function () { URL.revokeObjectURL(url); erro(new Error('imagem inválida')); };
      img.src = url;
    });
  }

  App.ocr = {
    // lê a imagem e devolve o texto
    lerTexto: function (arquivo, aoProgresso) {
      progresso = aoProgresso || function () {};
      return Promise.all([carregar(), preparar(arquivo)]).then(function (r) {
        return r[0].recognize(r[1]).then(function (res) { return res.data.text || ''; });
      });
    },
    // fluxo completo dentro da janela "Novo gasto": lê, interpreta e preenche
    processar: function (arquivo, form) {
      const st = form.querySelector('#lcOcr'), vals = form.querySelector('#lcVals'), prev = form.querySelector('#lcPrev');
      if (!st) return Promise.resolve(null);
      st.hidden = false; st.className = 'ocr-status'; st.textContent = 'Lendo a imagem…';
      vals.innerHTML = '';
      if (prev) { prev.src = URL.createObjectURL(arquivo); prev.hidden = false; }
      const btn = form.querySelector('#lcFoto'); if (btn) btn.disabled = true;
      return App.ocr.lerTexto(arquivo, function (m) {
        if (m.status === 'recognizing text') st.textContent = 'Lendo a imagem… ' + Math.round((m.progress || 0) * 100) + '%';
        else if (/load|initializ/i.test(m.status || '')) st.textContent = 'Preparando o leitor…';
      }).then(function (texto) {
        const S = App.S;
        const r = FC.lerGasto(texto, S.cartoes.filter(function (c) { return FC.noIntervalo(App.cur, c.inicio, c.fim); }), S.categorias);
        if (r.valor != null) { form.valor.value = App.num(r.valor); form.valor.dispatchEvent(new Event('input')); }
        if (r.desc) form.desc.value = r.desc;
        if (r.data && form.data) form.data.value = r.data;
        if (r.cartaoId) { const b = form.querySelector('#lcCartoes [data-c="' + App.esc(r.cartaoId) + '"]'); if (b) b.click(); }
        if (r.cat) { const b = form.querySelector('#lcCats [data-cat="' + r.cat.replace(/"/g, '') + '"]'); if (b) b.click(); }
        // mais de um valor na imagem: deixa escolher com um toque
        if (r.valores.length > 1) {
          vals.innerHTML = r.valores.map(function (v) { return '<button type="button" class="chip' + (v === r.valor ? ' ativo' : '') + '" data-v="' + App.esc(v) + '">' + App.fmt(v) + '</button>'; }).join('');
          vals.onclick = function (ev) {
            const b = ev.target.closest('[data-v]'); if (!b) return; ev.preventDefault();
            form.valor.value = App.num(+b.dataset.v);
            vals.querySelectorAll('.chip').forEach(function (x) { x.classList.toggle('ativo', x === b); });
          };
        }
        st.className = 'ocr-status ' + (r.valor != null ? 'ok' : 'aviso');
        st.textContent = r.valor != null ? '✓ Lido: confira e toque em Adicionar' : 'Não achei o valor: digite abaixo';
        return r;
      }).catch(function (e) {
        st.className = 'ocr-status aviso'; st.textContent = 'Não consegui ler (' + e.message + ')';
        return null;
      }).then(function (r) { if (btn) btn.disabled = false; return r; });
    }
  };

  // botão "📷 Foto ou print" (computador e celular): abre o Novo gasto já pedindo a imagem
  App.acts.gastoFoto = function () { App.ui.abrirFoto = true; App.acts.novoLancamento(); };
})();
