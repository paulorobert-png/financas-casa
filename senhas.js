/* Troca das senhas do app e do token do GitHub (plano de rotação). Tudo acontece neste aparelho:
   1) confere a senha atual no dados.js e abre o histórico, a sincronização e a chave das notas;
   2) gera um dados.js NOVO, cifrado com as senhas novas (e o token novo, se informado), e confere abrindo de volta;
   3) baixa o arquivo; só depois de "Já salvei" troca a chave das notas no estado (vai para o Gist pelo envio normal)
      e passa a usar as senhas novas aqui. O dados.js novo precisa ser publicado no site para valer nos outros aparelhos.
   As senhas não são guardadas em lugar nenhum além da memória desta janela. */
(function () {
  'use strict';
  const App = window.App;
  const API = 'https://api.github.com';
  const deB64 = function (s) { return Uint8Array.from(atob(s), function (c) { return c.charCodeAt(0); }); };
  const paraB64 = function (u8) { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s); };
  const Senhas = window.Senhas = { ultimo: null };

  async function chave(senha, salt, iter, uso) {
    const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(senha), 'PBKDF2', false, ['deriveKey']);
    return crypto.subtle.deriveKey({ name: 'PBKDF2', salt: salt, iterations: iter, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, [uso]);
  }
  async function cifrar(senha, salt, iter, texto) {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: iv }, await chave(senha, salt, iter, 'encrypt'), new TextEncoder().encode(texto)));
    return { iv: paraB64(iv), ct: paraB64(ct) };
  }
  async function decifrar(senha, salt, iter, b) {
    return new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: deB64(b.iv) }, await chave(senha, deB64(salt), iter, 'decrypt'), deB64(b.ct)));
  }
  // Confere que o token novo LÊ e GRAVA no Gist (regrava a mesma descrição: os dados não mudam).
  // Ler não basta: Gist secreto abre até sem token. Token de outra conta ou sem "Gists: Read and write" só falha ao gravar.
  async function conferirToken(token, gistId) {
    const H = { Accept: 'application/vnd.github+json', Authorization: 'Bearer ' + token };
    const url = API + '/gists/' + encodeURIComponent(gistId);
    let r, g;
    try { r = await fetch(url, { headers: H, cache: 'no-store' }); }
    catch (e) { throw new Error('Sem conexão para conferir o token novo'); }
    if (!r.ok) throw new Error('O token novo não abre o Gist (GitHub ' + r.status + ')');
    g = await r.json();
    let w;
    try { w = await fetch(url, { method: 'PATCH', headers: Object.assign({ 'Content-Type': 'application/json' }, H), body: JSON.stringify({ description: g.description || '' }), cache: 'no-store' }); }
    catch (e) { throw new Error('Sem conexão para conferir o token novo'); }
    if (!w.ok) {
      let quem = '';
      try { const u = await fetch(API + '/user', { headers: H, cache: 'no-store' }); if (u.ok) { const lg = (await u.json()).login; if (lg && g.owner && g.owner.login && lg !== g.owner.login) quem = ' Este token é da conta "' + lg + '", mas o Gist é da conta "' + g.owner.login + '": crie o token entrando no GitHub com a conta "' + g.owner.login + '".'; } } catch (e) { /* sem detalhe */ }
      throw new Error('O token novo não consegue gravar no Gist (GitHub ' + w.status + ').' + (quem || ' Confira a permissão "Gists: Read and write" e se ele foi criado na conta dona do Gist.'));
    }
  }
  // Só o token: mantém as senhas e o histórico; troca apenas o bloco da sincronização do dados.js.
  Senhas.prepararToken = async function (d) {
    const D = window.DADOS_CRIPT;
    if (!D || !D.sync) throw new Error('Este site não tem a sincronização no dados.js');
    const token = (d.token || '').trim();
    if (!d.atual) throw new Error('Digite a senha principal atual');
    if (!/^(github_pat_|ghp_)[A-Za-z0-9_]{20,}$/.test(token)) throw new Error('O token novo não parece um token do GitHub');
    let sync;
    try { sync = await App.abrirSync(d.atual); } catch (e) { throw new Error('Senha atual incorreta'); }
    if (token === sync.token) throw new Error('Este já é o token em uso');
    await conferirToken(token, sync.gistId);
    const env = JSON.parse(JSON.stringify(D));
    env.sync = await cifrar(d.atual, deB64(D.salt), D.iter || 600000, JSON.stringify({ token: token, gistId: sync.gistId }));
    // confere: a senha atual abre o bloco novo com o token novo, e o resto do arquivo não mudou
    const volta = JSON.parse(await decifrar(d.atual, env.salt, env.iter, env.sync));
    if (volta.token !== token || volta.gistId !== sync.gistId || env.ct !== D.ct || JSON.stringify(env.leitura) !== JSON.stringify(D.leitura)) throw new Error('Conferência do dados.js novo falhou');
    const js = '/* Histórico da planilha, cifrado (gerado pela troca de token do app em ' + new Date().toISOString().slice(0, 10) + '). Não editar. */\n' +
      'window.DADOS_CRIPT = ' + JSON.stringify(env) + ';\n';
    Senhas.ultimo = { js: js, env: env, notasCfg: null, token: token, novaP: d.atual };
    return Senhas.ultimo;
  };
  function validar(d) {
    if (!d.atual) return 'Digite a senha atual';
    if ((d.novaP || '').length < 12) return 'A senha principal nova precisa de pelo menos 12 caracteres';
    if (d.novaP !== d.novaP2) return 'A confirmação da senha principal não confere';
    if (d.novaP === d.atual) return 'A senha principal nova é igual à atual';
    if (window.DADOS_CRIPT && window.DADOS_CRIPT.leitura) {
      if ((d.novaL || '').length < 8) return 'A senha de visualização nova precisa de pelo menos 8 caracteres';
      if (d.novaL !== d.novaL2) return 'A confirmação da senha de visualização não confere';
      if (d.novaL === d.novaP) return 'As duas senhas novas precisam ser diferentes';
    }
    if (d.token && !/^(github_pat_|ghp_)[A-Za-z0-9_]{20,}$/.test(d.token.trim())) return 'O token novo não parece um token do GitHub';
    return '';
  }

  // Prepara tudo (sem mudar nada ainda). Devolve { js, env, notasCfg, token }.
  Senhas.preparar = async function (d) {
    const D = window.DADOS_CRIPT;
    if (!D) throw new Error('Este site não tem dados.js');
    const erro = validar(d); if (erro) throw new Error(erro);
    let hist;
    try { hist = await App.abrirCofre(d.atual); } catch (e) { throw new Error('Senha atual incorreta'); }
    const sync = D.sync ? await App.abrirSync(d.atual) : null;
    const token = (d.token || '').trim();
    if (token && sync) await conferirToken(token, sync.gistId);
    // chave das notas (fotos/PDFs e reembolsos): mesma chave, embrulhada com as senhas novas
    const notasCfg = App.S && App.S.notasCfg && App.notas ? await App.notas.reembrulhar(d.atual, d.novaP, D.leitura ? d.novaL : null, App.S.notasCfg) : null;
    const iter = D.iter || 600000;
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const principal = await cifrar(d.novaP, salt, iter, JSON.stringify(hist));
    const env = { v: 1, resumo: D.resumo, iter: iter, salt: paraB64(salt), iv: principal.iv, ct: principal.ct };
    if (sync) env.sync = await cifrar(d.novaP, salt, iter, JSON.stringify({ token: token || sync.token, gistId: sync.gistId }));
    if (D.leitura && sync) {
      const s3 = crypto.getRandomValues(new Uint8Array(16));
      env.leitura = Object.assign({ salt: paraB64(s3) }, await cifrar(d.novaL, s3, iter, JSON.stringify({ gistId: sync.gistId, leitura: true })));
    }
    // confere abrindo de volta com as senhas novas, e que a antiga não abre mais
    if (await decifrar(d.novaP, env.salt, iter, env) !== JSON.stringify(hist)) throw new Error('Conferência do dados.js novo falhou');
    if (env.sync && JSON.parse(await decifrar(d.novaP, env.salt, iter, env.sync)).gistId !== sync.gistId) throw new Error('Conferência da sincronização falhou');
    if (env.leitura && JSON.parse(await decifrar(d.novaL, env.leitura.salt, iter, env.leitura)).gistId !== sync.gistId) throw new Error('Conferência da visualização falhou');
    let antigaAbre = true; try { await decifrar(d.atual, env.salt, iter, env); } catch (e) { antigaAbre = false; }
    if (antigaAbre) throw new Error('A senha atual ainda abriria o arquivo novo');
    const js = '/* Histórico da planilha, cifrado (gerado pela troca de senhas do app em ' + new Date().toISOString().slice(0, 10) + '). Não editar. */\n' +
      'window.DADOS_CRIPT = ' + JSON.stringify(env) + ';\n';
    Senhas.ultimo = { js: js, env: env, notasCfg: notasCfg, token: token || null, novaP: d.novaP };
    return Senhas.ultimo;
  };
  // Mudança para o Gist cifrado (formato 2): cria um Gist NOVO só com o texto cifrado (sem as versões antigas em texto),
  // confere lendo de volta sem token, e gera o dados.js com o ID novo. O Gist antigo só recebe o aviso de mudança
  // depois de "Já salvei"; apagar o antigo é um passo à parte.
  Senhas.prepararMigracao = async function (d) {
    const D = window.DADOS_CRIPT, Sync = window.Sync;
    if (!D || !D.sync) throw new Error('Este site não tem a sincronização no dados.js');
    if (App.leitura) throw new Error('Faça a mudança no aparelho principal, não no de visualização');
    if (!App.S || !App.S.notasCfg) throw new Error('Ative as notas fiscais antes: a chave delas é a que cifra o Gist');
    if (Sync.cfg.formato === 2) throw new Error('O Gist já está cifrado');
    let sync;
    try { sync = await App.abrirSync(d.atual); } catch (e) { throw new Error('Senha principal incorreta'); }
    if (!sync || sync.gistId !== Sync.cfg.gistId) throw new Error('Este aparelho não está ligado ao Gist do dados.js: sincronize antes');
    if (D.leitura) {
      let lei = null; try { lei = await App.abrirLeitura(d.leitura); } catch (e) { lei = null; }
      if (!lei) throw new Error('Senha de visualização incorreta');
    }
    App.notasSenha = App.notasSenha || d.atual;
    if (!(await App.notas.chaveDe(App.S.notasCfg))) throw new Error('A senha principal não abre a chave das notas');
    // tudo sincronizado antes de copiar
    await Sync.baixar();
    if (Sync.cfg.pendente || Sync.cfg.conflito || Sync.status !== 'ok') throw new Error('Sincronize antes de mudar (agora: ' + Sync.msg + ')');
    const texto1 = await Sync.serializar(App.S);
    const texto2 = await Sync.envelopar(texto1, App.S.notasCfg);
    const abertos = (App.S.compras || []).map(function (c) { return c.desc; }).concat((App.S.cartoes || []).map(function (c) { return c.nome; }))
      .filter(function (s) { return s && s.length >= 6; });
    if (abertos.some(function (s) { return texto2.indexOf(s) >= 0; })) throw new Error('Conferência falhou: há texto aberto no arquivo cifrado');
    const novo = await Sync.criarGistCifrado(texto2);
    try {
      const lido = await Sync.lerGistTexto(novo.id);
      if (lido !== texto2) throw new Error('O Gist novo não ficou igual ao que foi enviado');
      const aberto = await Sync.abrirTexto(lido);
      if (JSON.stringify(aberto) !== JSON.stringify(JSON.parse(texto1))) throw new Error('O Gist novo não abre igual aos dados deste aparelho');
      const iter = D.iter || 600000;
      const env = JSON.parse(JSON.stringify(D));
      env.sync = await cifrar(d.atual, deB64(D.salt), iter, JSON.stringify({ token: sync.token, gistId: novo.id }));
      if (D.leitura) {
        const s3 = crypto.getRandomValues(new Uint8Array(16));
        env.leitura = Object.assign({ salt: paraB64(s3) }, await cifrar(d.leitura, s3, iter, JSON.stringify({ gistId: novo.id, leitura: true })));
        if (JSON.parse(await decifrar(d.leitura, env.leitura.salt, iter, env.leitura)).gistId !== novo.id) throw new Error('Conferência da visualização falhou');
      }
      const volta = JSON.parse(await decifrar(d.atual, env.salt, iter, env.sync));
      if (volta.gistId !== novo.id || volta.token !== sync.token || env.ct !== D.ct) throw new Error('Conferência do dados.js novo falhou');
      const js = '/* Histórico da planilha, cifrado (gerado pela mudança para o Gist cifrado em ' + new Date().toISOString().slice(0, 10) + '). Não editar. */\n' +
        'window.DADOS_CRIPT = ' + JSON.stringify(env) + ';\n';
      Senhas.ultimo = { js: js, env: env, notasCfg: null, token: null, novaP: d.atual, migracao: { novo: novo.id, versao: novo.versao, antigo: sync.gistId } };
      return Senhas.ultimo;
    } catch (e) {
      try { await Sync.apagarGist(novo.id); } catch (e2) { /* fica um Gist cifrado sem uso */ }
      throw e;
    }
  };
  Senhas.cancelar = function () {
    const u = Senhas.ultimo; Senhas.ultimo = null;
    if (u && u.migracao) window.Sync.apagarGist(u.migracao.novo).catch(function () { /* fica um Gist cifrado sem uso */ });
  };
  Senhas.baixar = function () {
    const u = Senhas.ultimo; if (!u) return;
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([u.js], { type: 'text/javascript' })); a.download = 'dados.js';
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 2000);
  };
  // Aplica neste aparelho (depois que o arquivo novo foi salvo)
  Senhas.aplicar = function () {
    const u = Senhas.ultimo; if (!u) return false;
    if (u.notasCfg) App.mudar(function (S) { S.notasCfg = u.notasCfg; });
    window.DADOS_CRIPT = u.env;
    App.notasSenha = u.novaP;
    if (u.token && window.Sync && window.Sync.cfg && window.Sync.cfg.token) { window.Sync.cfg.token = u.token; delete window.Sync.cfg.tokenRuim; window.Sync.salvarCfg(); }
    if (u.migracao) {
      const Sync = window.Sync, m = u.migracao;
      // este aparelho passa para o Gist novo; o que mudou aqui depois de preparar vai no próximo envio
      Sync.cfg.gistId = m.novo; Sync.cfg.base = m.versao; Sync.cfg.formato = 2; Sync.cfg.pendente = true;
      ['tokenRuim', 'movido', 'precisaChave', 'remotoEm', 'trocouGist'].forEach(function (k) { delete Sync.cfg[k]; });
      Sync.salvarCfg();
      Sync.marcarMudou(m.antigo).then(function () { App.toast('Gist antigo marcado como "mudou de lugar"'); }, function (e) { App.toast('Não consegui marcar o Gist antigo: ' + e.message); });
      Sync.enviar();
    }
    Senhas.ultimo = null;
    return true;
  };

  Senhas.htmlAjustes = function () {
    if (!window.DADOS_CRIPT || App.leitura) return '';
    return '<div class="card"><h3>Trocar senhas e token</h3><p class="nota">Gera um dados.js novo com as senhas novas. Notas fiscais e reembolsos continuam abrindo. ' +
      'Os outros aparelhos pedem a senha nova quando o token antigo for desligado.</p><div class="linha-btns"><button class="btn" data-act="trocarSenhas">🔑 Trocar senhas</button>' +
      '<button class="btn" data-act="trocarToken">🔁 Trocar só o token</button>' +
      (window.Sync && window.Sync.cfg.formato !== 2 && window.DADOS_CRIPT.sync ? '<button class="btn" data-act="migrarGist">🔐 Cifrar o Gist</button>' : '') + '</div>' +
      (window.Sync && window.Sync.cfg.formato === 2 ? '<p class="nota">🔐 O Gist está cifrado: sem a senha, ninguém lê os dados.</p>' : '') + '</div>';
  };
  App.acts.migrarGist = function () {
    const temL = !!(window.DADOS_CRIPT && window.DADOS_CRIPT.leitura);
    App.modal({
      titulo: 'Cifrar o Gist',
      corpo: '<p class="nota">Cria um Gist novo com os dados cifrados (sem as versões antigas em texto) e gera um dados.js com o endereço novo. ' +
        'Os outros aparelhos pedem a senha uma vez. As senhas não mudam.</p>' +
        App.campo('Senha principal', 'atual', '', 'type="password" autocomplete="current-password" autofocus') +
        (temL ? App.campo('Senha de visualização (da Luana)', 'leitura', '', 'type="password" autocomplete="off"') : '') +
        '<div id="migSt" class="ocr-status" hidden></div>',
      botoes: [{ txt: 'Cancelar' }, { txt: 'Preparar', cls: 'pri', principal: true, acao: function (d, f) {
        const st = f.querySelector('#migSt'); st.hidden = false; st.className = 'ocr-status'; st.textContent = 'Sincronizando, criando e conferindo o Gist novo…';
        Senhas.prepararMigracao(d).then(function () { App.fecharModal(); passo2(); }).catch(function (e) { st.className = 'ocr-status aviso'; st.textContent = e.message; });
        return false;
      } }]
    });
  };
  App.acts.trocarToken = function () {
    App.modal({
      titulo: 'Trocar só o token',
      corpo: '<p class="nota">As senhas continuam as mesmas. O app confere se o token novo lê e grava no Gist antes de gerar o dados.js novo.</p>' +
        App.campo('Senha principal atual', 'atual', '', 'type="password" autocomplete="current-password" autofocus') +
        App.campo('Token novo do GitHub (permissão "Gists: Read and write")', 'token', '', 'type="password" autocomplete="off"') +
        '<div id="tokSt" class="ocr-status" hidden></div>',
      botoes: [{ txt: 'Cancelar' }, { txt: 'Preparar', cls: 'pri', principal: true, acao: function (d, f) {
        const st = f.querySelector('#tokSt'); st.hidden = false; st.className = 'ocr-status'; st.textContent = 'Conferindo o token…';
        Senhas.prepararToken(d).then(function () { App.fecharModal(); passo2(); }).catch(function (e) { st.className = 'ocr-status aviso'; st.textContent = e.message; });
        return false;
      } }]
    });
  };
  App.acts.trocarSenhas = function () {
    const temL = !!(window.DADOS_CRIPT && window.DADOS_CRIPT.leitura);
    const pw = 'type="password" autocomplete="new-password"';
    App.modal({
      titulo: 'Trocar senhas',
      corpo: App.campo('Senha principal atual', 'atual', '', 'type="password" autocomplete="current-password" autofocus') +
        App.campo('Senha principal nova (12+ caracteres)', 'novaP', '', pw) + App.campo('Repita a senha principal nova', 'novaP2', '', pw) +
        (temL ? App.campo('Senha de visualização nova (da Luana)', 'novaL', '', pw) + App.campo('Repita a senha de visualização nova', 'novaL2', '', pw) : '') +
        App.campo('Token novo do GitHub (opcional, só permissão de Gist)', 'token', '', 'type="password" autocomplete="off"') +
        '<div id="senSt" class="ocr-status" hidden></div>',
      botoes: [{ txt: 'Cancelar' }, { txt: 'Preparar', cls: 'pri', principal: true, acao: function (d, f) {
        const st = f.querySelector('#senSt'); st.hidden = false; st.className = 'ocr-status'; st.textContent = 'Conferindo e preparando… (pode levar alguns segundos)';
        Senhas.preparar(d).then(function () { App.fecharModal(); passo2(); }).catch(function (e) { st.className = 'ocr-status aviso'; st.textContent = e.message; });
        return false;
      } }]
    });
  };
  function passo2() {
    App.modal({
      titulo: 'Salve o dados.js novo',
      corpo: '<p><b>1.</b> Baixe o arquivo e guarde (ele já sai cifrado com as senhas novas).</p>' +
        '<p><b>2.</b> Depois de salvar, toque em "Já salvei". A chave das notas passa a abrir com as senhas novas e este aparelho já usa as senhas novas.</p>' +
        '<p class="nota">Se cancelar agora, nada muda.</p>',
      botoes: [{ txt: '⬇ Baixar dados.js', esq: true, acao: function () { Senhas.baixar(); return false; } },
        { txt: 'Cancelar', acao: function () { Senhas.cancelar(); } },
        { txt: 'Já salvei', cls: 'pri', principal: true, acao: function () { Senhas.aplicar(); App.toast('Senhas trocadas neste aparelho. Falta publicar o dados.js novo.'); } }]
    });
  }
})();
