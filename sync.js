/* Finanças Casa — sincronização PC ↔ celular por um Gist secreto do GitHub.
   O token fica só no localStorage de cada aparelho; nunca vai para o código do site. */
(function () {
  'use strict';
  const CHAVE = 'financasCasa.sync';
  const ARQ = 'financas-casa.json';
  const API = 'https://api.github.com';

  const Sync = window.Sync = { cfg: {}, status: 'off', msg: 'Sincronização desligada', ocupado: false };
  try { Sync.cfg = JSON.parse(localStorage.getItem(CHAVE) || '{}') || {}; } catch (e) { Sync.cfg = {}; }
  if (Sync.cfg.auto == null) Sync.cfg.auto = true;

  // Modo visualização: só o ID do Gist (Gist secreto pode ser lido sem token; gravar não dá)
  Sync.conectarLeitura = function (gistId) {
    Sync.cfg = { gistId: gistId, leitura: true, auto: true, remotoEm: 0 };
    Sync.salvarCfg();
  };
  let lendo = false;
  Sync.baixarLeitura = async function (forcar) {
    const App = window.App;
    if (!Sync.cfg.leitura || !Sync.cfg.gistId || lendo) return false;
    lendo = true;
    try {
      Sync.setStatus('pend', 'Atualizando…');
      // o GitHub guarda por ~1 min a resposta de quem lê sem chave: o parâmetro de tempo pede sempre a versão mais nova
      const r = await fetch(API + '/gists/' + encodeURIComponent(Sync.cfg.gistId) + '?_=' + Date.now(), { headers: { Accept: 'application/vnd.github+json' }, cache: 'no-store' });
      if (!r.ok) throw new Error('GitHub ' + r.status);
      const g = await r.json(), f = g.files && g.files[ARQ];
      if (!f) throw new Error('sem dados');
      const txt = f.truncated && f.raw_url ? await (await fetch(f.raw_url, { cache: 'no-store' })).text() : f.content;
      const rem = JSON.parse(txt);
      if (rem.config) delete rem.config.wa; // telefone e chave do WhatsApp não ficam no aparelho de visualização
      if (forcar || !App.S || (rem.atualizadoEm || 0) !== (App.S.atualizadoEm || 0)) App.substituirEstado(rem, false);
      Sync.cfg.ultimo = Date.now(); Sync.salvarCfg();
      Sync.setStatus('ok', 'Atualizado ' + new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }));
      return true;
    } catch (e) {
      Sync.setStatus('erro', 'Não consegui atualizar: ' + e.message);
      return false;
    } finally { lendo = false; }
  };
  Sync.conectar = function (token, gistId) {
    Sync.cfg = { token: token, gistId: gistId, auto: true, remotoEm: 0, viaSenha: true };
    Sync.salvarCfg();
    Sync.setStatus('pend', 'Conectando…');
  };
  Sync.salvarCfg = function () { try { localStorage.setItem(CHAVE, JSON.stringify(Sync.cfg)); } catch (e) { /* ignore */ } };
  Sync.configurado = function () { return !!(Sync.cfg.token && Sync.cfg.gistId); };
  Sync.setStatus = function (st, msg) {
    Sync.status = st; Sync.msg = msg;
    const b = document.getElementById('syncBadge');
    if (b) {
      b.className = 'live ' + ({ ok: 'ok', pend: 'pend', erro: 'erro' }[st] || '');
      b.title = msg;
      const sp = b.querySelector('span');
      if (sp) sp.textContent = Sync.cfg.leitura ? (st === 'erro' ? 'ERRO' : 'LEITURA') : ({ ok: 'SYNC', pend: 'ENVIANDO', erro: 'ERRO' }[st] || 'LOCAL');
    }
    const el = document.getElementById('syncMsg');
    if (el) el.textContent = msg;
  };

  async function api(metodo, caminho, corpo) {
    const r = await fetch(API + caminho, {
      method: metodo,
      headers: { 'Accept': 'application/vnd.github+json', 'Authorization': 'Bearer ' + Sync.cfg.token, 'X-GitHub-Api-Version': '2022-11-28', 'Content-Type': 'application/json' },
      body: corpo ? JSON.stringify(corpo) : undefined,
      cache: 'no-store'
    });
    if (!r.ok) {
      let det = '';
      try { det = (await r.json()).message || ''; } catch (e) { /* sem corpo */ }
      const msgs = { 401: 'token inválido ou vencido', 403: 'token sem permissão de gist', 404: 'Gist não encontrado (confira o ID e o token)' };
      throw new Error(msgs[r.status] || ('GitHub ' + r.status + ' ' + det));
    }
    return r.status === 204 ? null : r.json();
  }
  async function lerRemoto() {
    const g = await api('GET', '/gists/' + encodeURIComponent(Sync.cfg.gistId));
    const f = g.files && g.files[ARQ];
    if (!f) return null;
    let txt = f.content;
    if (f.truncated && f.raw_url) txt = await (await fetch(f.raw_url, { cache: 'no-store' })).text();
    try { return JSON.parse(txt); } catch (e) { throw new Error('O arquivo no Gist está corrompido'); }
  }
  function conteudo() { return JSON.stringify(window.App.S); }

  Sync.criarGist = async function () {
    const g = await api('POST', '/gists', { description: 'Finanças Casa (dados do app)', public: false, files: { [ARQ]: { content: conteudo() } } });
    Sync.cfg.gistId = g.id; Sync.cfg.remotoEm = window.App.S.atualizadoEm || 0; Sync.cfg.ultimo = Date.now();
    Sync.salvarCfg();
    return g.id;
  };

  function perguntarConflito(remoto) {
    return new Promise(function (res) {
      const App = window.App;
      const dt = function (t) { return t ? new Date(t).toLocaleString('pt-BR') : '—'; };
      App.modal({
        titulo: 'Os dois aparelhos mudaram',
        corpo: '<p>Este aparelho tem alterações que ainda não foram enviadas, e o GitHub também recebeu alterações de outro aparelho.</p>' +
          '<p class="nota">Aqui: ' + dt(App.S.atualizadoEm) + ' · GitHub: ' + dt(remoto.atualizadoEm) + '</p><p>Qual versão você quer manter?</p>',
        botoes: [
          { txt: 'Manter a do GitHub', acao: function () { res('remoto'); } },
          { txt: 'Manter a deste aparelho', cls: 'pri', principal: true, acao: function () { res('local'); } }
        ]
      });
    });
  }

  // Envia os dados locais. Antes confere se o GitHub não tem algo mais novo de outro aparelho.
  Sync.enviar = async function (forcar) {
    const App = window.App;
    if (!Sync.cfg.token || !App.S || Sync.ocupado) return;
    Sync.ocupado = true;
    try {
      Sync.setStatus('pend', 'Enviando…');
      if (!Sync.cfg.gistId) { await Sync.criarGist(); Sync.setStatus('ok', 'Gist criado e dados enviados'); return; }
      if (!forcar) {
        const rem = await lerRemoto();
        if (rem && (rem.atualizadoEm || 0) > (Sync.cfg.remotoEm || 0) && (rem.atualizadoEm || 0) !== (App.S.atualizadoEm || 0)) {
          const escolha = await perguntarConflito(rem);
          if (escolha === 'remoto') { aplicarRemoto(rem); return; }
          App.S.log = unirLog(App.S.log, rem.log);
        }
      }
      await api('PATCH', '/gists/' + encodeURIComponent(Sync.cfg.gistId), { files: { [ARQ]: { content: conteudo() } } });
      Sync.cfg.remotoEm = App.S.atualizadoEm || 0; Sync.cfg.ultimo = Date.now(); Sync.salvarCfg();
      Sync.setStatus('ok', 'Sincronizado ' + new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }));
    } catch (e) {
      Sync.setStatus('erro', 'Erro ao enviar: ' + e.message);
    } finally { Sync.ocupado = false; }
  };

  // Junta os históricos de alterações dos dois lados (nada se perde, mesmo escolhendo uma versão)
  function unirLog(a, b) {
    const vistos = {}, out = [];
    (a || []).concat(b || []).forEach(function (e) { const k = e.t + '|' + e.txt; if (!vistos[k]) { vistos[k] = 1; out.push(e); } });
    return out.sort(function (x, y) { return x.t - y.t; });
  }
  Sync.unirLog = unirLog;
  function semAlteracoes(S) { return !S || !(S.log || []).some(function (e) { return e.tipo !== 'sistema'; }); }

  function aplicarRemoto(rem) {
    Sync.cfg.remotoEm = rem.atualizadoEm || 0; Sync.cfg.ultimo = Date.now(); Sync.salvarCfg();
    if (window.App.S) rem.log = unirLog(rem.log, window.App.S.log);
    window.App.substituirEstado(rem, false);
    Sync.setStatus('ok', 'Dados baixados do GitHub ' + new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }));
  }

  // Baixa do GitHub se lá estiver mais novo; se aqui estiver mais novo, envia.
  Sync.baixar = async function (forcar) {
    const App = window.App;
    if (!Sync.configurado() || Sync.ocupado) return;
    Sync.ocupado = true;
    let enviarDepois = false;
    try {
      Sync.setStatus('pend', 'Verificando GitHub…');
      const rem = await lerRemoto();
      if (!rem) { enviarDepois = true; return; }
      const loc = App.S ? (App.S.atualizadoEm || 0) : -1;
      const base = Sync.cfg.remotoEm || 0;
      const remT = rem.atualizadoEm || 0;
      if (forcar || !App.S) { aplicarRemoto(rem); return; }
      if (remT === loc) { Sync.cfg.remotoEm = remT; Sync.salvarCfg(); Sync.setStatus('ok', 'Tudo sincronizado'); return; }
      // Gist recém-criado (semente): a versão deste aparelho vale, só herda a configuração do WhatsApp
      if (remT <= 1 && App.S) {
        App.S.config = App.S.config || {};
        if (!App.S.config.wa && rem.config && rem.config.wa) App.S.config.wa = rem.config.wa;
        App.S.atualizadoEm = Date.now(); App.salvar(false);
        enviarDepois = true; return;
      }
      // aparelho sem nada lançado: pega a versão do GitHub sem perguntar
      if (remT > base && semAlteracoes(App.S)) { aplicarRemoto(rem); return; }
      if (remT > base && loc > base) {
        Sync.ocupado = false;
        const escolha = await perguntarConflito(rem);
        if (escolha === 'remoto') aplicarRemoto(rem);
        else { App.S.log = unirLog(App.S.log, rem.log); await Sync.enviar(true); }
        return;
      }
      if (remT > base) aplicarRemoto(rem);
      else if (loc > base) enviarDepois = true;
      else Sync.setStatus('ok', 'Tudo sincronizado');
    } catch (e) {
      Sync.setStatus('erro', 'Erro ao baixar: ' + e.message);
    } finally {
      Sync.ocupado = false;
      if (enviarDepois) Sync.enviar(true);
    }
  };

  let t = null;
  Sync.agendar = function () {
    if (Sync.cfg.leitura) return;
    if (!Sync.configurado() || !Sync.cfg.auto) { if (Sync.configurado()) Sync.setStatus('pend', 'Alterações não enviadas'); return; }
    Sync.setStatus('pend', 'Alterações a enviar…');
    clearTimeout(t); t = setTimeout(function () { Sync.enviar(); }, 2500);
  };

  let ultimaVerif = 0;
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'visible' && Sync.cfg.leitura && Date.now() - ultimaVerif > 20000) { ultimaVerif = Date.now(); Sync.baixarLeitura(); return; }
    if (document.visibilityState === 'visible' && Sync.configurado() && Sync.cfg.auto && Date.now() - ultimaVerif > 20000) {
      ultimaVerif = Date.now(); Sync.baixar();
    }
  });
  window.addEventListener('pagehide', function () {
    // tenta não perder alterações pendentes ao fechar a aba
    if (t && Sync.configurado()) { clearTimeout(t); t = null; Sync.enviar(true); }
  });

  Sync.iniciar = function () {
    if (Sync.cfg.leitura) {
      ultimaVerif = Date.now(); Sync.baixarLeitura();
      setInterval(function () { if (document.visibilityState === 'visible') Sync.baixarLeitura(); }, 5 * 60 * 1000);
      return;
    }
    if (Sync.configurado()) { Sync.setStatus('ok', 'Conectado'); if (Sync.cfg.auto) { ultimaVerif = Date.now(); Sync.baixar(); } }
    else Sync.setStatus('off', 'Sincronização desligada');
  };

  // ---------- bloco da aba Ajustes ----------
  Sync.temViaSenha = function () { return !!(window.DADOS_CRIPT && window.DADOS_CRIPT.sync); };
  Sync.html = function () {
    const App = window.App, c = Sync.cfg;
    if (Sync.temViaSenha()) {
      const ult = c.ultimo ? new Date(c.ultimo).toLocaleString('pt-BR') : '—';
      return '<div class="card" id="cfgSync"><h3>Sincronização entre aparelhos</h3>' +
        (Sync.configurado()
          ? '<p><span class="tag ok">ligada</span> Tudo o que você fizer aqui vai para o GitHub e aparece nos outros aparelhos.</p><p class="nota" id="syncMsg">' + App.esc(Sync.msg) + ' · último envio/recebimento: ' + ult + '</p>' +
            '<div class="linha-btns"><button class="btn pri" data-act="syncAgora">🔄 Sincronizar agora</button><button class="btn perigo" data-act="syncSair">Desligar neste aparelho</button></div>'
          : '<p><span class="tag bad">desligada neste aparelho</span> Digite a senha para ligar.</p><div class="linha-btns"><button class="btn pri" data-act="syncSenha">🔑 Ligar com a senha</button></div>') + '</div>';
    }
    return '<div class="card"><h3>Sincronizar PC e celular (GitHub Gist)</h3>' +
      '<p class="nota" id="syncMsg">' + App.esc(Sync.msg) + '</p>' +
      '<div class="form-linha">' +
      '<label class="campo"><span>Token do GitHub (só permissão "gist")</span><input id="syncToken" type="password" value="' + App.esc(c.token || '') + '" placeholder="ghp_..." autocomplete="off"></label>' +
      '<label class="campo"><span>ID do Gist (vazio = criar um novo)</span><input id="syncGist" value="' + App.esc(c.gistId || '') + '" placeholder="criado automaticamente"></label></div>' +
      '<label class="check" style="margin:8px 0"><input type="checkbox" id="syncAuto"' + (c.auto ? ' checked' : '') + '> Sincronizar sozinho (ao abrir e a cada alteração)</label>' +
      '<div class="linha-btns"><button class="btn pri" data-act="syncConectar">Salvar e conectar</button>' +
      '<button class="btn" data-act="syncEnviar">⬆ Enviar agora</button><button class="btn" data-act="syncBaixar">⬇ Baixar agora</button>' +
      '<button class="btn perigo" data-act="syncSair">Desconectar</button></div>' + '</div>';
  };

  function lerCampos() {
    Sync.cfg.token = (document.getElementById('syncToken').value || '').trim();
    Sync.cfg.gistId = (document.getElementById('syncGist').value || '').trim().replace(/^.*gist\.github\.com\/(?:[^/]+\/)?/, '').replace(/[^a-f0-9]/gi, '');
    Sync.cfg.auto = document.getElementById('syncAuto').checked;
  }
  function depoisDeIniciar() {
    const App = window.App;
    App.acts.syncConectar = async function () {
      lerCampos();
      if (!Sync.cfg.token) { App.toast('Cole o token'); return; }
      Sync.cfg.remotoEm = 0; Sync.salvarCfg();
      if (!Sync.cfg.gistId) {
        if (!App.S) { App.toast('Sem dados aqui. Para usar dados de outro aparelho, cole o ID do Gist.'); return; }
        try { Sync.setStatus('pend', 'Criando Gist…'); const id = await Sync.criarGist(); Sync.setStatus('ok', 'Conectado. ID do Gist: ' + id); App.render(); App.toast('Gist criado. Use este ID no celular: ' + id); }
        catch (e) { Sync.setStatus('erro', 'Erro: ' + e.message); }
      } else {
        await Sync.baixar(!App.S);
        App.render();
      }
    };
    App.acts.syncEnviar = function () { lerCampos(); Sync.salvarCfg(); Sync.enviar(); };
    App.acts.syncBaixar = function () {
      lerCampos(); Sync.salvarCfg();
      App.confirmar('Baixar do GitHub substitui os dados deste aparelho. Continuar?', function () { Sync.baixar(true); }, 'Baixar');
    };
    App.acts.syncSair = function () {
      App.confirmar('Desconectar remove o token deste aparelho (os dados continuam aqui e no Gist).', function () {
        Sync.cfg = { auto: true }; Sync.salvarCfg(); Sync.setStatus('off', 'Sincronização desligada'); App.render();
      }, 'Desconectar');
    };
  }
  function pedirSenhaSync() {
    const App = window.App;
    App.modal({
      titulo: 'Ligar sincronização',
      corpo: '<p>Digite a senha do app. Este aparelho passa a enviar e receber os dados dos outros.</p><input class="inp" name="senha" type="password" placeholder="Senha" autofocus>',
      botoes: [{ txt: 'Agora não' }, { txt: 'Ligar', cls: 'pri', principal: true, acao: function (d) {
        App.conectarComSenha(d.senha).then(function (ok) {
          if (!ok) { App.toast('Sincronização não disponível'); return; }
          App.fecharModal(); App.render(); App.toast('Sincronização ligada');
        }).catch(function () { App.toast('Senha incorreta'); });
        return false;
      } }]
    });
  }
  Sync.ligarAcoes = function () {
    depoisDeIniciar();
    const App = window.App;
    App.acts.syncSenha = pedirSenhaSync;
    App.acts.syncAgora = function () { Sync.baixar().then(function () { App.render(); }); };
    // aparelho que já tinha dados mas ainda não sincroniza: faixa pedindo a senha
    const r = App.render;
    App.render = function () {
      r();
      if (App.S && App.tab === 'mes' && Sync.temViaSenha() && !Sync.configurado()) {
        App.$('#app').insertAdjacentHTML('afterbegin', '<button class="faixa-alerta" data-act="syncSenha"><span class="faixa-ico">⟳</span><span><b>Ligue a sincronização</b></span><span class="faixa-seta">›</span></button>');
      }
    };
  };
})();
