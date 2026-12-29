/* Finanças Casa — sincronização PC ↔ celular por um Gist secreto do GitHub.
   O token fica só no localStorage de cada aparelho; nunca vai para o código do site.

   Regras (AIS-FC-02/03, 29/12/2026):
   - A revisão é a versão que o PRÓPRIO GitHub dá a cada gravação (history[0].version). Nada depende do relógio do aparelho.
   - Toda alteração local entra numa fila durável (cfg.pendente + o estado salvo no aparelho) até o GitHub confirmar.
   - Antes de gravar, relê o GitHub; se ele mudou desde a última sincronização, NÃO grava: abre a tela de conflito.
   - A API de Gist não tem gravação condicional (sem If-Match). Depois de gravar, confere no histórico se outra gravação
     entrou entre a leitura e a escrita; se entrou, guarda as duas versões e abre a tela de conflito.
   - Nunca grava ao fechar a página. O que ficou pendente vai na próxima abertura.
   - Em conflito, as duas versões ficam guardadas neste aparelho (financasCasa.recuperacao) até você escolher.
   - O que vai para o Gist não leva telefone/apikey do WhatsApp e leva os reembolsos cifrados (AIS-FC-05). */
(function () {
  'use strict';
  const CHAVE = 'financasCasa.sync';
  const CHAVE_REC = 'financasCasa.recuperacao';
  const ARQ = 'financas-casa.json';
  const API = 'https://api.github.com';
  const ESPERAS = [5000, 15000, 60000, 300000];
  // Formato 2 (Gist cifrado inteiro, 29/12/2026): a 1ª linha é texto, para que versões antigas do app (que fazem
  // JSON.parse direto) falhem ao ler e NUNCA gravem por cima. Depois vem { v: 2, notasCfg, dados: <AES-GCM> }.
  const PREFIXO2 = 'financas-casa cifrado v2\n';
  // Conteúdo deixado no Gist antigo depois da mudança: quem ler sabe que precisa religar com a senha.
  const MARCA_MUDOU = 'financas-casa mudou de lugar\n';

  const Sync = window.Sync = { cfg: {}, status: 'off', msg: 'Sincronização desligada', ocupado: false, geracao: 0, PREFIXO2: PREFIXO2, MARCA_MUDOU: MARCA_MUDOU };
  try { Sync.cfg = JSON.parse(localStorage.getItem(CHAVE) || '{}') || {}; } catch (e) { Sync.cfg = {}; }
  if (Sync.cfg.auto == null) Sync.cfg.auto = true;
  Sync.salvarCfg = function () { if (window.App && window.App.apagando) return; try { localStorage.setItem(CHAVE, JSON.stringify(Sync.cfg)); } catch (e) { /* ignore */ } };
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
  const hora = function () { return new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }); };

  // ---------- rede ----------
  async function api(metodo, caminho, corpo, semToken) {
    const h = { 'Accept': 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' };
    if (!semToken) h.Authorization = 'Bearer ' + Sync.cfg.token;
    if (corpo) h['Content-Type'] = 'application/json';
    let r;
    try { r = await fetch(API + caminho + (semToken ? (caminho.indexOf('?') < 0 ? '?' : '&') + '_=' + Date.now() : ''), { method: metodo, headers: h, body: corpo ? JSON.stringify(corpo) : undefined, cache: 'no-store' }); }
    catch (e) { const er = new Error('sem conexão com o GitHub'); er.rede = true; throw er; }
    if (!r.ok) {
      let det = '';
      try { det = (await r.json()).message || ''; } catch (e) { /* sem corpo */ }
      const msgs = { 401: 'token inválido ou vencido', 403: 'token sem permissão de gist', 404: 'Gist não encontrado (confira o ID e o token)' };
      const er = new Error(msgs[r.status] || ('GitHub ' + r.status + ' ' + det));
      er.status = r.status;
      if (!semToken && (r.status === 401 || r.status === 403)) er.token = true; // token trocado/revogado: religar com a senha
      throw er;
    }
    return r.status === 204 ? null : r.json();
  }
  // Lê o Gist (a versão atual ou uma versão antiga) e devolve { estado, versao, anterior }
  async function lerRemoto(versao, semToken) {
    const g = await api('GET', '/gists/' + encodeURIComponent(Sync.cfg.gistId) + (versao ? '/' + encodeURIComponent(versao) : ''), null, semToken);
    const hist = g.history || [];
    const v = versao || (hist[0] && hist[0].version) || null;
    const f = g.files && g.files[ARQ];
    if (!f) return { estado: null, versao: v };
    let txt = f.content;
    if (f.truncated && f.raw_url) { try { txt = await (await fetch(f.raw_url, { cache: 'no-store' })).text(); } catch (e) { const er = new Error('sem conexão com o GitHub'); er.rede = true; throw er; } }
    if (txt.indexOf(MARCA_MUDOU) === 0) { const er = new Error('os dados mudaram para um Gist novo'); er.movido = true; throw er; }
    let obj, formato = 1;
    if (txt.indexOf(PREFIXO2) === 0) {
      formato = 2;
      let env;
      try { env = JSON.parse(txt.slice(PREFIXO2.length)); } catch (e) { throw new Error('O arquivo no Gist está corrompido'); }
      obj = await abrirEnvelope(env);
    } else {
      try { obj = JSON.parse(txt); } catch (e) { throw new Error('O arquivo no Gist está corrompido'); }
    }
    return { estado: await Sync.desserializar(obj), versao: v, formato: formato };
  }
  // Abre o formato 2 com a chave das notas (guardada no aparelho ou aberta com a senha desta sessão)
  async function abrirEnvelope(env) {
    const App = window.App, FC = window.FC;
    if (!env || env.v !== 2 || !env.dados) throw new Error('O arquivo no Gist está corrompido');
    const nc = FC.sanearEstado ? FC.sanearEstado({ meses: {}, notasCfg: env.notasCfg }).S.notasCfg : env.notasCfg;
    if (!nc) throw new Error('O arquivo no Gist está corrompido');
    const k = App.notas ? await App.notas.chaveDe(nc) : null;
    if (!k) { const er = new Error('digite a senha para abrir os dados cifrados'); er.chave = true; er.notasCfg = nc; throw er; }
    let obj;
    try { obj = await App.notas.decifrarJSON(k, env.dados); } catch (e) { throw new Error('não consegui abrir os dados cifrados com esta chave'); }
    if (!obj || typeof obj !== 'object') throw new Error('O arquivo no Gist está corrompido');
    if (!obj.notasCfg) obj.notasCfg = nc;
    return obj;
  }
  // Fecha o texto do formato 1 (já sem telefone/apikey) num envelope do formato 2
  Sync.envelopar = async function (texto, notasCfg) {
    const App = window.App;
    const k = notasCfg && App.notas ? await App.notas.chaveDe(notasCfg) : null;
    if (!k) { const e = new Error('Para sincronizar, abra a proteção das notas com a senha'); e.semChave = true; throw e; }
    const dados = await App.notas.cifrarJSON(k, JSON.parse(texto), notasCfg.salt);
    return PREFIXO2 + JSON.stringify({ v: 2, notasCfg: notasCfg, dados: dados });
  };

  // ---------- o que vai para o Gist ----------
  // Tira telefone/apikey do WhatsApp (ficam só no aparelho) e cifra os reembolsos com a chave das notas (AIS-FC-05).
  Sync.serializar = async function (S) {
    const c = JSON.parse(JSON.stringify(S));
    if (c.config && c.config.wa) c.config.wa = { auto: c.config.wa.auto !== false, janela: Number.isFinite(+c.config.wa.janela) ? +c.config.wa.janela : 3 };
    // o histórico dos reembolsos (r:1) tem nome e valor: só viaja dentro do bloco cifrado
    // (registros antigos, da v22 a v24, não têm r:1: são reconhecidos pelo texto)
    const ehReemb = function (e) { return !!e && (e.r || /reembolso/i.test(e.txt || '')); };
    const logR = (c.log || []).filter(ehReemb).map(function (e) { e.r = 1; return e; });
    c.log = (c.log || []).filter(function (e) { return !ehReemb(e); });
    const temReemb = Array.isArray(c.reembolsos) && c.reembolsos.length;
    const k = (temReemb || logR.length) && window.App.notas ? await window.App.notas.chaveDe(c.notasCfg) : null;
    if (temReemb && !k) { const e = new Error('Para sincronizar os reembolsos, abra a proteção das notas com a senha'); e.semChave = true; throw e; }
    // sem chave e só com histórico: o histórico fica neste aparelho e o bloco cifrado de outro aparelho segue intacto
    if (k && (temReemb || !c.reembolsosCifrado)) c.reembolsosCifrado = await window.App.notas.cifrarJSON(k, { itens: c.reembolsos || [], log: logR }, c.notasCfg.salt);
    // sem chave neste aparelho, o bloco cifrado vindo de outro aparelho passa adiante sem mudar
    delete c.reembolsos;
    if (!c.reembolsosCifrado) delete c.reembolsosCifrado;
    return JSON.stringify(c);
  };
  // Aplica no estado o conteúdo aberto do bloco cifrado. Aceita o formato antigo (só a lista) e o atual ({ itens, log }).
  Sync.abrirReembolsos = function (S, aberto) {
    const FC = window.FC;
    const itens = Array.isArray(aberto) ? aberto : (aberto && Array.isArray(aberto.itens) ? aberto.itens : []);
    const log = aberto && !Array.isArray(aberto) && Array.isArray(aberto.log) ? aberto.log : [];
    const san = FC.sanearEstado ? FC.sanearEstado({ meses: {}, reembolsos: itens, log: log }).S : { reembolsos: itens, log: log };
    S.reembolsos = san.reembolsos;
    if (san.log.length) S.log = unirLog(S.log, san.log.map(function (e) { e.r = 1; return e; }));
    delete S.reembolsosCifrado;
    return S;
  };
  Sync.desserializar = async function (obj) {
    const S = window.FC.sanearEstado ? window.FC.sanearEstado(obj).S : obj;
    if (S.reembolsosCifrado) {
      const k = window.App.notas ? await window.App.notas.chaveDe(S.notasCfg) : null;
      if (k) {
        try {
          Sync.abrirReembolsos(S, await window.App.notas.decifrarJSON(k, S.reembolsosCifrado));
        }
        catch (e) { S.reembolsos = []; }
      } else S.reembolsos = [];
    }
    return S;
  };

  // ---------- cópia de recuperação (conflitos) ----------
  Sync.recuperacao = function () { try { return JSON.parse(localStorage.getItem(CHAVE_REC) || 'null'); } catch (e) { return null; } };
  function guardarRecuperacao(motivo, local, remoto) {
    if (window.App && window.App.apagando) return false;
    const r = { em: new Date().toISOString(), motivo: motivo, local: local, remoto: remoto };
    try { localStorage.setItem(CHAVE_REC, JSON.stringify(r)); return true; }
    catch (e) { try { localStorage.setItem(CHAVE_REC, JSON.stringify({ em: r.em, motivo: motivo, local: local })); return true; } catch (e2) { return false; } }
  }
  Sync.limparRecuperacao = function () { try { localStorage.removeItem(CHAVE_REC); } catch (e) { /* ignore */ } };

  // ---------- fila de pendências ----------
  // Chamado a cada alteração do usuário (App.salvar): marca a fila e agenda o envio.
  let t = null, tentativa = 0;
  Sync.agendar = function () {
    if (Sync.cfg.leitura) return;
    Sync.geracao++;
    if (!Sync.cfg.pendente) { Sync.cfg.pendente = true; Sync.salvarCfg(); }
    if (!Sync.configurado() || !Sync.cfg.auto) { if (Sync.configurado()) Sync.setStatus('pend', 'Alterações só neste aparelho'); return; }
    Sync.setStatus('pend', 'Alterações a enviar…');
    clearTimeout(t); t = setTimeout(function () { Sync.enviar(); }, 2500);
  };
  function reagendar() {
    clearTimeout(t);
    const ms = ESPERAS[Math.min(tentativa, ESPERAS.length - 1)]; tentativa++;
    t = setTimeout(function () { Sync.enviar(); }, ms);
  }
  Sync.cancelarTimers = function () { clearTimeout(t); t = null; tentativa = 0; };

  function aplicarRemoto(rem, msg) {
    const App = window.App;
    // telefone/apikey do WhatsApp ficam os deste aparelho
    const waLocal = App.S && App.S.config && App.S.config.wa;
    if (waLocal) { rem.estado.config = rem.estado.config || {}; rem.estado.config.wa = Object.assign({}, rem.estado.config.wa || {}, { fone: waLocal.fone, apikey: waLocal.apikey }); }
    if (App.S) rem.estado.log = unirLog(rem.estado.log, App.S.log);
    Sync.cfg.base = rem.versao; Sync.cfg.pendente = false; Sync.cfg.ultimo = Date.now(); delete Sync.cfg.remotoEm; Sync.salvarCfg();
    App.substituirEstado(rem.estado, false);
    Sync.setStatus('ok', msg || ('Dados baixados do GitHub ' + hora()));
  }
  function unirLog(a, b) {
    const vistos = {}, out = [];
    (a || []).concat(b || []).forEach(function (e) { const k = e.t + '|' + e.txt; if (!vistos[k]) { vistos[k] = 1; out.push(e); } });
    return out.sort(function (x, y) { return x.t - y.t; });
  }
  Sync.unirLog = unirLog;
  function semAlteracoes(S) { return !S || !(S.log || []).some(function (e) { return e.tipo !== 'sistema'; }); }

  // ---------- tela de conflito ----------
  let conflitoAberto = false;
  function resolverConflito(rem, motivo) {
    const App = window.App;
    guardarRecuperacao(motivo, App.S, rem.estado);
    Sync.cfg.conflito = true; Sync.salvarCfg();
    Sync.setStatus('erro', 'Conflito: escolha qual versão manter');
    if (conflitoAberto) return Promise.resolve('depois');
    conflitoAberto = true;
    const dt = function (x) { return x ? new Date(x).toLocaleString('pt-BR') : '—'; };
    let nAqui = 0, nLa = 0;
    try { nAqui = window.FC.diffEstado(rem.estado, App.S).length; nLa = window.FC.diffEstado(App.S, rem.estado).length; } catch (e) { /* só contagem */ }
    return new Promise(function (res) {
      const fim = function (r) { conflitoAberto = false; res(r); };
      App.modal({
        titulo: 'Os dois aparelhos mudaram',
        corpo: '<p>' + App.esc(motivo) + '</p>' +
          '<p class="nota">Este aparelho: ' + nAqui + ' diferença(s), salvo em ' + dt(App.S.atualizadoEm) + ' · GitHub: salvo em ' + dt(rem.estado.atualizadoEm) + '</p>' +
          '<p>As duas versões ficam guardadas neste aparelho até você decidir. Nada foi apagado.</p>',
        botoes: [
          { txt: '⬇ Baixar as duas', esq: true, acao: function () { Sync.baixarRecuperacao(); return false; } },
          { txt: 'Decidir depois', acao: function () { fim('depois'); } },
          { txt: rem.corrida ? 'Manter a do outro aparelho' : 'Manter a do GitHub', acao: function () { fim('remoto'); } },
          { txt: 'Manter a deste aparelho', cls: 'pri', principal: true, acao: function () { fim('local'); } }
        ]
      });
      // fechar a janela de outro jeito também é "decidir depois"
      const fundo = document.getElementById('modalFundo');
      const obs = new MutationObserver(function () { if (fundo.hidden && conflitoAberto) { obs.disconnect(); fim('depois'); } else if (fundo.hidden) obs.disconnect(); });
      obs.observe(fundo, { attributes: true, attributeFilter: ['hidden'] });
    }).then(async function (escolha) {
      if (escolha === 'remoto') {
        aplicarRemoto(rem, 'Versão do GitHub mantida (a deste aparelho ficou guardada)'); Sync.cfg.conflito = false; Sync.salvarCfg();
        // gravação simultânea: a versão do outro aparelho não é a que ficou no GitHub, então ela é gravada de volta
        if (rem.corrida) { Sync.cfg.pendente = true; Sync.salvarCfg(); await Sync.enviar(); }
      }
      else if (escolha === 'local') {
        App.S.log = unirLog(App.S.log, rem.estado.log);
        // a chave das notas reembrulhada mais recente (troca de senhas em outro aparelho) nunca volta para a antiga
        const nl = App.S.notasCfg, nr = rem.estado.notasCfg;
        if (nr && (!nl || (nl.salt === nr.salt && (nr.em || 0) > (nl.em || 0)))) App.S.notasCfg = nr;
        Sync.cfg.base = rem.versao; Sync.cfg.pendente = true; Sync.cfg.conflito = false; Sync.salvarCfg();
        await Sync.enviar();
      } else Sync.setStatus('erro', 'Conflito: escolha qual versão manter');
      if (App.render) App.render();
      return escolha;
    });
  }
  Sync.baixarRecuperacao = function () {
    const r = Sync.recuperacao(); if (!r) { window.App.toast('Nenhuma cópia guardada'); return; }
    const limpo = function (S) { if (!S) return S; const c = JSON.parse(JSON.stringify(S)); if (c.config) delete c.config.wa; return c; };
    const blob = new Blob([JSON.stringify({ em: r.em, motivo: r.motivo, desteAparelho: limpo(r.local), doGitHub: limpo(r.remoto) }, null, 1)], { type: 'application/json' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'financas-casa-conflito-' + r.em.slice(0, 10) + '.json';
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 2000);
  };

  // ---------- enviar ----------
  Sync.enviar = async function () {
    const App = window.App;
    if (!Sync.configurado() || Sync.cfg.leitura || !App.S || Sync.ocupado) return;
    if (!Sync.cfg.pendente && Sync.cfg.gistId) return;
    Sync.ocupado = true;
    let depois = null;
    try {
      Sync.setStatus('pend', 'Enviando…');
      const gen = Sync.geracao;
      const rem = await lerRemoto();
      // o GitHub mudou desde a última sincronização deste aparelho: não grava por cima
      if (rem.estado && Sync.cfg.base && rem.versao !== Sync.cfg.base) {
        Sync.ocupado = false;
        depois = function () { return resolverConflito(rem, 'Este aparelho tem alterações que ainda não foram enviadas, e o GitHub recebeu alterações de outro aparelho.'); };
        return;
      }
      App.S.rev = ((rem.estado && rem.estado.rev) || App.S.rev || 0) + 1;
      let conteudo = await Sync.serializar(App.S);
      // o formato segue o Gist: Gist cifrado (formato 2) continua cifrado
      const formato = rem.formato || Sync.cfg.formato || 1;
      if (formato === 2) conteudo = await Sync.envelopar(conteudo, App.S.notasCfg);
      Sync.cfg.formato = formato;
      const g = await api('PATCH', '/gists/' + encodeURIComponent(Sync.cfg.gistId), { files: { [ARQ]: { content: conteudo } } });
      const hist = (g && g.history) || [];
      const nova = hist[0] && hist[0].version, anterior = hist[1] && hist[1].version;
      if (!App.apagando) { try { localStorage.setItem('financasCasa.v3', JSON.stringify(App.S)); } catch (e) { /* sem espaço */ } }
      Sync.cfg.base = nova || null; Sync.cfg.ultimo = Date.now(); delete Sync.cfg.remotoEm;
      // outra gravação entrou entre a leitura e a escrita (a API não tem gravação condicional)
      if (rem.versao && anterior && anterior !== rem.versao) {
        Sync.cfg.pendente = false; Sync.salvarCfg();
        const outra = await lerRemoto(anterior);
        Sync.ocupado = false;
        depois = function () { return resolverConflito({ estado: outra.estado, versao: nova, corrida: true }, 'Outro aparelho gravou ao mesmo tempo que este. A versão deste aparelho foi gravada e a do outro ficou guardada.'); };
        return;
      }
      tentativa = 0;
      if (Sync.geracao === gen) { Sync.cfg.pendente = false; Sync.salvarCfg(); Sync.setStatus('ok', 'Sincronizado ' + hora()); }
      else { Sync.salvarCfg(); reagendar(); } // mudou de novo durante o envio
    } catch (e) {
      if (e.semChave || e.chave) precisaChave(e);
      else if (e.rede) { Sync.setStatus('pend', 'Alterações só neste aparelho (sem conexão)'); reagendar(); }
      else if (e.token) tokenRuim(e);
      else if (e.movido || (e.status === 404 && Sync.temViaSenha())) mudouDeLugar();
      else Sync.setStatus('erro', 'Erro ao enviar: ' + e.message);
    } finally {
      Sync.ocupado = false;
      if (depois) await depois();
    }
  };

  // ---------- baixar ----------
  Sync.baixar = async function (forcar) {
    const App = window.App;
    if (!Sync.configurado() || Sync.ocupado) return;
    Sync.ocupado = true;
    let depois = null;
    try {
      Sync.setStatus('pend', 'Verificando GitHub…');
      const rem = await lerRemoto();
      if (rem.formato) Sync.cfg.formato = rem.formato;
      if (!rem.estado) { if (App.S) { Sync.cfg.pendente = true; Sync.salvarCfg(); depois = Sync.enviar; } return; }
      if (forcar || !App.S) { delete Sync.cfg.trocouGist; aplicarRemoto(rem); return; }
      // religou num Gist novo (os dados mudaram de lugar): sem nada a enviar, baixa; com alterações na fila, conflito
      if (Sync.cfg.trocouGist) {
        delete Sync.cfg.trocouGist;
        if (!Sync.cfg.pendente) { aplicarRemoto(rem, 'Dados baixados do Gist novo ' + hora()); return; }
        Sync.cfg.base = null; Sync.salvarCfg(); Sync.ocupado = false;
        depois = function () { return resolverConflito(rem, 'Este aparelho tem alterações que ainda não foram enviadas, e os dados mudaram para o Gist novo.'); };
        return;
      }
      // aparelho vindo da v24 (sem revisão guardada): decide uma única vez pela igualdade dos carimbos antigos
      if (!Sync.cfg.base) {
        const antigo = Sync.cfg.remotoEm;
        const localMudou = antigo == null ? !semAlteracoes(App.S) && (App.S.atualizadoEm || 0) !== (rem.estado.atualizadoEm || 0) : (App.S.atualizadoEm || 0) !== antigo;
        const remotoMudou = antigo == null ? (App.S.atualizadoEm || 0) !== (rem.estado.atualizadoEm || 0) : (rem.estado.atualizadoEm || 0) !== antigo;
        if (!remotoMudou) { Sync.cfg.base = rem.versao; Sync.cfg.pendente = !!(localMudou || Sync.cfg.pendente); delete Sync.cfg.remotoEm; Sync.salvarCfg(); }
        else if (!localMudou && !Sync.cfg.pendente) { aplicarRemoto(rem); return; }
        else if ((rem.estado.atualizadoEm || 0) <= 1) { Sync.cfg.base = rem.versao; Sync.cfg.pendente = true; Sync.salvarCfg(); } // Gist semente
        else { Sync.cfg.base = null; Sync.ocupado = false; depois = function () { return resolverConflito(rem, 'Este aparelho e o GitHub têm versões diferentes.'); }; return; }
      }
      if (rem.versao === Sync.cfg.base) {
        if (Sync.cfg.pendente) depois = Sync.enviar;
        else { Sync.cfg.ultimo = Date.now(); Sync.salvarCfg(); Sync.setStatus('ok', 'Tudo sincronizado'); }
        return;
      }
      // o GitHub mudou: sem pendência aqui, baixa; com pendência, conflito
      if (!Sync.cfg.pendente || semAlteracoes(App.S)) { aplicarRemoto(rem); return; }
      Sync.ocupado = false;
      depois = function () { return resolverConflito(rem, 'Este aparelho tem alterações que ainda não foram enviadas, e o GitHub recebeu alterações de outro aparelho.'); };
    } catch (e) {
      if (e.rede) Sync.setStatus(Sync.cfg.pendente ? 'pend' : 'erro', Sync.cfg.pendente ? 'Alterações só neste aparelho (sem conexão)' : 'Sem conexão com o GitHub');
      else if (e.token) tokenRuim(e);
      else if (e.chave) precisaChave(e);
      else if (e.movido || (e.status === 404 && Sync.temViaSenha())) mudouDeLugar();
      else Sync.setStatus('erro', 'Erro ao baixar: ' + e.message);
    } finally {
      Sync.ocupado = false;
      if (depois) await depois();
    }
  };

  // ---------- modo visualização (senha de leitura): só lê, sem token ----------
  Sync.conectarLeitura = function (gistId) {
    Sync.cfg = { gistId: gistId, leitura: true, auto: true };
    Sync.salvarCfg();
  };
  let lendo = false;
  Sync.baixarLeitura = async function (forcar) {
    const App = window.App;
    if (!Sync.cfg.leitura || !Sync.cfg.gistId || lendo) return false;
    lendo = true;
    try {
      Sync.setStatus('pend', 'Atualizando…');
      const rem = await lerRemoto(null, true);
      if (!rem.estado) throw new Error('sem dados');
      delete Sync.cfg.precisaChave;
      if (rem.estado.config) delete rem.estado.config.wa; // telefone e chave do WhatsApp não ficam no aparelho de visualização
      if (forcar || !App.S || rem.versao !== Sync.cfg.base) { Sync.cfg.base = rem.versao; App.substituirEstado(rem.estado, false); }
      Sync.cfg.ultimo = Date.now(); Sync.salvarCfg();
      Sync.setStatus('ok', 'Atualizado ' + hora());
      return true;
    } catch (e) {
      if (e.chave) precisaChave(e);
      else if (e.movido || e.status === 404) mudouDeLugar();
      else Sync.setStatus('erro', 'Não consegui atualizar: ' + e.message);
      return false;
    } finally { lendo = false; }
  };

  // Gist antigo com o aviso de mudança (ou apagado): religar com a senha pega o ID novo no dados.js mais novo.
  // Nada deste aparelho é apagado: a fila continua e vai para o Gist novo (com conflito, se precisar).
  function mudouDeLugar() {
    Sync.cancelarTimers();
    Sync.cfg.movido = true; Sync.salvarCfg();
    Sync.setStatus('erro', 'Os dados mudaram de lugar (Gist novo, cifrado). Toque em "Atualizar com a senha" (nada deste aparelho foi perdido)');
    if (window.App && window.App.S && !window.App.apagando) window.App.render();
  }
  // Gist cifrado sem a chave neste aparelho (ex.: depois de recarregar): pede a senha uma vez
  function precisaChave(e) {
    Sync.cancelarTimers();
    Sync.cfg.precisaChave = true; Sync.salvarCfg();
    Sync.setStatus('erro', 'Digite a senha para abrir os dados cifrados (nada deste aparelho foi perdido)');
    if (window.App && window.App.S && !window.App.apagando) window.App.render();
  }
  Sync.abrirChave = function () {
    const App = window.App;
    return App.notas.garantirChave().then(function (k) {
      if (!k) return false;
      delete Sync.cfg.precisaChave; Sync.salvarCfg();
      return (Sync.cfg.leitura ? Sync.baixarLeitura(true) : Sync.baixar()).then(function () { App.render(); return true; });
    });
  };

  // token recusado pelo GitHub (senha/token trocados): as alterações continuam na fila deste aparelho
  function tokenRuim(e) {
    Sync.cancelarTimers();
    Sync.cfg.tokenRuim = true; Sync.salvarCfg();
    Sync.setStatus('erro', e && e.status === 403
      ? 'O GitHub não deixa este token gravar no Gist (403). No GitHub, dê ao token a permissão "Gists: Read and write" e toque em "Atualizar com a senha" (nada deste aparelho foi perdido)'
      : 'O token mudou (GitHub ' + ((e && e.status) || 401) + '). Toque em "Atualizar com a senha" (nada deste aparelho foi perdido)');
    if (window.App && window.App.S && !window.App.apagando) window.App.render();
  }
  Sync.conectar = function (token, gistId) {
    // mesmo Gist (ex.: religar depois da troca de senha/token): mantém a fila, a revisão e o conflito deste aparelho
    const ant = Sync.cfg || {}, mesmo = !!ant.gistId && ant.gistId === gistId;
    // Gist novo depois da mudança: a fila e o conflito deste aparelho continuam; a revisão é a do Gist novo (decidida ao baixar)
    const mudou = !mesmo && !!ant.gistId && !!ant.movido;
    Sync.cfg = { token: token, gistId: gistId, auto: (mesmo || mudou) ? ant.auto !== false : true, viaSenha: true, pendente: (mesmo || mudou) ? !!ant.pendente : false };
    if (mesmo) ['base', 'conflito', 'ultimo', 'remotoEm', 'formato'].forEach(function (k) { if (ant[k] != null) Sync.cfg[k] = ant[k]; });
    if (mudou) { Sync.cfg.trocouGist = true; if (ant.conflito) Sync.cfg.conflito = true; }
    Sync.salvarCfg();
    Sync.setStatus('pend', 'Conectando…');
  };
  // ---------- mudança para o Gist cifrado (usado por senhas.js) ----------
  Sync.criarGistCifrado = async function (texto) {
    const g = await api('POST', '/gists', { description: 'Finanças Casa (dados do app, cifrado)', public: false, files: { [ARQ]: { content: texto } } });
    return { id: g.id, versao: g.history && g.history[0] && g.history[0].version };
  };
  // lê o texto do arquivo SEM token, como qualquer aparelho (confere o que o Gist novo de fato guarda)
  Sync.lerGistTexto = async function (gistId) {
    const g = await api('GET', '/gists/' + encodeURIComponent(gistId), null, true);
    const f = g.files && g.files[ARQ]; if (!f) return null;
    return f.truncated && f.raw_url ? (await fetch(f.raw_url, { cache: 'no-store' })).text() : f.content;
  };
  Sync.abrirTexto = function (txt) {
    if (typeof txt !== 'string' || txt.indexOf(PREFIXO2) !== 0) return Promise.reject(new Error('o Gist novo não está cifrado'));
    return abrirEnvelope(JSON.parse(txt.slice(PREFIXO2.length)));
  };
  // troca o conteúdo do Gist antigo pelo aviso de mudança (versões antigas do app falham ao ler e não gravam)
  Sync.marcarMudou = function (gistIdAntigo) {
    return api('PATCH', '/gists/' + encodeURIComponent(gistIdAntigo), { files: { [ARQ]: { content: MARCA_MUDOU + 'Os dados deste app foram para um Gist novo, cifrado. Abra o app e digite a senha.\n' } } });
  };
  Sync.apagarGist = function (id) { return api('DELETE', '/gists/' + encodeURIComponent(id)); };
  Sync.criarGist = async function () {
    const App = window.App;
    App.S.rev = 1;
    const g = await api('POST', '/gists', { description: 'Finanças Casa (dados do app)', public: false, files: { [ARQ]: { content: await Sync.serializar(App.S) } } });
    Sync.cfg.gistId = g.id; Sync.cfg.base = g.history && g.history[0] && g.history[0].version; Sync.cfg.pendente = false; Sync.cfg.ultimo = Date.now();
    Sync.salvarCfg();
    return g.id;
  };

  let ultimaVerif = 0, intervaloLeitura = null;
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'visible' && Sync.cfg.leitura && Date.now() - ultimaVerif > 20000) { ultimaVerif = Date.now(); Sync.baixarLeitura(); return; }
    if (document.visibilityState === 'visible' && Sync.configurado() && Sync.cfg.auto && Date.now() - ultimaVerif > 20000) { ultimaVerif = Date.now(); Sync.baixar(); }
    // ao sair da tela, tenta o envio NORMAL (com conferência); se não der tempo, fica na fila
    if (document.visibilityState === 'hidden' && Sync.configurado() && Sync.cfg.auto && Sync.cfg.pendente) Sync.enviar();
  });
  window.addEventListener('online', function () { if (Sync.configurado() && Sync.cfg.pendente) { tentativa = 0; Sync.enviar(); } });

  Sync.iniciar = function () {
    if (Sync.cfg.leitura) {
      ultimaVerif = Date.now(); Sync.baixarLeitura();
      intervaloLeitura = setInterval(function () { if (document.visibilityState === 'visible') Sync.baixarLeitura(); }, 5 * 60 * 1000);
      return;
    }
    if (Sync.configurado()) {
      Sync.setStatus(Sync.cfg.pendente ? 'pend' : 'ok', Sync.cfg.pendente ? 'Alterações só neste aparelho' : 'Conectado');
      if (Sync.cfg.auto) { ultimaVerif = Date.now(); Sync.baixar(); }
    } else Sync.setStatus('off', 'Sincronização desligada');
  };
  // Para a sincronização e esquece tudo deste aparelho (usado por "Apagar dados deste aparelho")
  Sync.esquecer = function () {
    Sync.cancelarTimers();
    if (intervaloLeitura) { clearInterval(intervaloLeitura); intervaloLeitura = null; }
    Sync.cfg = { auto: true }; Sync.geracao = 0;
    try { localStorage.removeItem(CHAVE); localStorage.removeItem(CHAVE_REC); } catch (e) { /* ignore */ }
    Sync.setStatus('off', 'Sincronização desligada');
  };

  // ---------- bloco da aba Ajustes ----------
  Sync.temViaSenha = function () { return !!(window.DADOS_CRIPT && window.DADOS_CRIPT.sync); };
  Sync.html = function () {
    const App = window.App, c = Sync.cfg;
    const rec = Sync.recuperacao();
    const recHtml = rec ? '<p class="nota">Há uma cópia guardada do conflito de ' + new Date(rec.em).toLocaleString('pt-BR') + '.</p><div class="linha-btns"><button class="btn" data-act="syncRecBaixar">⬇ Baixar a cópia guardada</button>' +
      (c.conflito ? '<button class="btn pri" data-act="syncAgora">Resolver o conflito</button>' : '<button class="btn" data-act="syncRecLimpar">Descartar a cópia</button>') + '</div>' : '';
    if (Sync.temViaSenha()) {
      const ult = c.ultimo ? new Date(c.ultimo).toLocaleString('pt-BR') : '—';
      return '<div class="card" id="cfgSync"><h3>Sincronização entre aparelhos</h3>' +
        (Sync.configurado()
          ? '<p><span class="tag ok">ligada</span> Tudo o que você fizer aqui vai para o GitHub e aparece nos outros aparelhos.</p><p class="nota" id="syncMsg">' + App.esc(Sync.msg) + ' · último envio/recebimento: ' + ult + '</p>' +
            (c.pendente ? '<p class="nota"><span class="tag or">alterações só neste aparelho</span></p>' : '') +
            '<div class="linha-btns">' + (c.precisaChave ? '<button class="btn pri" data-act="syncChave">🔒 Abrir com a senha</button>'
              : (c.tokenRuim || c.movido) ? '<button class="btn pri" data-act="syncSenha">🔑 Atualizar com a senha</button>' : '<button class="btn pri" data-act="syncAgora">🔄 Sincronizar agora</button>') +
            '<button class="btn perigo" data-act="syncSair">Desligar neste aparelho</button></div>'
          : '<p><span class="tag bad">desligada neste aparelho</span> Digite a senha para ligar.</p><div class="linha-btns"><button class="btn pri" data-act="syncSenha">🔑 Ligar com a senha</button></div>') + recHtml + '</div>';
    }
    return '<div class="card"><h3>Sincronizar PC e celular (GitHub Gist)</h3>' +
      '<p class="nota" id="syncMsg">' + App.esc(Sync.msg) + '</p>' +
      '<div class="form-linha">' +
      '<label class="campo"><span>Token do GitHub (só permissão "gist")</span><input id="syncToken" type="password" value="' + App.esc(c.token || '') + '" placeholder="ghp_..." autocomplete="off"></label>' +
      '<label class="campo"><span>ID do Gist (vazio = criar um novo)</span><input id="syncGist" value="' + App.esc(c.gistId || '') + '" placeholder="criado automaticamente"></label></div>' +
      '<label class="check" style="margin:8px 0"><input type="checkbox" id="syncAuto"' + (c.auto ? ' checked' : '') + '> Sincronizar sozinho (ao abrir e a cada alteração)</label>' +
      '<div class="linha-btns"><button class="btn pri" data-act="syncConectar">Salvar e conectar</button>' +
      '<button class="btn" data-act="syncEnviar">⬆ Enviar agora</button><button class="btn" data-act="syncBaixar">⬇ Baixar agora</button>' +
      '<button class="btn perigo" data-act="syncSair">Desconectar</button></div>' + recHtml + '</div>';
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
      delete Sync.cfg.base; Sync.salvarCfg();
      if (!Sync.cfg.gistId) {
        if (!App.S) { App.toast('Sem dados aqui. Para usar dados de outro aparelho, cole o ID do Gist.'); return; }
        try { Sync.setStatus('pend', 'Criando Gist…'); const id = await Sync.criarGist(); Sync.setStatus('ok', 'Conectado. ID do Gist: ' + id); App.render(); App.toast('Gist criado. Use este ID no celular: ' + id); }
        catch (e) { Sync.setStatus('erro', 'Erro: ' + e.message); }
      } else {
        await Sync.baixar(!App.S);
        App.render();
      }
    };
    App.acts.syncEnviar = function () { lerCampos(); Sync.cfg.pendente = true; Sync.salvarCfg(); Sync.enviar(); };
    App.acts.syncBaixar = function () {
      lerCampos(); Sync.salvarCfg();
      App.confirmar('Baixar do GitHub substitui os dados deste aparelho. Continuar?', function () { Sync.baixar(true); }, 'Baixar');
    };
    App.acts.syncSair = function () {
      App.confirmar('Desconectar remove o token deste aparelho (os dados continuam aqui e no Gist).', function () {
        Sync.cancelarTimers(); Sync.cfg = { auto: true }; Sync.salvarCfg(); Sync.setStatus('off', 'Sincronização desligada'); App.render();
      }, 'Desconectar');
    };
    App.acts.syncRecBaixar = function () { Sync.baixarRecuperacao(); };
    App.acts.syncRecLimpar = function () { App.confirmar('Descartar a cópia guardada do conflito?', function () { Sync.limparRecuperacao(); App.render(); }, 'Descartar'); };
  }
  // modo visualização depois da mudança de Gist: a senha de visualização abre o ID novo no dados.js mais novo
  function pedirSenhaLeitura() {
    const App = window.App;
    App.modal({
      titulo: 'Atualizar com a senha',
      corpo: '<p>Os dados mudaram de lugar. Digite a senha de visualização.</p><input class="inp" name="senha" type="password" placeholder="Senha" autofocus>',
      botoes: [{ txt: 'Agora não' }, { txt: 'Abrir', cls: 'pri', principal: true, acao: function (d) {
        App.recarregarDados().then(function () { return App.abrirLeitura(d.senha); }).then(function (cfg) {
          if (!cfg) { App.toast('Visualização não disponível'); return; }
          App.notasSenha = d.senha;
          Sync.conectarLeitura(cfg.gistId);
          return Sync.baixarLeitura(true).then(function (ok) { App.fecharModal(); App.render(); App.toast(ok ? 'Senha certa: atualizado' : 'Senha certa, mas: ' + Sync.msg); });
        }).catch(function () { App.toast('Senha incorreta'); });
        return false;
      } }]
    });
  }
  function pedirSenhaSync() {
    const App = window.App;
    App.modal({
      titulo: (Sync.cfg.tokenRuim || Sync.cfg.movido) ? 'Atualizar com a senha' : 'Ligar sincronização',
      corpo: (Sync.cfg.movido
        ? '<p>Os dados mudaram para um Gist novo, cifrado. Digite a senha principal. O que ainda não foi enviado deste aparelho continua guardado e vai depois.</p>'
        : Sync.cfg.tokenRuim
        ? '<p>A senha ou o token do app mudou. Digite a senha <b>nova</b>. O que ainda não foi enviado deste aparelho continua guardado e vai depois.</p>'
        : '<p>Digite a senha do app. Este aparelho passa a enviar e receber os dados dos outros.</p>') + '<input class="inp" name="senha" type="password" placeholder="Senha" autofocus>',
      botoes: [{ txt: 'Agora não' }, { txt: 'Ligar', cls: 'pri', principal: true, acao: function (d) {
        // pega o dados.js mais novo antes (a senha/token podem ter sido trocados em outro aparelho)
        App.recarregarDados().then(function () { return App.conectarComSenha(d.senha); }).then(function (ok) {
          if (!ok) { App.toast('Sincronização não disponível'); return; }
          App.fecharModal(); App.render();
          // o aviso diz o que de fato aconteceu com o envio, não só que a senha abriu
          App.toast(Sync.status === 'ok' ? 'Senha certa: sincronizado' : 'Senha certa, mas: ' + Sync.msg);
        }).catch(function () { App.toast('Senha incorreta'); });
        return false;
      } }]
    });
  }
  Sync.ligarAcoes = function () {
    depoisDeIniciar();
    const App = window.App;
    App.acts.syncSenha = function () { if (Sync.cfg.leitura) pedirSenhaLeitura(); else pedirSenhaSync(); };
    App.acts.syncChave = function () { Sync.abrirChave(); };
    App.acts.syncAgora = function () { Sync.baixar().then(function () { App.render(); }); };
    const r = App.render;
    App.render = function () {
      r();
      if (App.S && App.tab === 'mes' && Sync.cfg.precisaChave) {
        App.$('#app').insertAdjacentHTML('afterbegin', '<button class="faixa-alerta" data-act="syncChave"><span class="faixa-ico">🔒</span><span><b>Os dados estão cifrados: toque e digite a senha para abrir</b></span><span class="faixa-seta">›</span></button>');
      } else if (App.S && App.tab === 'mes' && Sync.cfg.movido && (Sync.cfg.leitura || Sync.temViaSenha())) {
        App.$('#app').insertAdjacentHTML('afterbegin', '<button class="faixa-alerta" data-act="syncSenha"><span class="faixa-ico">🔑</span><span><b>Os dados mudaram de lugar: toque e digite a senha' + (Sync.cfg.leitura ? ' de visualização' : '') + '</b></span><span class="faixa-seta">›</span></button>');
      } else if (App.S && App.tab === 'mes' && Sync.temViaSenha() && Sync.cfg.tokenRuim && !Sync.cfg.leitura) {
        App.$('#app').insertAdjacentHTML('afterbegin', '<button class="faixa-alerta" data-act="syncSenha"><span class="faixa-ico">🔑</span><span><b>A senha do app mudou: toque para atualizar com a senha nova</b></span><span class="faixa-seta">›</span></button>');
      } else if (App.S && App.tab === 'mes' && Sync.temViaSenha() && !Sync.configurado() && !Sync.cfg.leitura) {
        App.$('#app').insertAdjacentHTML('afterbegin', '<button class="faixa-alerta" data-act="syncSenha"><span class="faixa-ico">⟳</span><span><b>Ligue a sincronização</b></span><span class="faixa-seta">›</span></button>');
      } else if (App.S && App.tab === 'mes' && Sync.cfg.conflito) {
        App.$('#app').insertAdjacentHTML('afterbegin', '<button class="faixa-alerta" data-act="syncAgora"><span class="faixa-ico">⚠</span><span><b>Conflito de sincronização: toque para escolher</b></span><span class="faixa-seta">›</span></button>');
      }
    };
  };
})();
