/* Finanças Casa — inicialização */
(function () {
  'use strict';
  const App = window.App, FC = window.FC;
  App.carregar();
  window.Sync.ligarAcoes();
  document.getElementById('mesPicker').addEventListener('change', function (ev) {
    if (/^\d{4}-\d{2}$/.test(ev.target.value)) { App.cur = ev.target.value; App.render(); }
  });
  if (!/^\d{4}-\d{2}$/.test(App.cur)) App.cur = FC.hojeKey();

  // Mantém o lugar da tela: depois de pagar, lançar ou editar, a página e as listas com rolagem ficam onde estavam.
  // (Só a troca de aba volta para o topo, porque App.acts.tab rola para o início de propósito.)
  function chave(el, raiz) {
    if (el.id) return '#' + el.id;
    const c = (el.className && typeof el.className === 'string' ? el.className.trim().split(/\s+/)[0] : '');
    if (!c) return null;
    const lst = raiz.querySelectorAll('.' + c);
    return '.' + c + '|' + Array.prototype.indexOf.call(lst, el);
  }
  function achar(k, raiz) {
    if (k[0] === '#') return raiz.querySelector(k);
    const p = k.split('|');
    return raiz.querySelectorAll(p[0])[+p[1]] || null;
  }
  App.lembrarRolagem = function (raiz) {
    const out = [];
    raiz.querySelectorAll('.tabela-wrap, .cartao-tabs, .chips.rolar, .filtros, .pill-mes, .lista, .t-tab, .zoom-lado, [data-rola]').forEach(function (el) {
      if (el.scrollTop || el.scrollLeft) { const k = chave(el, raiz); if (k) out.push([k, el.scrollTop, el.scrollLeft]); }
    });
    return out;
  };
  App.voltarRolagem = function (raiz, lst) {
    lst.forEach(function (x) { const el = achar(x[0], raiz); if (el) { el.scrollTop = x[1]; el.scrollLeft = x[2]; } });
  };
  const renderBase = App.render;
  App.render = function () {
    const main = document.getElementById('app');
    const y = window.scrollY, internas = App.lembrarRolagem(main);
    main.style.minHeight = main.offsetHeight + 'px'; // não encolhe a página no meio do redesenho
    renderBase();
    App.voltarRolagem(main, internas);
    main.style.minHeight = '';
    window.scrollTo(window.scrollX, y);
  };
  App.render();
  window.Sync.iniciar();
  setTimeout(function () { if (App.notificarPendencias) App.notificarPendencias(false); }, 1500);
  // tenta de novo apagar Gists de anexos que ficaram pela metade (AIS-FC-08)
  setTimeout(function () { if (App.notas && App.notas.orfaos.lista().length) App.notas.orfaos.limpar().catch(function () {}); }, 5000);
  // pede ao navegador para não apagar os dados sozinho
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(function () {});
  if ('serviceWorker' in navigator && window.isSecureContext) {
    navigator.serviceWorker.register('sw.js').catch(function () { /* sem modo offline */ });
  }
})();
