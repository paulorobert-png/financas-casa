/* Finanças Casa — base da interface + aba Mês */
(function () {
  'use strict';
  const FC = window.FC;
  const CHAVE = 'financasCasa.v3';
  const CHAVE_ANT = 'financasCasa.v2';
  const CHAVE_UI = 'financasCasa.ui';

  const App = window.App = { S: null, cur: FC.hojeKey(), tab: 'mes', ui: {}, views: {}, acts: {}, chg: {} };

  // ---------- helpers ----------
  const BRL = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
  App.fmt = function (v) { return BRL.format(Number(v) || 0); };
  App.num = function (v) { return (Number(v) || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); };
  App.esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  App.$ = function (s, el) { return (el || document).querySelector(s); };
  App.hojeISO = function () { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
  App.dataBR = function (iso) { if (!iso) return ''; const p = iso.split('-'); return p[2] + '/' + p[1]; };
  App.dataCurta = function (iso) { if (!/^\d{4}-\d{2}-\d{2}/.test(iso || '')) return ''; const p = iso.split('-'); return p[2].slice(0, 2) + '/' + p[1] + '/' + p[0].slice(2); };
  App.quandoHTML = function (txt) { return txt ? '<small class="quando">' + App.esc(txt) + '</small>' : ''; };
  App.textoPago = function (ct) { return 'pago' + (ct.pagoEm ? ' ' + App.dataBR(ct.pagoEm) : '') + (ct.pagoBanco ? ' · ' + ct.pagoBanco : ''); };
  // bancos já usados nos pagamentos (mais usados primeiro) + os comuns
  App.bancosUsados = function () {
    const n = {};
    Object.keys(App.S.meses).forEach(function (k) { App.S.meses[k].contas.forEach(function (c) { if (c.pagoBanco) n[c.pagoBanco] = (n[c.pagoBanco] || 0) + 1; }); });
    const usados = Object.keys(n).sort(function (a, b) { return n[b] - n[a]; });
    const vistos = {};
    return usados.concat(['Nubank', 'Bradesco', 'Santander', 'Itaú', 'Inter', 'C6', 'Caixa', 'Dinheiro']).filter(function (b) { const s = b.toLowerCase(); if (vistos[s]) return false; vistos[s] = 1; return true; }).slice(0, 10);
  };
  App.camposPagamentoHTML = function (data, banco) {
    return '<div class="pag-campos"><div class="form-linha"><label class="campo"><span>Data do pagamento</span><input type="date" name="pagoEm" value="' + App.esc(data || App.hojeISO()) + '"></label>' +
      '<label class="campo"><span>Banco</span><input name="banco" value="' + App.esc(banco || '') + '" placeholder="Ex.: Nubank" autocomplete="off"></label></div>' +
      '<div class="chips rolar pag-bancos">' + App.bancosUsados().map(function (b) { return '<button type="button" class="chip' + (b === banco ? ' ativo' : '') + '" data-banco="' + App.esc(b) + '">' + App.esc(b) + '</button>'; }).join('') + '</div></div>';
  };
  App.ligarPagamento = function (f) {
    const box = f.querySelector('.pag-bancos'), inp = f.querySelector('[name=banco]'); if (!box || !inp) return;
    box.onclick = function (ev) { const b = ev.target.closest('[data-banco]'); if (!b) return; ev.preventDefault(); inp.value = b.dataset.banco; box.querySelectorAll('.chip').forEach(function (x) { x.classList.toggle('ativo', x === b); }); };
    inp.oninput = function () { box.querySelectorAll('.chip').forEach(function (x) { x.classList.toggle('ativo', x.dataset.banco === inp.value.trim()); }); };
  };
  App.classeSinal = function (v) { return v < 0 ? 'neg' : v > 0 ? 'pos' : ''; };
  App.mes = function () { return FC.garantirMes(App.S, App.cur); };
  // Cartões: o mês de gasto é o mês de hoje (o fechamento de cada fatura não é conhecido).
  // A fatura que vence agora é a dos gastos de vencOffset meses atrás (contas do mês M vencem em M+1).
  App.mesGasto = function () { return FC.hojeKey(); };
  App.mesPagando = function () { return FC.addMes(FC.hojeKey(), -((App.S && App.S.vencOffset) || 0)); };
  // Troca de aba mantendo o mês escolhido (pedido do roobertt, 23/12/2026).
  // Só muda o mês quando a ação pede um mês certo (k), ex.: "Ver fatura" ou ir até uma compra do Dash.
  App.trocarAba = function (para, k) {
    if (k) App.cur = k;
    App.tab = para; App.render(); window.scrollTo(0, 0);
  };

  // ---------- persistência ----------
  const CHAVE_MODO = 'financasCasa.modo';
  // Modo visualização (senha de leitura): vê tudo, não altera nada
  App.leitura = false;
  App.definirLeitura = function (sim) {
    App.leitura = !!sim;
    document.body.classList.toggle('leitura', App.leitura);
    if (App.apagando) return; try { if (sim) localStorage.setItem(CHAVE_MODO, 'leitura'); else localStorage.removeItem(CHAVE_MODO); } catch (e) { /* sem espaço */ }
  };
  App.carregar = function () {
    try { if (localStorage.getItem(CHAVE_MODO) === 'leitura') App.definirLeitura(true); } catch (e) { /* ignore */ }
    let S = null;
    try { S = JSON.parse(localStorage.getItem(CHAVE) || 'null'); } catch (e) { S = null; }
    App.S = S ? FC.normalizarEstado(S) : null;
    try { App.ui = JSON.parse(localStorage.getItem(CHAVE_UI) || '{}') || {}; } catch (e) { App.ui = {}; }
    if (App.ui.cur) App.cur = App.ui.cur;
    if (App.ui.tab) App.tab = App.ui.tab;
  };
  App.salvarUI = function () {
    if (App.apagando || !App.S) return; // sem estado (tela inicial / após apagar) não grava nada
    App.ui.cur = App.cur; App.ui.tab = App.tab;
    try { localStorage.setItem(CHAVE_UI, JSON.stringify(App.ui)); } catch (e) { /* sem espaço */ }
  };
  // Grava o estado; tocar=true marca alteração do usuário (dispara sincronização)
  App.salvar = function (tocar) {
    if (!App.S || App.apagando) return;
    if (tocar !== false) App.S.atualizadoEm = Date.now();
    try { localStorage.setItem(CHAVE, JSON.stringify(App.S)); }
    catch (e) { App.toast('Não consegui salvar no aparelho: ' + e.message); }
    if (tocar !== false && window.Sync) window.Sync.agendar();
  };
  // motivo: texto para o histórico. Mantém o histórico anterior quando o estado novo não traz o seu.
  App.substituirEstado = function (S, tocar, motivo) {
    const logAnt = App.S && App.S.log ? App.S.log : [];
    App.S = FC.normalizarEstado(S);
    if (motivo) {
      if (!App.S.log.length && logAnt.length) App.S.log = logAnt;
      App.registrar('sistema', motivo);
    }
    App.salvar(tocar);
    App.render();
  };
  // Histórico de alterações: nunca é apagado, vai junto no backup e na sincronização.
  App.registrar = function (tipo, txt, k) {
    if (!App.S) return;
    App.S.log.push({ t: Date.now(), tipo: tipo, txt: txt, k: k || null });
  };
  function copiaSemLog(S) {
    const lg = S.log; S.log = [];
    try { return JSON.parse(JSON.stringify(S)); } finally { S.log = lg; }
  }
  // Executa uma alteração, registra o que mudou, salva e redesenha
  App.mudar = function (fn) {
    if (App.leitura) { App.toast('Somente visualização'); return; }
    let antes = null;
    try { antes = copiaSemLog(App.S); } catch (e) { antes = null; }
    fn(App.S);
    if (antes) {
      try {
        const t = Date.now();
        FC.diffEstado(antes, App.S).forEach(function (d) { const e = { t: t, tipo: d.tipo, txt: d.txt, k: d.k }; if (d.r) e.r = 1; App.S.log.push(e); });
      } catch (e) { /* o registro nunca impede a alteração */ }
    }
    App.salvar(); App.render();
  };

  // ---------- toast ----------
  let toastT = null;
  App.toast = function (msg, acao) {
    const t = App.$('#toast');
    t.innerHTML = '<span>' + App.esc(msg) + '</span>' + (acao ? '<button type="button" id="toastBtn">' + App.esc(acao.txt) + '</button>' : '');
    t.hidden = false;
    if (acao) App.$('#toastBtn').onclick = function () { t.hidden = true; acao.fn(); };
    clearTimeout(toastT); toastT = setTimeout(function () { t.hidden = true; }, acao ? 6000 : 2600);
  };

  // ---------- modal ----------
  // opts: { titulo, corpo (html), botoes: [{txt, cls, acao(dados, form) -> false mantém aberto, esq:true}] , aoAbrir(form) }
  App.modal = function (opts) {
    const fundo = App.$('#modalFundo'), form = App.$('#modal');
    if (fundo.hidden) origemModal = document.activeElement && document.activeElement !== document.body ? document.activeElement : null;
    const bt = opts.botoes || [{ txt: 'Fechar' }];
    const esq = bt.filter(function (b) { return b.esq; }), dir = bt.filter(function (b) { return !b.esq; });
    function htmlBtn(b) { return '<button type="' + (b.principal ? 'submit' : 'button') + '" class="btn ' + (b.cls || '') + '" data-mi="' + App.esc(bt.indexOf(b)) + '">' + App.esc(b.txt) + '</button>'; }
    guardarRolModal();
    form.dataset.titulo = opts.titulo || '';
    form.classList.toggle('largo', !!opts.largo);
    form.classList.toggle('folha-conta', !!opts.folha);
    form.innerHTML = '<h2 id="modalTit">' + App.esc(opts.titulo || '') + '</h2>' + (opts.corpo || '') +
      '<div class="rodape"><div class="esq">' + esq.map(htmlBtn).join('') + '</div>' + dir.map(htmlBtn).join('') + '</div>';
    fundo.hidden = false;
    document.body.classList.add('com-modal');
    function dados() {
      const o = {};
      form.querySelectorAll('[name]').forEach(function (el) {
        if (el.type === 'checkbox') o[el.name] = el.checked;
        else if (el.type === 'radio') { if (el.checked) o[el.name] = el.value; }
        else o[el.name] = el.value;
      });
      return o;
    }
    function rodar(b) {
      if (!b) return;
      if (b.acao) { const r = b.acao(dados(), form); if (r === false) return; }
      App.fecharModal();
    }
    form.onclick = function (ev) {
      const el = ev.target.closest('[data-mi]');
      if (el && el.type !== 'submit') { ev.preventDefault(); rodar(bt[+el.dataset.mi]); }
    };
    form.onsubmit = function (ev) { ev.preventDefault(); rodar(bt.find(function (b) { return b.principal; })); };
    fundo.onclick = function (ev) { if (ev.target === fundo) App.fecharModal(); };
    if (opts.aoAbrir) opts.aoAbrir(form);
    // reabriu a mesma janela (ex.: voltar para o histórico de faturas): volta a lista para onde estava
    const rol = rolModal[form.dataset.titulo];
    if (rol && App.voltarRolagem) { App.voltarRolagem(form, rol.lst); form.scrollTop = rol.y; }
    const foco = form.querySelector('[autofocus]');
    if (foco && window.matchMedia('(min-width: 721px)').matches) setTimeout(function () { foco.focus(); if (foco.select) foco.select(); }, 30);
    else form.focus({ preventScroll: true }); // leitor de tela entra na janela (sem abrir teclado no celular)
  };
  // ---------- acessibilidade (AIS-FC-11) ----------
  // Quem abriu a janela recebe o foco de volta quando ela fecha.
  let origemModal = null;
  const FOCAVEIS = 'button:not([disabled]), [href], input:not([disabled]):not([type=hidden]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
  // Elementos clicáveis que não são botão de verdade ganham papel de botão, foco e teclado (Enter/Espaço).
  const CLICAVEIS = '[data-act]:not(button):not(a):not(input):not(select):not(textarea):not(label), tr[data-fat], #zoomLado tbody tr, .cat-lista .item[data-ir]';
  App.acessivel = function (raiz) {
    (raiz || document).querySelectorAll(CLICAVEIS).forEach(function (el) {
      if (!el.hasAttribute('role')) el.setAttribute('role', 'button');
      if (!el.hasAttribute('tabindex')) el.tabIndex = 0;
    });
  };
  let pendAcess = false;
  new MutationObserver(function () {
    if (pendAcess) return; pendAcess = true;
    Promise.resolve().then(function () { pendAcess = false; App.acessivel(document.body); });
  }).observe(document.body, { childList: true, subtree: true });
  document.addEventListener('keydown', function (ev) {
    const el = ev.target;
    if ((ev.key === 'Enter' || ev.key === ' ') && el && el.getAttribute && el.getAttribute('role') === 'button' && !/^(BUTTON|A|INPUT|SELECT|TEXTAREA)$/.test(el.tagName)) {
      ev.preventDefault(); el.click(); return;
    }
    // foco preso dentro da janela aberta
    if (ev.key === 'Tab' && !App.$('#modalFundo').hidden) {
      const form = App.$('#modal');
      const fs = Array.prototype.filter.call(form.querySelectorAll(FOCAVEIS), function (x) { return x.offsetParent !== null || x === document.activeElement; });
      if (!fs.length) { ev.preventDefault(); form.focus(); return; }
      const pri = fs[0], ult = fs[fs.length - 1];
      if (!form.contains(document.activeElement)) { ev.preventDefault(); pri.focus(); }
      else if (ev.shiftKey && (document.activeElement === pri || document.activeElement === form)) { ev.preventDefault(); ult.focus(); }
      else if (!ev.shiftKey && document.activeElement === ult) { ev.preventDefault(); pri.focus(); }
    }
  }, true);
  const rolModal = {};
  function guardarRolModal() {
    const form = App.$('#modal');
    if (form && form.dataset.titulo && form.innerHTML && App.lembrarRolagem) rolModal[form.dataset.titulo] = { lst: App.lembrarRolagem(form), y: form.scrollTop };
  }
  App.fecharModal = function () {
    guardarRolModal();
    App.$('#modalFundo').hidden = true; App.$('#modal').innerHTML = ''; App.$('#modal').dataset.titulo = '';
    document.body.classList.remove('com-modal');
    // devolve o foco para quem abriu (ou para o equivalente dele, se a tela foi redesenhada)
    const o = origemModal; origemModal = null;
    if (o) {
      let alvo = o.isConnected ? o : null;
      if (!alvo && o.dataset && o.dataset.act) alvo = document.querySelector('[data-act="' + CSS.escape(o.dataset.act) + '"]' + (o.dataset.id ? '[data-id="' + CSS.escape(o.dataset.id) + '"]' : ''));
      if (alvo && alvo.focus) setTimeout(function () { try { alvo.focus({ preventScroll: true }); } catch (e) { /* sem foco */ } }, 0);
    }
  };
  App.confirmar = function (msg, fn, txt) {
    App.modal({ titulo: 'Confirmar', corpo: '<p>' + App.esc(msg) + '</p>', botoes: [{ txt: 'Cancelar' }, { txt: txt || 'Confirmar', cls: 'pri', principal: true, acao: function () { fn(); } }] });
  };
  App.campo = function (rot, nome, valor, extra) {
    return '<label class="campo"><span>' + App.esc(rot) + '</span><input name="' + App.esc(nome) + '" value="' + App.esc(valor == null ? '' : valor) + '" ' + (extra || '') + '></label>';
  };
  App.campoValor = function (rot, nome, valor, extra) {
    return App.campo(rot, nome, valor == null || valor === '' ? '' : App.num(valor), 'inputmode="decimal" placeholder="0,00" ' + (extra || ''));
  };
  // aceita conta em qualquer campo de valor ("100 + 50"); com 'atual', "+ 1000" soma no valor que já estava
  App.lerValor = function (txt, rot, atual) {
    const v = FC.calcular(txt, atual);
    if (v == null) { App.toast('Valor inválido' + (rot ? ' em ' + rot : '')); return null; }
    return v;
  };
  // Campo de valor que faz conta, com o resultado aparecendo enquanto digita
  // Conta digitada no valor: guarda a conta (ex.: "3.000,00 + 2.000,00") para dar para apagar uma parte depois.
  // "+ 500" sozinho soma na conta/valor que já estava.
  App.contaDoCampo = function (txt, valorAtual, formulaAtual) {
    let t = String(txt || '').trim().replace(/\s+/g, ' ');
    if (!t) return null;
    if (/^[+\-*/x×÷]/.test(t) && valorAtual != null) {
      const base = formulaAtual || App.num(valorAtual);
      const temSoma = /[+\-]/.test(base.replace(/^-/, ''));
      t = (/^[*/x×÷]/.test(t) && temSoma ? '(' + base + ')' : base) + ' ' + t;
    }
    const v = FC.calcular(t);
    if (v == null) return null;
    const ehConta = /[+\-*/x×÷()]/.test(t.replace(/^-/, ''));
    return { valor: v, formula: ehConta ? t.replace(/\s*([+\-*/x×÷])\s*/g, ' $1 ').replace(/\(\s/g, '(').replace(/\s\)/g, ')').trim() : null };
  };
  App.campoCalc = function (rot, nome, valor, extra, formula) {
    const atual = valor == null || valor === '' ? '' : valor;
    return '<div class="campo calc"><span>' + App.esc(rot) + '</span>' +
      '<input name="' + App.esc(nome) + '" class="inp" data-calc data-atual="' + App.esc(atual) + '" value="' + (formula ? App.esc(formula) : atual === '' ? '' : App.num(atual)) + '" inputmode="decimal" autocomplete="off" placeholder="0,00" ' + (extra || '') + '>' +
      '<div class="calc-ops">' + [['+', '+'], ['−', '-'], ['×', '*'], ['÷', '/']].map(function (o) { return '<button type="button" class="btn calc-op" data-op="' + App.esc(o[1]) + '">' + o[0] + '</button>'; }).join('') +
      '<span class="calc-res" aria-live="polite"></span></div>' + '</div>';
  };
  App.ligarCalc = function (raiz) {
    raiz.querySelectorAll('input[data-calc]').forEach(function (inp) {
      const res = inp.parentNode.querySelector('.calc-res');
      const atual = inp.dataset.atual === '' ? null : Number(inp.dataset.atual);
      function mostrar() {
        const t = inp.value.trim();
        const conta = /[+\-*/x×÷]/.test(t.replace(/^-/, '')) || /^[+*/]/.test(t);
        const v = FC.calcular(t, atual);
        res.textContent = !t ? '' : v == null ? 'conta incompleta' : (conta ? '= ' + App.fmt(v) : '');
        res.classList.toggle('erro', !!t && v == null);
      }
      inp.addEventListener('input', mostrar);
      raiz.querySelectorAll('.calc-op').forEach(function (b) {
        b.onclick = function (ev) {
          ev.preventDefault();
          inp.value = inp.value.replace(/\s+$/, '') + ' ' + b.dataset.op + ' ';
          inp.focus(); inp.setSelectionRange(inp.value.length, inp.value.length); mostrar();
        };
      });
      mostrar();
    });
  };

  // ---------- render geral ----------
  App.render = function () {
    document.querySelectorAll('#abas button').forEach(function (b) { b.classList.toggle('ativo', b.dataset.tab === App.tab || (b.dataset.act === 'mais' && MAIS.indexOf(App.tab) >= 0)); });
    document.body.dataset.tab = App.tab;
    if (App.tab === 'cartoes') App.$('#mesTitulo').innerHTML = '<span class="lg">💳 Gastos de ' + FC.nomeMes(App.cur) + '</span><span class="sm">💳 Gastos ' + FC.nomeMesCurto(App.cur) + '</span>';
    else App.$('#mesTitulo').textContent = FC.nomeMes(App.cur);
    App.$('#mesNav').classList.toggle('gasto', App.tab === 'cartoes');
    App.$('#mesPicker').value = App.cur;
    App.$('#mesNav').style.visibility = (App.tab === 'dash' || App.tab === 'ajustes' || App.tab === 'historico') ? 'hidden' : '';
    const main = App.$('#app');
    if (!App.S) { main.innerHTML = App.telaInicial(); App.ligarCofre(); App.salvarUI(); return; }
    if (App.tab !== 'dash' && App.tab !== 'ajustes' && App.tab !== 'historico' && !App.S.meses[App.cur]) { FC.garantirMes(App.S, App.cur); App.salvar(false); }
    const v = App.views[App.tab] || App.views.mes;
    main.innerHTML = v();
    if (App.depois) { const f = App.depois; App.depois = null; f(); }
    if (App.tab === 'dash' && App.desenharDash) App.desenharDash();
    App.salvarUI();
  };

  App.telaInicial = function () {
    const temCofre = !!window.DADOS_CRIPT;
    let antigo = false;
    try { antigo = !!localStorage.getItem(CHAVE_ANT); } catch (e) { antigo = false; }
    return '<div class="card boas-vindas">' +
      '<div class="cofre-anel"><svg viewBox="0 0 24 24"><rect x="4.5" y="10.5" width="15" height="10" rx="2.5"/><path d="M8 10.5V7.5a4 4 0 0 1 8 0v3"/><circle cx="12" cy="15.5" r="1.4"/></svg></div>' +
      (temCofre
        ? '<h2>Finanças Casa</h2>' +
          '<form id="formCofre" class="grade" style="gap:10px;max-width:340px;margin:0 auto" autocomplete="off">' +
          '<input class="inp" name="senha" type="password" placeholder="Senha" autocomplete="current-password" style="text-align:center;font-size:17px" required>' +
          '<button class="btn pri" type="submit">🔓 Abrir meu histórico</button></form>'
        : '<h2>Finanças Casa</h2>') +
      '<details style="margin-top:16px"><summary class="nota" style="cursor:pointer">Outras opções</summary><div class="linha-btns" style="justify-content:center;margin-top:10px">' +
      (antigo ? '<button class="btn" data-act="usarAntigo">Usar dados da versão anterior</button>' : '') +
      '<button class="btn" data-act="importarCSV">📄 Importar planilha (CSV)</button>' +
      '<button class="btn" data-act="importarJSON">♻️ Restaurar backup</button>' +
      '<button class="btn" data-act="comecarZero">Começar do zero</button></div></details></div>';
  };

  // Decifra o histórico embutido (dados.js) com a senha. AES-GCM + PBKDF2 (Web Crypto).
  const b64 = function (s) { return Uint8Array.from(atob(s), function (c) { return c.charCodeAt(0); }); };
  async function chaveCofre(senha) {
    const d = window.DADOS_CRIPT;
    const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(senha), 'PBKDF2', false, ['deriveKey']);
    return crypto.subtle.deriveKey({ name: 'PBKDF2', salt: b64(d.salt), iterations: d.iter, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
  }
  async function decifrar(chave, iv, ct) {
    return JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b64(iv) }, chave, b64(ct))));
  }
  App.abrirCofre = async function (senha) {
    const d = window.DADOS_CRIPT;
    return decifrar(await chaveCofre(senha), d.iv, d.ct);
  };
  // Chave da sincronização (token só de Gist + ID do Gist), cifrada com a mesma senha
  App.abrirSync = async function (senha) {
    const d = window.DADOS_CRIPT;
    if (!d || !d.sync) return null;
    return decifrar(await chaveCofre(senha), d.sync.iv, d.sync.ct);
  };
  App.abrirLeitura = async function (senha) {
    const d = window.DADOS_CRIPT;
    if (!d || !d.leitura) return null;
    const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(senha), 'PBKDF2', false, ['deriveKey']);
    const chave = await crypto.subtle.deriveKey({ name: 'PBKDF2', salt: b64(d.leitura.salt), iterations: d.iter, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
    return decifrar(chave, d.leitura.iv, d.leitura.ct);
  };
  App.entrarLeitura = async function (cfg) {
    App.definirLeitura(true);
    window.Sync.conectarLeitura(cfg.gistId);
    const ok = await window.Sync.baixarLeitura(true);
    if (!ok) throw new Error('rede');
    App.cur = FC.hojeKey(); App.tab = 'mes'; App.render(); window.scrollTo(0, 0);
    App.toast('Modo visualização');
  };
  App.sairLeitura = function () {
    App.definirLeitura(false);
    try { localStorage.removeItem(CHAVE); localStorage.removeItem('financasCasa.sync'); } catch (e) { /* ignore */ }
    window.Sync.cfg = { auto: true };
    App.S = null; App.tab = 'mes'; App.render();
  };
  // Busca o dados.js mais novo (ex.: depois da troca de senhas) sem recarregar a página. Só aceita o formato conhecido.
  App.recarregarDados = async function () {
    try {
      const r = await fetch('dados.js?v=' + Date.now(), { cache: 'no-store' });
      if (!r.ok) return false;
      const t = await r.text();
      const d = JSON.parse(t.slice(t.indexOf('=') + 1, t.lastIndexOf(';')));
      if (d && d.v === 1 && typeof d.ct === 'string' && typeof d.salt === 'string') { window.DADOS_CRIPT = d; return true; }
    } catch (e) { /* sem rede: fica o que já está carregado */ }
    return false;
  };
  App.conectarComSenha = async function (senha) {
    const cfg = await App.abrirSync(senha);
    if (!cfg || !window.Sync) return false;
    App.notasSenha = senha; // a mesma senha abre a chave das notas (Gist cifrado e reembolsos)
    window.Sync.conectar(cfg.token, cfg.gistId);
    await window.Sync.baixar();
    return true;
  };
  App.ligarCofre = function () {
    const f = document.getElementById('formCofre');
    if (!f) return;
    f.onsubmit = async function (ev) {
      ev.preventDefault();
      const bt = f.querySelector('button'); bt.disabled = true; bt.textContent = 'Abrindo…';
      const senhaDigitada = f.senha.value;
      App.notasSenha = senhaDigitada;
      try {
        const S = await App.abrirCofre(senhaDigitada);
        App.cur = FC.hojeKey(); App.tab = 'mes';
        App.substituirEstado(S, false, 'Histórico da planilha aberto neste aparelho (' + Object.keys(S.meses).length + ' meses)');
        App.toast('Histórico carregado: ' + Object.keys(S.meses).length + ' meses');
        // já conecta a sincronização e baixa a versão mais recente dos outros aparelhos
        App.conectarComSenha(senhaDigitada).then(function (ok) { if (ok) App.toast('Sincronizado com seus outros aparelhos'); }).catch(function () { /* fica local */ });
      } catch (e) {
        // não é a senha principal: tenta a senha de visualização
        try {
          const cfg = await App.abrirLeitura(senhaDigitada);
          if (!cfg) throw new Error('sem leitura');
          bt.textContent = 'Carregando…';
          await App.entrarLeitura(cfg);
          return;
        } catch (e2) {
          App.definirLeitura(false);
          bt.disabled = false; bt.textContent = '🔓 Abrir meu histórico';
          App.toast(window.isSecureContext === false ? 'Abra pelo link https do site' : (e2 && e2.message === 'rede' ? 'Sem internet para carregar os dados' : 'Senha incorreta'));
        }
      }
    };
  };
  App.acts.usarAntigo = function () {
    try { App.substituirEstado(FC.sanearEstado(JSON.parse(localStorage.getItem(CHAVE_ANT))).S, true, 'Dados da versão anterior recuperados'); } catch (e) { App.toast('Não consegui ler os dados antigos'); }
  };

  // ---------- aba Mês ----------
  const MES3 = ['JAN', 'FEV', 'MAR', 'ABR', 'MAI', 'JUN', 'JUL', 'AGO', 'SET', 'OUT', 'NOV', 'DEZ'];
  App.diasAte = function (iso) { return Math.round((new Date(iso + 'T12:00') - new Date(App.hojeISO() + 'T12:00')) / 864e5); };
  // Quanto mais perto do vencimento, mais vermelho (u1 → u5, atraso)
  function statusVenc(ct) {
    if (ct.pago || !ct.venc) return '';
    return FC.urgencia(App.diasAte(ct.venc));
  }
  App.statusVenc = statusVenc;
  App.textoPrazo = function (d) {
    if (d < 0) return 'vencida há ' + (-d) + (d === -1 ? ' dia' : ' dias');
    if (d === 0) return 'VENCE HOJE';
    if (d === 1) return 'vence amanhã';
    return 'vence em ' + d + ' dias';
  };
  App.dataBadge = function (iso) {
    if (!iso) return '<div class="data"><b>--</b><small>S/D</small></div>';
    const p = iso.split('-');
    return '<div class="data"><b>' + p[2] + '</b><small>' + MES3[+p[1] - 1] + '</small></div>';
  };
  function linhaConta(S, k, ct) {
    const v = FC.valorConta(S, k, ct);
    const st = v ? statusVenc(ct) : ''; // conta zerada (ex.: cartão sem fatura) não alarma
    let tags = '';
    if (ct.tipo === 'cartao') {
      const n = FC.lancamentos(S, ct.refId, k).length;
      tags += '<span class="tag blue">💳 <span class="tag-lg">gastos </span>' + FC.nomeMesCurto(k) + (n ? ' · ' + n : '') + '</span>';
    } else if (ct.tipo === 'fin') tags += '<span class="tag or">financiamento</span>';
    else if (ct.modeloId) { const mod = FC.acharModeloConta(S, ct.modeloId); tags += mod && mod.pTotal ? '<span class="tag or">parcelada</span>' : '<span class="tag">fixa</span>'; }
    if (st) tags += '<span class="tag prazo">' + App.textoPrazo(App.diasAte(ct.venc)) + '</span>';
    if (App.notas) tags += App.notas.tagHTML('conta', ct.id, k, ct.notas);
    return '<div class="item clic ' + st + (ct.pago ? ' pago' : '') + '" data-act="abrirConta" data-id="' + App.esc(ct.id) + '">' + App.dataBadge(ct.venc) +
      '<div style="min-width:0"><div class="nome">' + App.esc(FC.rotuloConta(S, k, ct)) + '</div><div class="sub">' + tags + '</div></div>' +
      '<div class="valor">' + App.fmt(v) + (ct.pago ? App.quandoHTML(App.textoPago(ct)) : '') + '</div>' +
      '<button type="button" class="btn-pagar' + (ct.pago ? ' feito' : '') + '" data-act="pagar" data-id="' + App.esc(ct.id) + '" title="' + (ct.pago ? 'Desfazer pagamento' : 'Marcar como paga') + '">✓</button></div>';
  }
  App.anelHTML = function (feitos, total, rotulo) {
    const r = 52, c = 2 * Math.PI * r, p = total ? feitos / total : 0;
    return '<div class="anel"><i class="orbita"></i><svg viewBox="0 0 120 120"><defs><linearGradient id="gradAnel" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#EC7211"/><stop offset="1" stop-color="#FFC266"/></linearGradient></defs>' +
      '<circle class="ticks" cx="60" cy="60" r="44"/><circle class="trilho" cx="60" cy="60" r="' + App.esc(r) + '"/>' +
      '<circle class="prog" cx="60" cy="60" r="' + App.esc(r) + '" stroke-dasharray="' + App.esc(c.toFixed(1)) + '" stroke-dashoffset="' + App.esc((c * (1 - p)).toFixed(1)) + '"/></svg>' +
      '<div class="anel-centro"><b>' + feitos + '<span class="mut" style="font-size:.55em">/' + total + '</span></b><small>' + App.esc(rotulo) + '</small></div></div>';
  };
  // Paga/desfaz uma conta. Parcela de carro/empréstimo atualiza também o cronograma.
  // op = { data: 'AAAA-MM-DD', banco: 'Nubank' }; sem op usa hoje e o último banco usado
  App.definirPago = function (ct, pago, op) {
    op = op || {};
    const data = pago ? (/^\d{4}-\d{2}-\d{2}$/.test(op.data || '') ? op.data : App.hojeISO()) : null;
    const f = ct.tipo === 'fin' && ct.parcN ? FC.acharFin(App.S, ct.refId) : null;
    if (f && f.parcelas) FC.marcarParcela(App.S, f, ct.parcN, pago, data);
    ct.pago = !!pago; ct.pagoEm = data;
    const banco = pago ? String(op.banco != null ? op.banco : (App.ui.ultimoBanco || '')).replace(/\s+/g, ' ').trim() : '';
    if (banco) { ct.pagoBanco = banco; if (App.ui.ultimoBanco !== banco) { App.ui.ultimoBanco = banco; App.salvarUI(); } } else delete ct.pagoBanco;
  };
  App.kpisHTML = function (t) {
    return '<div class="kpis">' +
      '<div class="kpi ent"><small>Entradas</small><b class="pos">' + App.fmt(t.entradas) + '</b></div>' +
      '<div class="kpi sai"><small>Saídas</small><b class="neg">' + App.fmt(t.saidas) + '</b></div>' +
      '<div class="kpi sob"><small>Sobra</small><b class="' + App.esc(App.classeSinal(t.sobra)) + '">' + App.fmt(t.sobra) + '</b></div>' +
      '<div class="kpi pag"><small>Falta pagar</small><b>' + App.fmt(t.aPagar) + '</b><span class="det">pago ' + App.fmt(t.pago) + '</span></div></div>';
  };
  function proximoHTML(S, k, m, abertas, t) {
    const hoje = App.hojeISO();
    const comValor = abertas.filter(function (c) { return FC.valorConta(S, k, c) > 0; });
    const futuras = comValor.filter(function (c) { return c.venc && c.venc >= hoje; });
    const atrasadas = comValor.filter(function (c) { return c.venc && c.venc < hoje; });
    const alvo = futuras[0] || null;
    let h = '<div class="card proximo"><h3>Próximo vencimento' + (atrasadas.length ? '<span class="dir"><span class="tag bad">' + atrasadas.length + ' vencida' + (atrasadas.length > 1 ? 's' : '') + '</span></span>' : '') + '</h3>';
    if (alvo) {
      const d = App.diasAte(alvo.venc);
      h += '<div class="alvo ' + statusVenc(alvo) + '">' + App.dataBadge(alvo.venc) + '<div style="min-width:0;flex:1"><div class="nome" style="font-weight:800">' + App.esc(FC.rotuloConta(S, k, alvo)) + '</div>' +
        '<div class="mono" style="font-weight:800">' + App.fmt(FC.valorConta(S, k, alvo)) + '</div></div>' +
        '<div class="contagem">' + (d === 0 ? 'HOJE' : d + '<small>dias</small>') + '</div></div>';
    } else if (!abertas.length) h += '<div class="vazio">Tudo pago neste mês ✓</div>';
    else h += '<div class="nota">Sem vencimentos futuros em aberto.</div>';
    h += '<div class="segmentos" style="grid-template-columns:repeat(' + Math.max(1, t.qtd) + ',1fr)" title="' + t.qtdPagas + ' de ' + t.qtd + ' pagas">' +
      m.contas.slice().sort(function (a, b) { return (b.pago ? 1 : 0) - (a.pago ? 1 : 0); }).map(function (c) { return '<i class="' + (c.pago ? 'on' : c === alvo ? 'atual' : '') + '"></i>'; }).join('') + '</div>';
    (m.notas || []).forEach(function (n) { h += '<div class="lembrete">📌 ' + App.esc(n) + '</div>'; });
    return h + '</div>';
  }

  App.views.mes = function () {
    const S = App.S, k = App.cur, m = App.mes();
    const t = FC.totaisMes(S, k);
    const ord = function (a, b) { return (a.venc || '9') < (b.venc || '9') ? -1 : (a.venc || '9') > (b.venc || '9') ? 1 : 0; };
    const abertas = m.contas.filter(function (c) { return !c.pago; }).sort(ord);
    const pagas = m.contas.filter(function (c) { return c.pago; }).sort(ord);
    const totAb = abertas.reduce(function (s, c) { return s + FC.valorConta(S, k, c); }, 0);
    const ents = m.entradas.slice().sort(function (a, b) { return (a.recebido ? 1 : 0) - (b.recebido ? 1 : 0); }).map(function (e) {
      return '<div class="item sem-data clic' + (e.recebido ? ' recebido' : '') + '" data-act="abrirEntrada" data-id="' + App.esc(e.id) + '"><div style="min-width:0"><div class="nome">' + App.esc(FC.nomeEntrada(S, e)) + '</div>' +
        '<div class="sub">' + (e.modeloId ? '<span class="tag">todo mês</span>' : '<span class="tag or">só este mês</span>') + (e.recebido ? '<span class="tag ok">recebido' + (e.recebidoEm ? ' ' + App.dataBR(e.recebidoEm) : '') + '</span>' : '') + (e.formula ? '<span class="formula mono">' + App.esc(e.formula) + '</span>' : '') + '</div></div>' +
        '<div class="valor pos">' + App.fmt(e.valor) + '</div>' +
        '<button type="button" class="btn-pagar' + (e.recebido ? ' feito' : '') + '" data-act="receber" data-id="' + App.esc(e.id) + '" title="' + (e.recebido ? 'Desfazer recebimento' : 'Marcar como recebido') + '">✓</button></div>';
    }).join('') || '<div class="vazio">Nenhuma entrada neste mês</div>';

    const aviso = m.parcial ? '<div class="lembrete" style="margin-bottom:12px">📌 Neste mês a planilha só tem os cartões de crédito (as outras contas e as entradas não foram anotadas).</div>' : '';
    return aviso + '<div class="hero">' +
      '<div class="card anel-box">' + App.anelHTML(t.qtdPagas, t.qtd, 'contas pagas') + '</div>' +
      App.kpisHTML(t) + proximoHTML(S, k, m, abertas, t) + '</div>' +
      '<div class="mes-3">' +
      '<div class="col-esq"><div class="card"><h3>Entradas <span class="cont">' + m.entradas.filter(function (e) { return e.recebido; }).length + '/' + m.entradas.length + '</span><span class="dir"><b class="pos mono">' + App.fmt(t.entradas) + '</b><button class="btn pri peq" data-act="novaEntrada">+ Entrada</button></span></h3>' +
      '<div class="lista">' + ents + '</div></div>' +
      '<div class="card"><h3>Resumo do mês</h3><table class="tab"><tbody>' +
      '<tr><td>Cartões de crédito</td><td class="num">' + App.fmt(t.cartoes) + '</td></tr>' +
      '<tr><td>Outras contas</td><td class="num">' + App.fmt(t.saidas - t.cartoes) + '</td></tr>' +
      '<tr><td>Já pago</td><td class="num pos">' + App.fmt(t.pago) + '</td></tr>' +
      '<tr><td>Falta pagar</td><td class="num neg">' + App.fmt(t.aPagar) + '</td></tr>' +
      '<tr class="total"><td>Sobra</td><td class="num ' + App.classeSinal(t.sobra) + '">' + App.fmt(t.sobra) + '</td></tr>' +
      '</tbody></table></div></div>' +
      '<div class="card col-meio"><h3>A pagar <span class="cont">' + abertas.length + '</span><span class="dir"><b class="neg mono">' + App.fmt(totAb) + '</b><button class="btn pri peq" data-act="novaConta">+ Conta</button></span></h3>' +
      '<div class="lista blocos">' + (abertas.map(function (c) { return linhaConta(S, k, c); }).join('') || '<div class="vazio">Tudo pago neste mês ✓</div>') + '</div></div>' +
      '<div class="card col-dir"><h3>Pagas <span class="cont">' + pagas.length + '</span><span class="dir"><b class="pos mono">' + App.fmt(t.pago) + '</b></span></h3>' +
      '<div class="lista">' + (pagas.map(function (c) { return linhaConta(S, k, c); }).join('') || '<div class="vazio">Nenhuma conta paga ainda</div>') + '</div></div>' +
      '</div>';
  };

  // ---------- ações: navegação ----------
  App.acts.tab = function (el) { App.trocarAba(el.dataset.tab); };
  // celular: 5 abas embaixo; Aluguel, Histórico e Ajustes ficam em "Mais"
  const MAIS = ['reembolsos', 'aluguel', 'historico', 'ajustes'];
  App.acts.mais = function () {
    const itens = [['reembolsos', 'i-reemb', 'Reembolsos', 'Consultas, notas e o que já caiu na conta'], ['aluguel', 'i-casa', 'Aluguel', 'Calculadora e lançamento do aluguel'], ['historico', 'i-hist', 'Histórico', 'Tudo que foi pago, lançado ou alterado'], ['ajustes', 'i-ajuste', 'Ajustes', 'Sincronização, WhatsApp, backup e categorias']];
    App.modal({
      titulo: 'Mais', folha: true,
      corpo: '<div class="menu-mais">' + itens.map(function (x) {
        return '<button type="button" class="menu-item" data-ir="' + x[0] + '"><svg><use href="#' + x[1] + '"/></svg><span><b>' + x[2] + '</b><small>' + x[3] + '</small></span><i>›</i></button>';
      }).join('') + '</div>',
      aoAbrir: function (f) { f.querySelectorAll('[data-ir]').forEach(function (b) { b.onclick = function (ev) { ev.preventDefault(); App.fecharModal(); App.trocarAba(b.dataset.ir); }; }); },
      botoes: [{ txt: 'Fechar', principal: true }]
    });
  };
  // botão "+" flutuante (celular)
  App.acts.fab = function () {
    if (App.tab === 'cartoes' && App.acts.novoLancamento) return App.acts.novoLancamento();
    if (App.tab === 'fin') return App.acts.novoFin();
    if (App.tab === 'reembolsos' && App.acts.novoReemb) return App.acts.novoReemb();
    App.modal({
      titulo: 'Adicionar em ' + FC.nomeMes(App.cur), folha: true,
      corpo: '<div class="menu-mais">' +
        '<button type="button" class="menu-item" data-op="conta"><svg><use href="#i-mes"/></svg><span><b>Conta a pagar</b><small>Fixa, só deste mês ou parcelada</small></span><i>›</i></button>' +
        '<button type="button" class="menu-item" data-op="entrada"><svg><use href="#i-dash"/></svg><span><b>Entrada</b><small>Salário, reembolso, outros</small></span><i>›</i></button>' +
        '<button type="button" class="menu-item" data-op="cartao"><svg><use href="#i-cartao"/></svg><span><b>Gasto no cartão</b><small>Mercado, comida, farmácia...</small></span><i>›</i></button>' +
        '<button type="button" class="menu-item" data-op="foto"><svg><use href="#i-cartao"/></svg><span><b>Gasto por foto ou print</b><small>Lê o valor e o lugar da imagem</small></span><i>›</i></button></div>',
      aoAbrir: function (f) {
        f.querySelectorAll('[data-op]').forEach(function (b) {
          b.onclick = function (ev) {
            ev.preventDefault(); App.fecharModal();
            setTimeout(function () {
              if (b.dataset.op === 'conta') App.acts.novaConta();
              else if (b.dataset.op === 'entrada') App.acts.novaEntrada();
              else if (b.dataset.op === 'foto') { App.trocarAba('cartoes'); App.acts.gastoFoto(); }
              else { App.trocarAba('cartoes'); App.acts.novoLancamento(); }
            }, 30);
          };
        });
      },
      botoes: [{ txt: 'Fechar', principal: true }]
    });
  };
  App.acts.mesAnt = function () { App.cur = FC.addMes(App.cur, -1); App.render(); };
  App.acts.mesProx = function () { App.cur = FC.addMes(App.cur, 1); App.render(); };

  // ---------- ações: contas ----------
  App.acts.pagar = function (el, ev) {
    ev.stopPropagation();
    const m = App.mes(), ct = m.contas.find(function (c) { return c.id === el.dataset.id; });
    if (!ct) return;
    const nome = FC.rotuloConta(App.S, App.cur, ct);
    App.mudar(function () { App.definirPago(ct, !ct.pago); });
    if (ct.pago) App.toast(nome + ' foi para Pagas' + (ct.pagoBanco ? ' · ' + ct.pagoBanco : ''), { txt: 'Desfazer', fn: function () { App.mudar(function () { App.definirPago(ct, false); }); } });
  };

  App.acts.novaConta = function () {
    const k = App.cur;
    App.modal({
      titulo: 'Nova conta · ' + FC.nomeMes(k),
      corpo: '<div class="seg" id="segTipo">' +
        '<button type="button" class="ativo" data-t="fixa">Todo mês</button><button type="button" data-t="unica">Só este mês</button>' +
        '<button type="button" data-t="parc">Parcelada</button><button type="button" data-t="cartao">Cartão novo</button></div>' +
        '<input type="hidden" name="tipo" value="fixa">' +
        App.campo('Nome', 'nome', '', 'autofocus required placeholder="Ex.: Luz, Internet, Escola"') +
        '<div class="form-linha">' + App.campoValor('Valor', 'valor', '') + App.campo('Dia do vencimento', 'dia', '10', 'inputmode="numeric"') + '</div>' +
        '<div id="boxParc" hidden>' + App.campo('Parcela deste mês / total', 'parc', '1/2', 'placeholder="1/5"') + '</div>',
      aoAbrir: function (f) {
        const notas = { fixa: 'Aparece de novo todo mês com o mesmo valor (dá para mudar o valor em cada mês).', unica: 'Só neste mês.', parc: 'Aparece até a última parcela.', cartao: 'Cria um cartão. A fatura soma os lançamentos da aba Cartões.' };
        f.querySelector('#segTipo').onclick = function (ev) {
          const b = ev.target.closest('button'); if (!b) return;
          f.querySelectorAll('#segTipo button').forEach(function (x) { x.classList.toggle('ativo', x === b); });
          f.querySelector('[name=tipo]').value = b.dataset.t;
          f.querySelector('#boxParc').hidden = b.dataset.t !== 'parc';
          f.querySelector('[name=valor]').closest('.campo').hidden = b.dataset.t === 'cartao';
        };
      },
      botoes: [{ txt: 'Cancelar' }, {
        txt: 'Adicionar', cls: 'pri', principal: true, acao: function (d) {
          const nome = FC.normNome(d.nome);
          if (!nome) { App.toast('Informe o nome'); return false; }
          const dia = Math.min(31, Math.max(1, parseInt(d.dia, 10) || 10));
          if (d.tipo === 'cartao') {
            App.mudar(function (S) { S.cartoes.push({ id: FC.uid(), nome: nome, dia: dia, inicio: k, fim: null }); FC.reconciliar(S, k); });
            App.toast('Cartão ' + nome + ' criado');
            return;
          }
          const v = App.lerValor(d.valor, 'valor'); if (v == null) return false;
          if (d.tipo === 'unica') {
            App.mudar(function () { App.mes().contas.push({ id: FC.uid(), tipo: 'conta', nome: nome, valor: v, venc: FC.vencDe(App.S, k, dia), pago: false, pagoEm: null }); });
          } else if (d.tipo === 'parc') {
            const p = FC.parseParcela(d.parc);
            if (!p) { App.toast('Parcela no formato 1/5'); return false; }
            App.mudar(function (S) { S.modelos.contas.push({ id: FC.uid(), nome: nome, valor: v, dia: dia, inicio: k, fim: null, pIni: p.ini, pTotal: p.total }); FC.reconciliar(S, k); });
          } else {
            App.mudar(function (S) { S.modelos.contas.push({ id: FC.uid(), nome: nome, valor: v, dia: dia, inicio: k, fim: null }); FC.reconciliar(S, k); });
          }
          App.toast(nome + ' adicionada');
        }
      }]
    });
  };

  App.acts.abrirConta = function (el) {
    const S = App.S, k = App.cur, ct = App.mes().contas.find(function (c) { return c.id === el.dataset.id; });
    if (!ct) return;
    const v = FC.valorConta(S, k, ct), nome = FC.rotuloConta(S, k, ct), d = ct.venc ? App.diasAte(ct.venc) : null;
    const st = ct.pago ? '<span class="tag ok">paga em ' + App.dataBR(ct.pagoEm) + (ct.pagoBanco ? ' · ' + App.esc(ct.pagoBanco) : '') + '</span>' : (d != null ? '<span class="tag prazo ' + (FC.urgencia(d) || '') + '">' + App.textoPrazo(d) + '</span>' : '');
    const corpo = '<div class="conf-conta ' + (ct.pago ? '' : FC.urgencia(d)) + '">' + App.dataBadge(ct.venc) +
      '<div><div class="conf-valor">' + App.fmt(v) + '</div><div class="sub">' + st + '</div></div></div>' +
      (App.notas ? '<div class="linha-btns notas-conta">' + App.notas.botaoHTML('conta', ct.id, k, ct.notas, true) + '</div>' : '') +
      (ct.pago ? '' : '<p class="conf-pergunta">Você já pagou esta conta?</p>');
    const campos = App.camposPagamentoHTML(ct.pago ? ct.pagoEm : App.hojeISO(), ct.pago ? (ct.pagoBanco || '') : (App.ui.ultimoBanco || ''));
    const editar = { txt: ct.tipo === 'cartao' ? '💳 Ver fatura' : '✎ Editar', cls: 'peq', esq: true, acao: function () { setTimeout(function () { App.acts.editarConta(el); }, 30); } };
    if (App.leitura) {
      App.modal({ titulo: nome, folha: true, corpo: corpo.replace(/<p class="conf-pergunta">[\s\S]*?<\/p>/, ''),
        botoes: (ct.tipo === 'cartao' ? [{ txt: '💳 Ver fatura', cls: 'grande', acao: function () { App.ui.cartao = ct.refId; const kc = App.cur; setTimeout(function () { App.trocarAba('cartoes', kc); }, 0); } }] : []).concat([{ txt: 'Fechar', cls: 'pri grande', principal: true }]) });
      return;
    }
    App.modal({
      titulo: nome, folha: true, corpo: corpo + campos, aoAbrir: App.ligarPagamento,
      botoes: ct.pago
        ? [editar, { txt: 'Desfazer pagamento', cls: 'perigo grande', acao: function () { App.mudar(function () { App.definirPago(ct, false); }); App.toast(nome + ' voltou para A pagar'); } },
           { txt: 'Salvar', cls: 'pri grande', principal: true, acao: function (d) { App.mudar(function () { App.definirPago(ct, true, { data: d.pagoEm, banco: d.banco }); }); } }]
        : [editar, { txt: 'Não', cls: 'grande' }, { txt: '✓ Sim, paguei', cls: 'ok grande', principal: true, acao: function (d) {
            App.mudar(function () { App.definirPago(ct, true, { data: d.pagoEm, banco: d.banco }); });
            App.toast(nome + ' foi para Pagas' + (ct.pagoBanco ? ' · ' + ct.pagoBanco : ''), { txt: 'Desfazer', fn: function () { App.mudar(function () { App.definirPago(ct, false); }); } });
          } }]
    });
  };
  App.acts.editarConta = function (el) {
    const S = App.S, k = App.cur, m = App.mes();
    const ct = m.contas.find(function (c) { return c.id === el.dataset.id; });
    if (!ct) return;
    if (ct.tipo === 'cartao') { App.ui.cartao = ct.refId; App.trocarAba('cartoes', k); return; }
    const mod = ct.modeloId ? FC.acharModeloConta(S, ct.modeloId) : null;
    const fin = ct.tipo === 'fin' ? FC.acharFin(S, ct.refId) : null;
    const rec = !!mod;
    let corpo = (fin ? '' :
      App.campo('Nome', 'nome', mod ? mod.nome : ct.nome, 'required')) +
      '<div class="form-linha">' + App.campoValor('Valor neste mês', 'valor', ct.valor, 'autofocus') +
      '<label class="campo"><span>Vencimento</span><input type="date" name="venc" value="' + App.esc(ct.venc || '') + '"></label></div>' +
      (rec ? '<label class="check"><input type="checkbox" name="propagar" checked> Usar este valor também nos próximos meses</label>' : '') +
      (fin ? '<label class="check"><input type="checkbox" name="propagarFin"> Mudar o valor da parcela do financiamento (próximos meses)</label>' : '') +
      (mod && mod.pTotal ? '<p class="nota">Parcelada: ' + App.esc(FC.rotuloConta(S, k, ct)) + ' (começou em ' + FC.nomeMes(mod.inicio) + ').</p>' : '');
    const botoes = [];
    if (rec) {
      botoes.push({ txt: 'Tirar só deste mês', cls: 'perigo peq', esq: true, acao: function () { App.mudar(function () { m.excluidos['m:' + mod.id] = true; m.contas = m.contas.filter(function (c) { return c !== ct; }); }); App.toast('Removida deste mês'); } });
      botoes.push({ txt: 'Parar de repetir', cls: 'perigo peq', esq: true, acao: function () {
        App.confirmar('Parar "' + mod.nome + '" a partir de ' + FC.nomeMes(k) + '? Os meses anteriores ficam como estão.', function () {
          App.mudar(function (S2) { mod.fim = FC.addMes(k, -1); if (mod.fim < mod.inicio) S2.modelos.contas = S2.modelos.contas.filter(function (x) { return x !== mod; }); m.contas = m.contas.filter(function (c) { return c !== ct; }); FC.reconciliar(S2, k); });
        }, 'Parar');
        return false; // o modal de confirmação assume a tela
      } });
    } else if (fin) {
      botoes.push({ txt: 'Tirar deste mês', cls: 'perigo peq', esq: true, acao: function () { App.mudar(function () { m.excluidos['f:' + fin.id] = true; m.contas = m.contas.filter(function (c) { return c !== ct; }); }); } });
    } else {
      botoes.push({ txt: 'Excluir', cls: 'perigo peq', esq: true, acao: function () { App.mudar(function () { m.contas = m.contas.filter(function (c) { return c !== ct; }); }); App.toast('Conta excluída'); } });
    }
    botoes.push({ txt: 'Cancelar' });
    botoes.push({
      txt: 'Salvar', cls: 'pri', principal: true, acao: function (d) {
        const v = App.lerValor(d.valor, 'valor'); if (v == null) return false;
        App.mudar(function (S2) {
          ct.valor = v;
          if (d.venc) ct.venc = d.venc;
          if (!fin) {
            const nome = FC.normNome(d.nome) || ct.nome;
            if (mod) { mod.nome = nome; if (d.venc) mod.dia = +d.venc.slice(8, 10); } else ct.nome = nome;
            ct.nome = nome;
          }
          if (mod && d.propagar) { mod.valor = v; FC.propagarValorModelo(S2, 'conta', mod.id, v, FC.addMes(k, 1)); }
          if (fin && d.propagarFin) {
            fin.parcela = v;
            FC.chavesMeses(S2).forEach(function (x) { if (x > k) S2.meses[x].contas.forEach(function (c) { if (c.tipo === 'fin' && c.refId === fin.id && !c.pago) c.valor = v; }); });
          }
        });
      }
    });
    App.modal({ titulo: FC.rotuloConta(S, k, ct), corpo: corpo, botoes: botoes });
  };

  // ---------- ações: entradas ----------
  App.acts.novaEntrada = function () {
    const k = App.cur;
    App.modal({
      titulo: 'Nova entrada · ' + FC.nomeMes(k),
      corpo: App.campo('Nome', 'nome', '', 'autofocus placeholder="Ex.: Salário, Reembolso"') + App.campoCalc('Valor', 'valor', '') +
        '<label class="check"><input type="checkbox" name="fixa" checked> Repetir todo mês</label>',
      aoAbrir: App.ligarCalc,
      botoes: [{ txt: 'Cancelar' }, {
        txt: 'Adicionar', cls: 'pri', principal: true, acao: function (d) {
          const nome = FC.normNome(d.nome); if (!nome) { App.toast('Informe o nome'); return false; }
          const c = App.contaDoCampo(d.valor); if (!c) { App.toast('Valor inválido'); return false; }
          const v = c.valor, fx = c.formula ? { formula: c.formula } : {};
          App.mudar(function (S) {
            if (d.fixa) { S.modelos.entradas.push(Object.assign({ id: FC.uid(), nome: nome, valor: v, inicio: k, fim: null }, fx)); FC.reconciliar(S, k); }
            else App.mes().entradas.push(Object.assign({ id: FC.uid(), nome: nome, valor: v }, fx));
          });
        }
      }]
    });
  };
  App.definirRecebido = function (e, sim) { e.recebido = !!sim; e.recebidoEm = sim ? App.hojeISO() : null; if (!sim) { delete e.recebido; delete e.recebidoEm; } };
  App.acts.receber = function (el, ev) {
    if (ev) ev.stopPropagation();
    const e = App.mes().entradas.find(function (x) { return x.id === el.dataset.id; });
    if (!e) return;
    const nome = FC.nomeEntrada(App.S, e), sim = !e.recebido;
    App.mudar(function () { App.definirRecebido(e, sim); });
    if (sim) App.toast(nome + ' recebido', { txt: 'Desfazer', fn: function () { App.mudar(function () { App.definirRecebido(e, false); }); } });
  };
  App.acts.abrirEntrada = function (el) {
    const S = App.S, e = App.mes().entradas.find(function (x) { return x.id === el.dataset.id; });
    if (!e) return;
    const nome = FC.nomeEntrada(S, e);
    const corpo = '<div class="conf-conta' + (e.recebido ? ' recebida' : '') + '"><div><div class="conf-valor pos">' + App.fmt(e.valor) + '</div><div class="sub">' +
      (e.recebido ? '<span class="tag ok">recebido' + (e.recebidoEm ? ' em ' + App.dataBR(e.recebidoEm) : '') + '</span>' : '<span class="tag">não recebido</span>') +
      (e.formula ? '<span class="formula mono">' + App.esc(e.formula) + '</span>' : '') + '</div></div></div>' +
      (App.leitura ? '' : '<p class="conf-pergunta">' + (e.recebido ? 'Desfazer o recebimento?' : 'Esse valor já entrou na conta?') + '</p>');
    if (App.leitura) { App.modal({ titulo: nome, folha: true, corpo: corpo, botoes: [{ txt: 'Fechar', cls: 'pri grande', principal: true }] }); return; }
    const editar = { txt: '✎ Editar', cls: 'peq', esq: true, acao: function () { setTimeout(function () { App.acts.editarEntrada(el); }, 30); } };
    App.modal({
      titulo: nome, folha: true, corpo: corpo,
      botoes: e.recebido
        ? [editar, { txt: 'Não', cls: 'grande' }, { txt: 'Sim, desfazer', cls: 'perigo grande', principal: true, acao: function () { App.mudar(function () { App.definirRecebido(e, false); }); } }]
        : [editar, { txt: 'Não', cls: 'grande' }, { txt: '✓ Sim, recebi', cls: 'ok grande', principal: true, acao: function () {
            App.mudar(function () { App.definirRecebido(e, true); });
            App.toast(nome + ' recebido', { txt: 'Desfazer', fn: function () { App.mudar(function () { App.definirRecebido(e, false); }); } });
          } }]
    });
  };
  App.acts.editarEntrada = function (el) {
    const S = App.S, k = App.cur, m = App.mes();
    const e = m.entradas.find(function (x) { return x.id === el.dataset.id; });
    if (!e) return;
    const mod = e.modeloId ? FC.acharModeloEntrada(S, e.modeloId) : null;
    const botoes = [];
    if (mod) {
      botoes.push({ txt: 'Tirar só deste mês', cls: 'perigo peq', esq: true, acao: function () { App.mudar(function () { m.excluidos['e:' + mod.id] = true; m.entradas = m.entradas.filter(function (x) { return x !== e; }); }); } });
      botoes.push({ txt: 'Parar de repetir', cls: 'perigo peq', esq: true, acao: function () {
        App.mudar(function (S2) { mod.fim = FC.addMes(k, -1); if (mod.fim < mod.inicio) S2.modelos.entradas = S2.modelos.entradas.filter(function (x) { return x !== mod; }); m.entradas = m.entradas.filter(function (x) { return x !== e; }); FC.reconciliar(S2, k); });
      } });
    } else botoes.push({ txt: 'Excluir', cls: 'perigo peq', esq: true, acao: function () { App.mudar(function () { m.entradas = m.entradas.filter(function (x) { return x !== e; }); }); } });
    botoes.push({ txt: 'Cancelar' });
    botoes.push({
      txt: 'Salvar', cls: 'pri', principal: true, acao: function (d) {
        const c = App.contaDoCampo(d.valor, e.valor, e.formula); if (!c) { App.toast('Valor inválido'); return false; }
        const v = c.valor;
        App.mudar(function (S2) {
          const nome = FC.normNome(d.nome) || e.nome;
          e.valor = v; e.nome = nome;
          if (c.formula) e.formula = c.formula; else delete e.formula;
          if (mod) {
            mod.nome = nome;
            if (d.propagar) {
              mod.valor = v; if (c.formula) mod.formula = c.formula; else delete mod.formula;
              FC.propagarValorModelo(S2, 'entrada', mod.id, v, FC.addMes(k, 1), c.formula);
            }
          }
        });
      }
    });
    App.modal({
      titulo: 'Entrada', botoes: botoes, aoAbrir: App.ligarCalc,
      corpo: App.campo('Nome', 'nome', FC.nomeEntrada(S, e)) + App.campoCalc('Valor neste mês', 'valor', e.valor, 'autofocus', e.formula) +
        (mod ? '<label class="check"><input type="checkbox" name="propagar" checked> Usar este valor também nos próximos meses</label>' : '')
    });
  };

  // ---------- importação / backup ----------
  App.escolherArquivo = function (accept, fn) {
    const inp = App.$('#arquivo');
    inp.value = ''; inp.accept = accept;
    inp.onchange = function () {
      const f = inp.files[0]; if (!f) return;
      const r = new FileReader();
      r.onload = function () { fn(String(r.result), f.name); };
      r.onerror = function () { App.toast('Não consegui ler o arquivo'); };
      r.readAsText(f, 'utf-8');
    };
    inp.click();
  };
  App.acts.importarCSV = function () {
    App.escolherArquivo('.csv,text/csv', function (txt) {
      let r;
      try { r = FC.importarPlanilhaCSV(txt, App.S); } catch (e) { App.toast(e.message); return; }
      const fazer = function () {
        App.cur = r.meses[r.meses.length - 1];
        App.tab = 'mes';
        App.substituirEstado(r.estado, true, 'Planilha importada (' + r.meses.length + ' meses)');
        App.toast(r.meses.length + ' meses importados. Confira o total de parcelas em Carro/Empr.');
      };
      if (App.S && Object.keys(App.S.meses).length) App.confirmar('Importar a planilha substitui os dados atuais deste aparelho (' + r.meses.length + ' meses encontrados). Continuar?', fazer, 'Importar');
      else fazer();
    });
  };
  App.acts.importarJSON = function () {
    App.escolherArquivo('.json,application/json', function (txt) {
      let S, avisos = [];
      if (txt.length > 50 * 1024 * 1024) { App.toast('Backup grande demais (máximo 50 MB)'); return; }
      // AIS-FC-09: confere tipos, limites, datas, IDs, URLs e MIME types antes de usar qualquer coisa do arquivo
      try {
        const o = JSON.parse(txt);
        if (!o || typeof o !== 'object' || Array.isArray(o) || !o.meses || typeof o.meses !== 'object') throw new Error();
        const r = FC.sanearEstado(o); S = r.S; avisos = r.avisos;
      } catch (e) { App.toast('Arquivo de backup inválido'); return; }
      App.confirmar('Restaurar o backup substitui os dados atuais (' + Object.keys(S.meses).length + ' meses' + (avisos.length ? ', ' + avisos.length + ' ajuste(s) de segurança no arquivo' : '') + '). Continuar?', function () {
        App.substituirEstado(S, true, 'Backup restaurado' + (avisos.length ? ' (' + avisos.length + ' ajuste(s) de segurança)' : '')); App.toast('Backup restaurado');
      }, 'Restaurar');
    });
  };
  App.acts.exportarJSON = function () {
    const blob = new Blob([JSON.stringify(App.S, null, 1)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'financas-casa-backup-' + App.hojeISO() + '.json';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 2000);
  };
  App.acts.comecarZero = function () { App.substituirEstado(FC.estadoVazio(), true, 'Começou do zero'); App.toast('Pronto! Comece adicionando entradas e contas.'); };

  // ---------- eventos globais ----------
  // ações permitidas no modo visualização (o resto é bloqueado)
  const LIVRES_LEITURA = ['tab', 'mesAnt', 'mesProx', 'mais', 'abrirConta', 'abrirEntrada', 'selCartao', 'histFaturas', 'conferirPdf', 'notasItem', 'notaBaixar', 'abrirReemb', 'reembFase', 'reembDesbloquear', 'syncRecBaixar', 'irMes', 'avisos', 'zoom', 'dashPill', 'hMes', 'hTipo', 'hMais', 'hExportar', 'sairLeitura', 'atualizarLeitura', 'notifAtivar', 'syncSenha', 'syncChave'];
  document.addEventListener('click', function (ev) {
    const el = ev.target.closest('[data-act]');
    if (!el || el.closest('#modal')) return;
    if (App.leitura && LIVRES_LEITURA.indexOf(el.dataset.act) < 0) { ev.preventDefault(); App.toast('Somente visualização'); return; }
    const fn = App.acts[el.dataset.act];
    if (fn) { ev.preventDefault(); fn(el, ev); }
  });
  document.addEventListener('change', function (ev) {
    const el = ev.target.closest('[data-chg]');
    if (App.leitura && el && ['dashAno', 'hAno', 'hBusca', 'aluguelConta'].indexOf(el.dataset.chg) < 0) { App.toast('Somente visualização'); App.render(); return; }
    if (el && !el.closest('#modal') && App.chg[el.dataset.chg]) App.chg[el.dataset.chg](el, ev);
  });
  document.addEventListener('keydown', function (ev) {
    if (ev.key === 'Escape' && !App.$('#modalFundo').hidden) App.fecharModal();
    if (ev.key === 'Enter' && ev.target.matches && ev.target.matches('[data-chg]') && ev.target.tagName === 'INPUT') ev.target.blur();
  });
})();
