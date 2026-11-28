/* Finanças Casa — avisos de contas vencidas / perto de vencer (sino, faixa, notificação do navegador, WhatsApp) */
(function () {
  'use strict';
  const FC = window.FC, App = window.App;
  const JANELA_SINO = 3;   // dias para o sino e a faixa
  const JANELA_PAINEL = 7; // dias para o painel

  function cfgWa() { return (App.S && App.S.config && App.S.config.wa) || {}; }
  function pend(j) { return App.S ? FC.pendencias(App.S, App.hojeISO(), j) : []; }
  function soNumeros(s) { return String(s || '').replace(/\D/g, ''); }

  // ---------- sino + faixa (depois de cada render) ----------
  const renderOrig = App.render;
  App.render = function () {
    renderOrig();
    const lst = pend(JANELA_SINO);
    const n = App.$('#sinoN'), b = App.$('#sino');
    if (n) { n.hidden = !lst.length; n.textContent = lst.length; }
    if (b) b.classList.toggle('alerta', lst.some(function (x) { return x.dias <= 1; }));
    if (App.S && App.tab === 'mes' && lst.length) {
      const venc = lst.filter(function (x) { return x.dias < 0; }).length, hoje = lst.filter(function (x) { return x.dias === 0; }).length;
      const tot = lst.reduce(function (s, x) { return s + x.valor; }, 0);
      const partes = [];
      if (venc) partes.push(venc + ' vencida' + (venc > 1 ? 's' : ''));
      if (hoje) partes.push(hoje + ' vence' + (hoje > 1 ? 'm' : '') + ' hoje');
      const resto = lst.length - venc - hoje;
      if (resto) partes.push(resto + ' vence' + (resto > 1 ? 'm' : '') + ' em até ' + JANELA_SINO + ' dias');
      const faixa = '<button class="faixa-alerta' + (venc || hoje ? ' forte' : '') + '" data-act="avisos"><span class="faixa-ico">!</span>' +
        '<span><b>' + partes.join(' · ') + '</b><small>' + App.fmt(tot) + ' para pagar · toque para ver</small></span><span class="faixa-seta">›</span></button>';
      const main = App.$('#app');
      main.insertAdjacentHTML('afterbegin', faixa);
    }
  };

  // ---------- painel de avisos ----------
  App.acts.avisos = function () {
    const lst = pend(JANELA_PAINEL);
    const wa = cfgWa();
    const linhas = lst.map(function (x) {
      return '<div class="item ' + x.nivel + '">' + App.dataBadge(x.ct.venc) +
        '<div style="min-width:0"><div class="nome">' + App.esc(x.nome) + '</div><div class="sub"><span class="tag prazo">' + App.textoPrazo(x.dias) + '</span><span>' + FC.nomeMesCurto(x.k) + '</span></div></div>' +
        '<div class="valor">' + App.fmt(x.valor) + '</div>' +
        '<button type="button" class="btn-pagar" data-pagar-k="' + x.k + '" data-pagar-id="' + x.ct.id + '" title="Marcar como paga">✓</button></div>';
    }).join('');
    App.modal({
      titulo: lst.length ? 'Contas para pagar (' + lst.length + ')' : 'Nenhuma conta perto de vencer',
      corpo: (lst.length ? '<div class="lista">' + linhas + '</div>' : '<div class="vazio">Nada vencido nem vencendo nos próximos ' + JANELA_PAINEL + ' dias ✓</div>') +
        '<div class="linha-btns" style="margin-top:4px">' +
        (lst.length ? '<a class="btn ok" id="btnWa" target="_blank" rel="noopener" href="' + linkWa(wa.fone) + '">Enviar no WhatsApp</a>' : '') +
        (notifSuportada() && Notification.permission !== 'granted' ? '<button type="button" class="btn" id="btnNotif">🔔 Ativar avisos do navegador</button>' : '') +
        '<button type="button" class="btn" id="btnCfgWa">⚙️ WhatsApp automático</button></div>',
      aoAbrir: function (f) {
        f.querySelectorAll('[data-pagar-id]').forEach(function (b) {
          b.onclick = function (ev) {
            ev.preventDefault(); ev.stopPropagation();
            const m = App.S.meses[b.dataset.pagarK], ct = m && m.contas.find(function (c) { return c.id === b.dataset.pagarId; });
            if (!ct) return;
            App.mudar(function () { App.definirPago(ct, true); });
            App.acts.avisos();
          };
        });
        const bn = f.querySelector('#btnNotif');
        if (bn) bn.onclick = function (ev) { ev.preventDefault(); pedirPermissao(); };
        const bc = f.querySelector('#btnCfgWa');
        if (bc) bc.onclick = function (ev) { ev.preventDefault(); App.fecharModal(); App.tab = 'ajustes'; App.ui.irPara = 'cfgWa'; App.render(); };
      },
      botoes: [{ txt: 'Fechar', principal: true }]
    });
  };

  function linkWa(fone) {
    const txt = FC.textoLembrete(App.S, App.hojeISO(), JANELA_PAINEL) || 'Finanças Casa: nenhuma conta perto de vencer.';
    return 'https://wa.me/' + soNumeros(fone) + '?text=' + encodeURIComponent(txt);
  }

  // ---------- notificação do navegador (1x por dia, ao abrir o app) ----------
  function notifSuportada() { return 'Notification' in window; }
  function pedirPermissao() {
    if (!notifSuportada()) { App.toast('Este navegador não tem avisos. No iPhone, instale o app na tela inicial primeiro.'); return; }
    Notification.requestPermission().then(function (p) {
      if (p === 'granted') { App.toast('Avisos ativados'); notificar(true); App.fecharModal(); }
      else App.toast('Avisos bloqueados no navegador');
    });
  }
  function notificar(forcar) {
    if (!App.S || !notifSuportada() || Notification.permission !== 'granted') return;
    const hoje = App.hojeISO();
    if (!forcar && App.ui.ultimoAviso === hoje) return;
    const lst = pend(JANELA_SINO);
    if (!lst.length) return;
    App.ui.ultimoAviso = hoje; App.salvarUI();
    const corpo = lst.slice(0, 5).map(function (x) { return x.nome + ' ' + App.fmt(x.valor) + ' · ' + App.textoPrazo(x.dias); }).join('\n');
    const titulo = lst.length + ' conta' + (lst.length > 1 ? 's' : '') + ' para pagar';
    const op = { body: corpo, icon: 'icon-192.png', badge: 'icon-192.png', tag: 'financas-avisos', renotify: true };
    if (navigator.serviceWorker && navigator.serviceWorker.ready && location.protocol === 'https:') {
      navigator.serviceWorker.ready.then(function (r) { r.showNotification(titulo, op); }).catch(function () { try { new Notification(titulo, op); } catch (e) { /* sem aviso */ } });
    } else { try { new Notification(titulo, op); } catch (e) { /* sem aviso */ } }
  }
  App.notificarPendencias = notificar;

  // ---------- WhatsApp automático (CallMeBot + GitHub Actions) ----------
  window.Avisos = {
    htmlAjustes: function () {
      const wa = cfgWa();
      const sync = window.Sync && window.Sync.configurado();
      return '<div class="card" id="cfgWa"><h3>Avisos no WhatsApp</h3>' +
        '<div class="form-linha"><label class="campo"><span>Seu WhatsApp (com DDI e DDD)</span><input class="inp" id="waFone" inputmode="tel" placeholder="+55 11 91234-5678" value="' + App.esc(wa.fone || '') + '"></label>' +
        '<label class="campo"><span>Chave do CallMeBot (apikey)</span><input class="inp" id="waKey" type="password" autocomplete="off" placeholder="1234567" value="' + App.esc(wa.apikey || '') + '"></label></div>' +
        '<div class="form-linha" style="margin-top:8px"><label class="campo"><span>Avisar com quantos dias de antecedência</span><input class="inp" id="waJanela" inputmode="numeric" value="' + App.esc(wa.janela || 3) + '"></label>' +
        '<label class="check" style="align-self:end;padding-bottom:10px"><input type="checkbox" id="waAuto"' + (wa.auto !== false ? ' checked' : '') + '> Mensagem automática todo dia às 8h</label></div>' +
        '<div class="linha-btns" style="margin-top:8px"><button class="btn pri" data-act="waSalvar">Salvar</button><button class="btn" data-act="waTestar">Enviar teste agora</button>' +
        (notifSuportada() ? '<button class="btn" data-act="notifAtivar">🔔 ' + (Notification.permission === 'granted' ? 'Avisos do navegador ativos' : 'Ativar avisos do navegador') + '</button>' : '') + '</div>' +
        '<p class="nota" style="margin-top:8px">Status do automático: ' + (sync ? (wa.fone && wa.apikey ? (wa.auto !== false ? '<b class="pos">ativo, todo dia às 8h</b>' : 'desligado') : 'falta o telefone e a chave (passos 1 e 2)') : '<b class="neg">ligue a sincronização acima</b> (o robô lê seus dados do Gist)') + '</p>' +
        '<details><summary><b>Como ativar (1 vez)</b></summary><ol class="nota">' +
        '<li>Abra <a href="https://www.callmebot.com/blog/free-api-whatsapp-messages/" target="_blank" rel="noopener">callmebot.com</a>, salve o número do CallMeBot nos contatos e mande para ele, pelo WhatsApp, a frase <code>I allow callmebot to send me messages</code>. Ele responde com a sua <b>apikey</b>.</li>' +
        '<li>Cole seu número e a apikey aqui, salve e toque em <b>Enviar teste agora</b>.</li>' +
        '<li>Pronto: com a sincronização ligada, o robô do GitHub manda todo dia às 8h a lista do que está vencido ou vencendo (só quando tem algo).</li>' +
        '</ol><p class="nota">A mensagem passa pelo serviço gratuito CallMeBot (nome da conta, valor e data). O telefone e a chave ficam só nos seus aparelhos e no seu Gist secreto, nunca no site.</p></details></div>';
    }
  };
  function lerWa() {
    return { fone: (App.$('#waFone').value || '').trim(), apikey: (App.$('#waKey').value || '').trim(), janela: Math.min(30, Math.max(0, parseInt(App.$('#waJanela').value, 10) || 3)), auto: App.$('#waAuto').checked };
  }
  App.acts.waSalvar = function () {
    const wa = lerWa();
    if (wa.fone && soNumeros(wa.fone).length < 12) { App.toast('Use o número com DDI e DDD, ex.: +55 11 91234-5678'); return; }
    App.mudar(function (S) { S.config.wa = wa; });
    App.toast('WhatsApp salvo');
  };
  App.acts.waTestar = function () {
    const wa = lerWa();
    if (!wa.fone || !wa.apikey) { App.toast('Preencha o número e a apikey'); return; }
    const txt = FC.textoLembrete(App.S, App.hojeISO(), wa.janela) || 'Finanças Casa: teste OK. Nenhuma conta vencendo nos próximos ' + wa.janela + ' dias ✅';
    const url = 'https://api.callmebot.com/whatsapp.php?phone=' + encodeURIComponent('+' + soNumeros(wa.fone)) + '&text=' + encodeURIComponent(txt) + '&apikey=' + encodeURIComponent(wa.apikey);
    fetch(url, { mode: 'no-cors' }).then(function () { App.toast('Enviado. Confira o WhatsApp em alguns segundos.'); })
      .catch(function () { App.toast('Não consegui enviar. Confira a internet.'); });
  };
  App.acts.notifAtivar = function () { pedirPermissao(); };

  // rola até a configuração quando vem do painel
  const renderOrig2 = App.render;
  App.render = function () {
    renderOrig2();
    if (App.ui.irPara) { const el = document.getElementById(App.ui.irPara); App.ui.irPara = null; if (el) setTimeout(function () { el.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, 50); }
  };
  document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'visible') notificar(false); });
})();
