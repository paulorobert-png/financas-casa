/* Finanças Casa — notas fiscais anexadas às contas e às compras do cartão.
   O arquivo é cifrado NO APARELHO (AES-256-GCM) antes de subir. Cada nota vira um Gist secreto
   próprio, em partes de texto; sem a chave, o conteúdo é ilegível.
   A chave das notas fica guardada no estado (S.notasCfg) embrulhada duas vezes: uma com a senha
   principal e outra com a senha de visualização. Quem souber uma das duas senhas abre as notas. */
(function () {
  'use strict';
  const FC = window.FC, App = window.App;
  const API = 'https://api.github.com';
  const LIMITE = 15 * 1024 * 1024;          // 15 MB por nota
  const PARTE = 5000000;                    // caracteres por arquivo do Gist (cada envio fica abaixo de 6 MB)
  const CHAVE_LOCAL = 'financasCasa.notasChave';
  const ITER = 600000;
  let chave = null, chaveSalt = null, aberto = null, ultUrl = null;

  // ---------- base64 ----------
  const deB64 = function (s) { return Uint8Array.from(atob(s), function (c) { return c.charCodeAt(0); }); };
  const paraB64 = function (u8) { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s); };
  function blobParaB64(blob) {
    return new Promise(function (ok, erro) {
      const r = new FileReader();
      r.onload = function () { ok(String(r.result).split(',')[1] || ''); };
      r.onerror = function () { erro(new Error('não consegui ler o arquivo')); };
      r.readAsDataURL(blob);
    });
  }
  // base64 grande → bytes, em blocos (não trava o celular com um texto de 20 MB)
  function b64ParaBytes(s) {
    s = s.replace(/[^A-Za-z0-9+/=]/g, '');
    const pad = s.endsWith('==') ? 2 : s.endsWith('=') ? 1 : 0;
    const out = new Uint8Array(s.length / 4 * 3 - pad);
    const BL = 4 * 262144; let o = 0;
    for (let i = 0; i < s.length; i += BL) {
      const bin = atob(s.slice(i, i + BL));
      for (let j = 0; j < bin.length; j++) out[o++] = bin.charCodeAt(j);
    }
    return Promise.resolve(out);
  }

  // ---------- chave ----------
  async function derivar(senha, salt) {
    const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(senha), 'PBKDF2', false, ['deriveKey']);
    return crypto.subtle.deriveKey({ name: 'PBKDF2', salt: deB64(salt), iterations: ITER, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  }
  async function embrulhar(bruta, senha, salt) {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: iv }, await derivar(senha, salt), bruta));
    return { iv: paraB64(iv), ct: paraB64(ct) };
  }
  async function usarBruta(bruta, salt, guardar) {
    chave = await crypto.subtle.importKey('raw', bruta, 'AES-GCM', false, ['encrypt', 'decrypt']);
    chaveSalt = salt;
    if (guardar && !App.apagando) { try { localStorage.setItem(CHAVE_LOCAL, JSON.stringify({ salt: salt, k: paraB64(bruta) })); } catch (e) { /* sem espaço */ } }
    return chave;
  }
  function cfg() { return App.S && App.S.notasCfg; }
  // tenta abrir a chave com uma senha (principal ou de visualização)
  async function desembrulhar(senha, cfgObj) {
    const c = cfgObj || cfg(); if (!c || !senha) return null;
    for (const w of [c.p, c.l]) {
      if (!w) continue;
      try {
        const bruta = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: deB64(w.iv) }, await derivar(senha, c.salt), deB64(w.ct)));
        return usarBruta(bruta, c.salt, true);
      } catch (e) { /* senha não é esta */ }
    }
    return null;
  }
  async function chaveGuardada() {
    const c = cfg(); if (!c) return null;
    if (chave && chaveSalt === c.salt) return chave;
    try {
      const g = JSON.parse(localStorage.getItem(CHAVE_LOCAL) || 'null');
      if (g && g.salt === c.salt) return usarBruta(deB64(g.k), g.salt, false);
    } catch (e) { /* ignore */ }
    if (App.notasSenha) { const k = await desembrulhar(App.notasSenha); if (k) return k; }
    return null;
  }
  // Chave para um notasCfg qualquer (ex.: o que veio do Gist), sem perguntar nada: memória, aparelho ou senha da sessão.
  async function chaveDe(cfgObj) {
    if (!cfgObj || !cfgObj.salt) return null;
    if (chave && chaveSalt === cfgObj.salt) return chave;
    try {
      const g = JSON.parse(localStorage.getItem(CHAVE_LOCAL) || 'null');
      if (g && g.salt === cfgObj.salt) return usarBruta(deB64(g.k), g.salt, false);
    } catch (e) { /* ignore */ }
    if (App.notasSenha) return desembrulhar(App.notasSenha, cfgObj);
    return null;
  }
  // Cifra/decifra um JSON com a chave das notas (usado nos reembolsos que vão para o Gist, AIS-FC-05)
  async function cifrarJSON(k, obj, salt) {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: iv }, k, new TextEncoder().encode(JSON.stringify(obj))));
    return { v: 1, alg: 'AES-GCM', chave: salt, iv: paraB64(iv), ct: paraB64(ct) };
  }
  async function decifrarJSON(k, env) {
    if (!env || env.v !== 1 || typeof env.iv !== 'string' || typeof env.ct !== 'string') throw new Error('bloco cifrado inválido');
    const t = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: deB64(env.iv) }, k, deB64(env.ct));
    return JSON.parse(new TextDecoder().decode(t));
  }
  // Troca de senhas: abre a chave das notas com a senha atual e embrulha de novo com as senhas novas.
  // Mantém o mesmo salt e a mesma chave: notas, reembolsos cifrados e a chave guardada nos aparelhos continuam valendo.
  async function reembrulhar(senhaAtual, novaP, novaL, cfgObj) {
    const c = cfgObj || cfg(); if (!c) return null;
    let bruta = null;
    for (const w of [c.p, c.l]) {
      if (!w || bruta) continue;
      try { bruta = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: deB64(w.iv) }, await derivar(senhaAtual, c.salt), deB64(w.ct))); } catch (e) { /* não é esta */ }
    }
    if (!bruta) throw new Error('A senha atual não abre a chave das notas');
    const novo = { v: 1, salt: c.salt, p: await embrulhar(bruta, novaP, c.salt), em: Date.now() };
    if (novaL) novo.l = await embrulhar(bruta, novaL, c.salt);
    // confere antes de devolver: as senhas novas abrem a mesma chave
    for (const par of [[novo.p, novaP], [novo.l, novaL]]) {
      if (!par[0]) continue;
      const volta = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: deB64(par[0].iv) }, await derivar(par[1], c.salt), deB64(par[0].ct)));
      if (paraB64(volta) !== paraB64(bruta)) throw new Error('Conferência da chave das notas falhou');
    }
    return novo;
  }
  function chaveDisponivel() {
    const c = cfg(); if (!c) return false;
    if (chave && chaveSalt === c.salt) return true;
    try { const g = JSON.parse(localStorage.getItem(CHAVE_LOCAL) || 'null'); return !!(g && g.salt === c.salt); } catch (e) { return false; }
  }
  // 1ª vez: cria a chave e embrulha com as duas senhas (confere cada uma contra o dados.js)
  async function ativar(senhaP, senhaL) {
    const d = window.DADOS_CRIPT;
    try { if (d && d.sync) await App.abrirSync(senhaP); else if (d) await App.abrirCofre(senhaP); }
    catch (e) { throw new Error('Senha principal incorreta'); }
    let temL = false;
    if (d && d.leitura) {
      try { temL = !!(await App.abrirLeitura(senhaL)); } catch (e) { throw new Error('Senha de visualização incorreta'); }
    }
    const salt = paraB64(crypto.getRandomValues(new Uint8Array(16)));
    const bruta = crypto.getRandomValues(new Uint8Array(32));
    const novo = { v: 1, salt: salt, p: await embrulhar(bruta, senhaP, salt) };
    if (temL) novo.l = await embrulhar(bruta, senhaL, salt);
    await usarBruta(bruta, salt, true);
    App.mudar(function (S) { S.notasCfg = novo; });
    return chave;
  }
  // garante a chave: usa a guardada, pede a senha ou faz a ativação
  function garantirChave() {
    return chaveGuardada().then(function (k) {
      if (k) return k;
      return new Promise(function (ok) {
        const c = cfg();
        if (!c) {
          if (App.leitura) { App.toast('Ainda não há notas anexadas'); ok(null); return; }
          App.modal({
            titulo: 'Ativar notas fiscais',
            corpo: '<p class="nota">As notas são embaralhadas no aparelho antes de subir. Só abre quem souber uma das senhas do app.</p>' +
              App.campo('Senha principal', 'sp', '', 'type="password" autocomplete="off" autofocus') +
              App.campo('Senha de visualização (da Luana)', 'sl', '', 'type="password" autocomplete="off"') + '<div id="atvSt" class="ocr-status" hidden></div>',
            botoes: [{ txt: 'Cancelar', acao: function () { ok(null); } }, { txt: 'Ativar', cls: 'pri', principal: true, acao: function (dd, f) {
              const st = f.querySelector('#atvSt'); st.hidden = false; st.className = 'ocr-status'; st.textContent = 'Conferindo as senhas…';
              ativar(dd.sp, dd.sl).then(function (k) { App.fecharModal(); App.toast('Notas fiscais ativadas'); ok(k); })
                .catch(function (e) { st.className = 'ocr-status aviso'; st.textContent = e.message; });
              return false;
            } }]
          });
          return;
        }
        App.modal({
          titulo: 'Senha para abrir as notas',
          corpo: '<p class="nota">Só na primeira vez neste aparelho.</p>' + App.campo('Senha do app', 'senha', '', 'type="password" autocomplete="off" autofocus') + '<div id="chvSt" class="ocr-status" hidden></div>',
          botoes: [{ txt: 'Cancelar', acao: function () { ok(null); } }, { txt: 'Abrir', cls: 'pri', principal: true, acao: function (dd, f) {
            const st = f.querySelector('#chvSt'); st.hidden = false; st.className = 'ocr-status'; st.textContent = 'Conferindo…';
            desembrulhar(dd.senha).then(function (k2) {
              if (!k2) { st.className = 'ocr-status aviso'; st.textContent = 'Senha incorreta'; return; }
              App.fecharModal(); ok(k2);
            });
            return false;
          } }]
        });
      });
    });
  }

  // ---------- rede (trocável nos testes) ----------
  function cab() { return { Authorization: 'Bearer ' + window.Sync.cfg.token, Accept: 'application/vnd.github+json', 'Content-Type': 'application/json' }; }
  async function jsonOk(r) { if (!r.ok) throw new Error('GitHub ' + r.status); return r.json(); }
  const rede = {
    criar: function (desc, files) { return fetch(API + '/gists', { method: 'POST', headers: cab(), body: JSON.stringify({ description: desc, public: false, files: files }) }).then(jsonOk); },
    editar: function (id, files) { return fetch(API + '/gists/' + encodeURIComponent(id), { method: 'PATCH', headers: cab(), body: JSON.stringify({ files: files }) }).then(jsonOk); },
    apagar: function (id) { return fetch(API + '/gists/' + encodeURIComponent(id), { method: 'DELETE', headers: cab() }).then(function (r) { if (!r.ok && r.status !== 404) throw new Error('GitHub ' + r.status); }); },
    baixar: function (url) { return fetch(url).then(function (r) { if (!r.ok) throw new Error('GitHub ' + r.status); return r.text(); }); }
  };

  // ---------- dono da nota (conta de um mês ou compra do cartão) ----------
  function acharDono(ref) {
    const S = App.S; if (!S) return null;
    if (ref.tipo === 'conta') { const m = S.meses[ref.k]; return m ? m.contas.find(function (c) { return c.id === ref.id; }) || null : null; }
    if (ref.tipo === 'reembolso' || ref.tipo === 'reembComp') return (S.reembolsos || []).find(function (r) { return r.id === ref.id; }) || null;
    return S.compras.find(function (c) { return c.id === ref.id; }) || null;
  }
  // reembolso tem 2 listas: a nota fiscal (notas) e o print do pedido de reembolso (comprov)
  function campoDe(ref) { return ref.tipo === 'reembComp' ? 'comprov' : 'notas'; }
  function iconeDe(tipo) { return tipo === 'reembComp' ? '🧾' : '📎'; }
  function nomeDono(ref, o) { if (ref.tipo === 'reembolso') return o.nome; if (ref.tipo === 'reembComp') return o.nome + ' · reembolso'; return ref.tipo === 'conta' ? FC.rotuloConta(App.S, ref.k, o) + ' · ' + FC.nomeMesCurto(ref.k) : o.desc; }
  function tamTxt(b) { return b >= 1048576 ? (b / 1048576).toFixed(1).replace('.', ',') + ' MB' : Math.max(1, Math.round(b / 1024)) + ' KB'; }

  // foto grande: reduz para no máximo 2400 px (JPEG). PDF vai como está.
  function prepararArquivo(arq) {
    if (!/^image\/(jpe?g|png|webp)$/i.test(arq.type || '')) return Promise.resolve(arq);
    return new Promise(function (ok) {
      const url = URL.createObjectURL(arq), img = new Image();
      img.onload = function () {
        const max = 2400, esc = Math.min(1, max / Math.max(img.width, img.height));
        if (esc === 1 && arq.size < 3 * 1048576) { URL.revokeObjectURL(url); ok(arq); return; }
        const c = document.createElement('canvas'); c.width = Math.round(img.width * esc); c.height = Math.round(img.height * esc);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url);
        c.toBlob(function (b) { ok(b && b.size < arq.size ? new File([b], arq.name.replace(/\.\w+$/, '') + '.jpg', { type: 'image/jpeg' }) : arq); }, 'image/jpeg', 0.85);
      };
      img.onerror = function () { URL.revokeObjectURL(url); ok(arq); };
      img.src = url;
    });
  }

  // Cifra e sobe o arquivo; grava a nota na conta/compra. aoProgresso(texto) opcional.
  async function enviarArquivo(ref, arquivo, aoProgresso) {
    const msg = aoProgresso || function () {};
    if (App.leitura) throw new Error('Somente visualização');
    if (!window.Sync || !window.Sync.cfg.token) throw new Error('Ligue a sincronização para enviar notas');
    if (!acharDono(ref)) throw new Error('Item não encontrado');
    const k = await garantirChave(); if (!k) throw new Error('cancelado');
    msg('Preparando…');
    const arq = await prepararArquivo(arquivo);
    if (arq.size > LIMITE) throw new Error('Arquivo com ' + tamTxt(arq.size) + ' (máximo 15 MB)');
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv: iv }, k, await arq.arrayBuffer());
    const b64 = await blobParaB64(new Blob([iv, ct]));
    const partes = []; for (let i = 0; i < b64.length; i += PARTE) partes.push(b64.slice(i, i + PARTE));
    const nomeP = function (i) { return 'nota-' + (i + 1) + '.txt'; };
    msg('Enviando 1/' + partes.length + '…');
    let g = await rede.criar('Finanças Casa · nota (cifrada)', { [nomeP(0)]: { content: partes[0] } });
    let urls;
    try {
      for (let i = 1; i < partes.length; i++) { msg('Enviando ' + (i + 1) + '/' + partes.length + '…'); g = await rede.editar(g.id, { [nomeP(i)]: { content: partes[i] } }); }
      urls = partes.map(function (p, i) { const f = g.files && g.files[nomeP(i)]; return f && f.raw_url; });
      if (urls.some(function (u) { return !u; })) throw new Error('GitHub não devolveu os links');
    } catch (e) {
      // envio pela metade: apaga o Gist recém-criado; se nem isso der, guarda para apagar depois (AIS-FC-08)
      try { await rede.apagar(g.id); } catch (e2) { orfaos.adicionar(g.id); }
      throw e;
    }
    const meta = { id: FC.uid(), g: g.id, nome: String(arq.name || 'nota').slice(0, 80), tipo: arq.type || 'application/octet-stream', tam: arq.size, partes: urls, em: App.hojeISO() };
    App.mudar(function () { const o = acharDono(ref), c = campoDe(ref); if (o) o[c] = (o[c] || []).concat([meta]); });
    return meta;
  }
  async function baixarBytes(meta) {
    const k = await garantirChave(); if (!k) throw new Error('cancelado');
    const txt = (await Promise.all(meta.partes.map(function (u) { return rede.baixar(u); }))).join('');
    const tudo = await b64ParaBytes(txt);
    return new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: tudo.subarray(0, 12) }, k, tudo.subarray(12)));
  }

  // Apaga os Gists de uma lista de anexos. Devolve os que falharam (para manter como "remoção pendente").
  async function apagarAnexos(lista) {
    const falhas = [];
    for (const m of lista || []) { try { await rede.apagar(m.g); } catch (e) { falhas.push(m); } }
    return falhas;
  }
  // Gists de envios que falharam pela metade e não puderam ser apagados na hora (só neste aparelho)
  const CHAVE_ORFAOS = 'financasCasa.anexosOrfaos';
  const orfaos = {
    lista: function () { try { const l = JSON.parse(localStorage.getItem(CHAVE_ORFAOS) || '[]'); return Array.isArray(l) ? l.filter(function (x) { return typeof x === 'string'; }) : []; } catch (e) { return []; } },
    gravar: function (l) { if (App.apagando) return; try { if (l.length) localStorage.setItem(CHAVE_ORFAOS, JSON.stringify(l)); else localStorage.removeItem(CHAVE_ORFAOS); } catch (e) { /* sem espaço */ } },
    adicionar: function (id) { const l = orfaos.lista(); if (l.indexOf(id) < 0) l.push(id); orfaos.gravar(l); },
    limpar: async function () {
      if (!window.Sync || !window.Sync.cfg.token) return 0;
      const restam = [];
      for (const id of orfaos.lista()) { try { await rede.apagar(id); } catch (e) { restam.push(id); } }
      orfaos.gravar(restam);
      return restam.length;
    }
  };

  // ---------- telas ----------
  function refDe(el) { return { tipo: el.dataset.tipo, id: el.dataset.id, k: el.dataset.k || null }; }
  function attrs(tipo, id, k) { return ' data-tipo="' + App.esc(tipo) + '" data-id="' + App.esc(id) + '"' + (k ? ' data-k="' + App.esc(k) + '"' : ''); }
  App.notas = {
    rede: rede, enviarArquivo: enviarArquivo, baixarBytes: baixarBytes, desembrulhar: desembrulhar, reembrulhar: reembrulhar, garantirChave: garantirChave,
    apagarAnexos: apagarAnexos, orfaos: orfaos, chaveDe: chaveDe, cifrarJSON: cifrarJSON, decifrarJSON: decifrarJSON, chaveDisponivel: chaveDisponivel,
    esquecerChave: function () { chave = null; chaveSalt = null; try { localStorage.removeItem(CHAVE_LOCAL); } catch (e) { /* ignore */ } },
    // etiqueta 📎 no item (toque abre as notas, também no modo visualização)
    tagHTML: function (tipo, id, k, lst) { const n = (lst || []).length; return n ? '<span class="tag nota" data-act="notasItem"' + attrs(tipo, id, k) + '>' + iconeDe(tipo) + ' ' + n + '</span>' : ''; },
    botaoHTML: function (tipo, id, k, lst, longo) {
      const n = (lst || []).length;
      if (!n && App.leitura) return '';
      return '<button type="button" class="btn peq nota-btn" data-act="notasItem"' + attrs(tipo, id, k) + '>' + iconeDe(tipo) + ' ' + (longo ? (tipo === 'reembComp' ? 'Print do reembolso' : 'Notas fiscais') + (n ? ' (' + n + ')' : '') : (n ? n + (n > 1 ? ' notas' : ' nota') : 'Nota')) + '</button>';
    }
  };
  function abrirLista(ref) {
    const o = acharDono(ref); if (!o) { App.toast('Item não encontrado'); return; }
    aberto = ref;
    const lst = o[campoDe(ref)] || [];
    const linhas = lst.map(function (n) {
      return '<div class="nota-linha"><div style="min-width:0"><div class="nome">' + (/^image\//.test(n.tipo) ? '🖼️ ' : '📄 ') + App.esc(n.nome) + '</div>' +
        '<div class="sub"><span class="tag">' + tamTxt(n.tam) + '</span><span class="tag">enviada ' + App.dataCurta(n.em) + '</span>' +
        (n.removerPendente ? '<span class="tag bad">remoção pendente</span>' : '') + '</div></div>' +
        '<button type="button" class="btn" data-act="notaBaixar" data-nid="' + App.esc(n.id) + '">⬇ Abrir</button>' +
        (App.leitura ? '' : '<button type="button" class="btn perigo" data-act="notaRemover" data-nid="' + App.esc(n.id) + '" aria-label="' + (n.removerPendente ? 'Tentar remover de novo' : 'Remover') + ' ' + App.esc(n.nome) + '">✕</button>') + '</div>';
    }).join('') || '<div class="vazio">Nenhuma nota anexada</div>';
    App.modal({
      titulo: iconeDe(ref.tipo) + ' ' + nomeDono(ref, o), folha: true,
      corpo: '<div class="notas-lista">' + linhas + '</div>' +
        (App.leitura ? '' : '<input type="file" id="notaArq" accept="application/pdf,.pdf,image/*" hidden>' +
          '<div class="linha-btns" style="margin-top:10px"><button type="button" class="btn pri" id="notaAnexar">' + (ref.tipo === 'reembComp' ? '🧾 Anexar print (foto ou PDF)' : '📎 Anexar nota (PDF ou foto)') + '</button></div>') +
        '<div id="notaSt" class="ocr-status" hidden></div>',
      aoAbrir: function (f) {
        const b = f.querySelector('#notaAnexar'), arq = f.querySelector('#notaArq'), st = f.querySelector('#notaSt');
        if (!b) return;
        b.onclick = function (ev) {
          ev.preventDefault();
          // com a chave já no aparelho, o seletor abre no mesmo toque (o iPhone exige isso);
          // senão pede a senha (ou ativa) e volta para esta lista
          if (chaveDisponivel()) { arq.value = ''; arq.click(); return; }
          garantirChave().then(function (k2) { if (k2) abrirLista(ref); });
        };
        arq.onchange = function () {
          const a = arq.files[0]; if (!a) return;
          b.disabled = true; st.hidden = false; st.className = 'ocr-status';
          enviarArquivo(ref, a, function (t) { st.textContent = t; })
            .then(function (m) { App.toast('Nota anexada: ' + m.nome); abrirLista(ref); })
            .catch(function (e) { b.disabled = false; st.className = 'ocr-status aviso'; st.textContent = e.message === 'cancelado' ? 'Cancelado' : 'Não enviei: ' + e.message; });
        };
      },
      botoes: [{ txt: 'Fechar', principal: true }]
    });
  }
  function mostrarArquivo(meta, bytes) {
    if (ultUrl) URL.revokeObjectURL(ultUrl);
    const blob = new Blob([bytes], { type: meta.tipo }); ultUrl = URL.createObjectURL(blob);
    const arq = new File([blob], meta.nome, { type: meta.tipo });
    const podeComp = !!(navigator.canShare && navigator.canShare({ files: [arq] }));
    App.modal({
      titulo: meta.nome, folha: true,
      corpo: (/^image\//.test(meta.tipo) ? '<img class="nota-prev" src="' + ultUrl + '" alt="">' : '<p class="nota">' + tamTxt(meta.tam) + '</p>') +
        '<div class="linha-btns" style="margin-top:10px"><a class="btn pri" href="' + ultUrl + '" download="' + App.esc(meta.nome) + '">⬇ Baixar</a>' +
        '<a class="btn" href="' + ultUrl + '" target="_blank" rel="noopener">Abrir em outra aba</a>' +
        (podeComp ? '<button type="button" class="btn" id="notaComp">Compartilhar / salvar</button>' : '') + '</div>',
      aoAbrir: function (f) { const c = f.querySelector('#notaComp'); if (c) c.onclick = function (ev) { ev.preventDefault(); navigator.share({ files: [arq], title: meta.nome }).catch(function () { /* cancelou */ }); }; },
      botoes: [{ txt: '← Notas', esq: true, acao: function () { if (aberto) setTimeout(function () { abrirLista(aberto); }, 30); } }, { txt: 'Fechar', principal: true }]
    });
  }
  // botões das notas que ficam dentro das janelas (o clique global do app ignora o que está no #modal)
  document.addEventListener('click', function (ev) {
    const el = ev.target.closest('#modal [data-act]'); if (!el) return;
    const a = el.dataset.act;
    if (['notasItem', 'notaBaixar', 'notaRemover'].indexOf(a) < 0) return;
    ev.preventDefault();
    if (App.leitura && a === 'notaRemover') { App.toast('Somente visualização'); return; }
    App.acts[a](el, ev);
  });
  App.acts.notasItem = function (el, ev) { if (ev) ev.stopPropagation(); abrirLista(refDe(el)); };
  App.acts.notaBaixar = function (el) {
    if (!aberto) return;
    const o = acharDono(aberto), meta = o && (o[campoDe(aberto)] || []).find(function (n) { return n.id === el.dataset.nid; });
    if (!meta) return;
    const st = document.getElementById('notaSt'); if (st) { st.hidden = false; st.className = 'ocr-status'; st.textContent = 'Baixando…'; }
    const ref = aberto;
    baixarBytes(meta).then(function (b) { mostrarArquivo(meta, b); })
      .catch(function (e) { if (e.message === 'cancelado') { abrirLista(ref); return; } App.toast('Não consegui abrir: ' + e.message); const s2 = document.getElementById('notaSt'); if (s2) { s2.className = 'ocr-status aviso'; s2.textContent = 'Não consegui abrir: ' + e.message; } });
  };
  App.acts.notaRemover = function (el) {
    if (!aberto) return;
    const ref = aberto, o = acharDono(ref), meta = o && (o[campoDe(ref)] || []).find(function (n) { return n.id === el.dataset.nid; });
    if (!meta) return;
    App.confirmar('Remover a nota "' + meta.nome + '"? Ela será apagada do GitHub.', function () {
      // a referência só sai depois que o GitHub confirmar a exclusão (AIS-FC-08)
      rede.apagar(meta.g).then(function () {
        App.mudar(function () { const d = acharDono(ref); if (d) d[campoDe(ref)] = (d[campoDe(ref)] || []).filter(function (n) { return n.id !== meta.id; }); });
        App.toast('Nota removida'); setTimeout(function () { abrirLista(ref); }, 30);
      }, function () {
        App.mudar(function () { const d = acharDono(ref); const n = d && (d[campoDe(ref)] || []).find(function (x) { return x.id === meta.id; }); if (n) n.removerPendente = true; });
        App.toast('Não consegui apagar no GitHub: remoção pendente. Tente de novo com internet.'); setTimeout(function () { abrirLista(ref); }, 30);
      });
    }, 'Remover');
  };
})();
