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
  App.render();
  window.Sync.iniciar();
  if ('serviceWorker' in navigator && location.protocol === 'https:') {
    navigator.serviceWorker.register('sw.js').catch(function () { /* sem modo offline */ });
  }
})();
