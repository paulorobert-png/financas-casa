/* Finanças Casa — núcleo de regras (sem DOM). Usado pelo app.js e pelos testes em Node. */
(function (root) {
  'use strict';

  const MESES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
  const MESES_CURTO = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
  const CATEGORIAS_PADRAO = ['MERCADO', 'COMIDA', 'FARMÁCIA', 'COMBUSTÍVEL', 'RESTAURANTE', 'LAZER', 'SAÚDE', 'ROUPAS', 'CASA', 'ASSINATURAS', 'TRANSPORTE', 'EDUCAÇÃO', 'PETS', 'SEGURO', 'OUTROS'];

  // ---------- utilidades ----------
  function uid() { return Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-4); }
  function r2(v) { return Math.round((Number(v) || 0) * 100) / 100; }
  function mesKey(y, m) { return y + '-' + String(m).padStart(2, '0'); }
  function parseMes(k) { const p = String(k).split('-'); return { y: Number(p[0]), m: Number(p[1]) }; }
  function addMes(k, n) { const p = parseMes(k); const t = p.y * 12 + (p.m - 1) + n; return mesKey(Math.floor(t / 12), (t % 12) + 1); }
  function difMes(a, b) { const pa = parseMes(a), pb = parseMes(b); return (pb.y * 12 + pb.m) - (pa.y * 12 + pa.m); }
  function hojeKey(d) { d = d || new Date(); return mesKey(d.getFullYear(), d.getMonth() + 1); }
  function nomeMes(k) { const p = parseMes(k); return MESES[p.m - 1] + ' ' + p.y; }
  function nomeMesCurto(k) { const p = parseMes(k); return MESES_CURTO[p.m - 1] + '/' + String(p.y).slice(2); }
  function diasNoMes(k) { const p = parseMes(k); return new Date(p.y, p.m, 0).getDate(); }
  function dataVenc(k, dia) {
    const d = Math.min(Math.max(parseInt(dia, 10) || 1, 1), diasNoMes(k));
    return k + '-' + String(d).padStart(2, '0');
  }
  // Vencimento: dia 'dia' do mês k + deslocamento (na planilha a conta do mês M vence no mês M+1)
  function vencDe(S, k, dia) { return dataVenc(addMes(k, (S && S.vencOffset) || 0), dia); }
  function normNome(s) { return String(s == null ? '' : s).replace(/\s+/g, ' ').trim(); }
  function noIntervalo(k, inicio, fim) { return (!inicio || k >= inicio) && (!fim || k <= fim); }

  // "1/5", "2 / 10" -> {ini, total}
  function parseParcela(txt) {
    const m = String(txt || '').match(/^\s*(\d{1,3})\s*\/\s*(\d{1,3})\s*$/);
    if (!m) return null;
    const ini = +m[1], total = +m[2];
    if (ini < 1 || total < 1 || ini > total) return null;
    return { ini: ini, total: total };
  }
  // "Ipad 1/3" -> {base:'Ipad', ini:1, total:3}
  function extrairParcelaNome(nome) {
    const m = normNome(nome).match(/^(.*?)[\s\-–(]*(\d{1,3})\s*\/\s*(\d{1,3})\)?$/);
    if (!m || !m[1]) return null;
    const ini = +m[2], total = +m[3];
    if (total < 2 || ini < 1 || ini > total) return null;
    return { base: normNome(m[1]), ini: ini, total: total };
  }
  // "R$ 1.234,56" | "-R$ 10,50" | "84,7" | "1234.56" -> número (null se vazio/inválido)
  function parseValor(s) {
    if (typeof s === 'number') return isFinite(s) ? r2(s) : null;
    let t = String(s == null ? '' : s).trim();
    if (!t) return null;
    const neg = /^-|^\(|-\s*$/.test(t.replace(/R\$\s*/, ''));
    t = t.replace(/[R$\s()]/g, '').replace(/^-/, '').replace(/-$/, '');
    if (!t) return null;
    if (t.indexOf(',') >= 0) t = t.replace(/\./g, '').replace(',', '.');
    else if (/^\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, '');
    const v = Number(t);
    if (!isFinite(v)) return null;
    return r2(neg ? -v : v);
  }

  // Faz conta no campo de valor: "2000 + 1000", "1.500,00 - 250", "300*2", "(100+50)/3".
  // Com 'atual', começar com um sinal soma no valor que já estava: "+ 1000" em 2000,00 = 3000,00.
  function calcular(txt, atual) {
    let t = String(txt == null ? '' : txt).replace(/R\$/gi, '').replace(/[×xX]/g, '*').replace(/÷/g, '/').replace(/\s+/g, '');
    if (!t) return null;
    if (atual != null && /^[+\-*/]/.test(t)) t = String(r2(atual)).replace('.', ',') + t;
    // números: "1.234,56" ou "1234,56" ou "1234.56"
    const toks = []; const re = /(\d[\d.,]*)|([+\-*/()])/g; let m, fim = 0;
    while ((m = re.exec(t))) {
      if (m.index !== fim) return null; // caractere estranho
      fim = re.lastIndex;
      if (m[1]) { const v = parseValor(m[1]); if (v == null) return null; toks.push(v); } else toks.push(m[2]);
    }
    if (fim !== t.length || !toks.length) return null;
    let i = 0;
    function prim() {
      const k = toks[i];
      if (k === '-') { i++; const v = prim(); return v == null ? null : -v; }
      if (k === '+') { i++; return prim(); }
      if (k === '(') { i++; const v = soma(); if (toks[i] !== ')') return null; i++; return v; }
      if (typeof k === 'number') { i++; return k; }
      return null;
    }
    function mult() {
      let v = prim();
      while (v != null && (toks[i] === '*' || toks[i] === '/')) {
        const op = toks[i++], b = prim(); if (b == null) return null;
        if (op === '/' && b === 0) return null;
        v = op === '*' ? v * b : v / b;
      }
      return v;
    }
    function soma() {
      let v = mult();
      while (v != null && (toks[i] === '+' || toks[i] === '-')) {
        const op = toks[i++], b = mult(); if (b == null) return null;
        v = op === '+' ? v + b : v - b;
      }
      return v;
    }
    const v = soma();
    return v == null || i !== toks.length || !isFinite(v) ? null : r2(v);
  }

  // ---------- leitura de foto/print (texto vindo do OCR) ----------
  const CAT_REGRAS = [
    ['SEGURO', /segur|lovi|loovi|porto seguro/], ['FARMÁCIA', /farm[aá]c|drog|raia|pague menos|panvel/],
    ['COMBUSTÍVEL', /gasolin|posto|etanol|combust|shell|ipiranga|petrobras|\bbr mania/],
    ['MERCADO', /mercado(?!\s*(livre|car|pago))|supermerc|atacad|assa[ií]|carrefour|hortifr|sacol[aã]o|padaria|p[aã]o de a[cç]ucar|\bextra\b|\bdia\b/],
    ['COMIDA', /comida|ifood|lanche|pizza|burg|a[cç]a[ií]|restaur|almo[cç]|jantar|caf[eé]|sorvete|mc ?donald|\bbk\b|habib|pastel|doceria|bolo|outback|subway/],
    ['TRANSPORTE', /uber|\b99\b|ped[aá]gio|estaciona|metr[oô]|[oô]nibus|bilhete|sem parar|conectcar|veloe/],
    ['ASSINATURAS', /vivo|netflix|spotify|prime video|\btim\b|claro|youtube|disney|hbo|\bmax\b|apple\.com|google|icloud|deezer|globoplay/],
    ['SAÚDE', /psic|pisic|psiq|pisiq|exame|m[eé]dic|dentist|laborat|consulta|hospital|cl[ií]nic|vacina|terapia/],
    ['EDUCAÇÃO', /curso|ingl[eê]s|escola|livrar|faculd|udemy|alura/],
    ['CARRO', /auto ?el[eé]tric|mercado car|mec[aâ]nic|pneu|oficina|lava ?r[aá]pido|ipva|licenciamento|detran/],
    ['CINEMA', /cinema|cinemark|kinoplex|ingresso/],
    ['LAZER', /pousada|cinema|viagem|ps5|steam|playstation|xbox|show|parque|hotel|booking|airbnb/],
    ['UNHA', /\bunha|manicure|esmalt/], ['BELEZA', /cabelo|sal[aã]o|barbe|maquiag|perfum|botic[aá]rio|natura|sephora/],
    ['ROUPAS', /roupa|sapato|t[eê]nis|renner|riachuelo|c&a|zara|centauro|netshoes/],
    ['CASA', /leroy|telhanorte|tok ?stok|camicado|m[oó]veis|colch|casas bahia|magazine|magalu/],
    ['PETS', /\bpet|petz|cobasi|ra[cç][aã]o|veterin/],
    ['COMPRAS ONLINE', /shopee|amazon|mercado ?livre|aliexpress|shein|temu/]
  ];
  const PARA_ACENTO = function (s) { return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(); };
  const PALAVRAS_FORA = /^(COMPRA|COMPRAS|APROVADA|APROVADO|CARTAO|CARTÃO|CARTOES|CARTÕES|CREDITO|CRÉDITO|DEBITO|DÉBITO|VALOR|TOTAL|FINAL|FATURA|PAGAMENTO|PIX|DATA|HORA|HOJE|ONTEM|BANCO|BRADESCO|NUBANK|ITAU|ITAÚ|SANTANDER|CAIXA|INTER|NU|BRL|REAL|REAIS|SALDO|LIMITE|DISPONIVEL|DISPONÍVEL|PARCELA|PARCELAS|VISA|MASTERCARD|ELO|AMEX|DE|DA|DO|EM|NO|NA|COM|PARA|SUA|SEU|OK|CVV|APP|NOTIFICACAO|NOTIFICAÇÃO|AGORA|COMPROVANTE|TRANSACAO|TRANSAÇÃO|ESTABELECIMENTO|LOCAL|LOJA|DESTINO|ORIGEM)$/;
  function limparDesc(s) {
    let d = String(s || '').replace(/\s+/g, ' ').trim();
    d = d.split(/\s(?:no valor|de r\$|r\$|rs\s?\d|às|as \d|em \d{1,2}\/|com o cart|com cart|cart[aã]o|final \d|foi|aprovad|para o|para a|\d{1,2}\/\d{1,2}|\d{1,2}:\d{2})/i)[0];
    d = d.replace(/[.,;:!\-–*]+$/, '').replace(/^[.,;:!\-–*\s]+/, '').trim();
    if (d.length < 2 || !/[A-Za-zÀ-ú]{2}/.test(d)) return null;
    d = d.toUpperCase();
    // só palavras de banco/notificação ("CRÉDITO", "CARTAO") não é nome de lugar
    if (d.split(' ').every(function (w) { return PALAVRAS_FORA.test(w.replace(/[^A-ZÀ-Ú0-9]/g, '')); })) return null;
    return d.slice(0, 40);
  }
  function sugerirCategoria(texto, categorias) {
    const t = PARA_ACENTO(texto);
    for (const r of CAT_REGRAS) {
      if (!r[1].test(t)) continue;
      const c = (categorias || []).find(function (x) { return PARA_ACENTO(x) === PARA_ACENTO(r[0]); });
      if (c) return c;
    }
    return null;
  }
  // Recebe o texto lido da imagem e devolve { valor, valores[], desc, cartaoId, cat }
  function lerGasto(texto, cartoes, categorias) {
    const linhas = String(texto || '').replace(/\r/g, '').split('\n').map(function (s) { return s.replace(/\s+/g, ' ').trim(); }).filter(Boolean);
    const achados = [];
    const reV = /(R\s?\$|RS|R5|BRL)?\s*(\d{1,3}(?:[.\s]\d{3})+,\d{2}|\d+,\d{2}|\d+\.\d{2}(?!\d))/gi;
    linhas.forEach(function (l, i) {
      let m; reV.lastIndex = 0;
      while ((m = reV.exec(l))) {
        let num = m[2]; const temRS = !!m[1];
        if (/^\d+\.\d{2}$/.test(num)) { if (!temRS) continue; num = num.replace('.', ','); }
        const v = parseValor(num.replace(/\s/g, '.'));
        if (v == null || v <= 0) continue;
        let sc = temRS ? 3 : 0;
        const ctx = l + ' ' + (linhas[i - 1] || '');
        if (/total|valor|compra|pagamento|aprovad|d[eé]bito|pix|pago/i.test(ctx)) sc += 2;
        if (/saldo|limite|dispon|anterior|juros|tarifa|cashback|m[ií]nimo/i.test(l)) sc -= 4;
        achados.push({ v: v, sc: sc, i: i });
      }
    });
    const porValor = {};
    achados.forEach(function (a) { if (!porValor[a.v] || porValor[a.v].sc < a.sc) porValor[a.v] = a; });
    const valores = Object.keys(porValor).map(function (k) { return porValor[k]; }).sort(function (a, b) { return b.sc - a.sc || a.i - b.i; });
    const junto = linhas.join(' ');
    // nome do lugar
    let desc = null;
    const pads = [/(?:estabelecimento|local|loja|favorecido|destino|benefici[aá]rio)\s*:?\s+([^\n]{2,50})/i,
      /(?:compra|pagamento|transa[cç][aã]o|gasto)[^.]*?\s(?:em|no|na)\s+(?!\d)([A-Za-zÀ-ú0-9][^\n]{2,50})/i,
      /\d{1,2}:\d{2}\s*[,\-]\s*([A-Za-zÀ-ú][^\n]{2,50})/];
    for (const re of pads) {
      for (const l of linhas.concat([junto])) { const m = l.match(re); if (m) { desc = limparDesc(m[1]); if (desc) break; } }
      if (desc) break;
    }
    if (!desc) { // trecho em MAIÚSCULAS que não seja palavra de banco/notificação
      let melhor = null;
      const reU = /\b([A-ZÀ-Ú][A-ZÀ-Ú0-9&.'*\/-]+(?:\s+[A-ZÀ-Ú0-9&.'*\/-]{2,}){0,4})\b/g; let m;
      while ((m = reU.exec(junto))) {
        const pal = m[1].split(' ').filter(function (w) { return !PALAVRAS_FORA.test(w.replace(/[^A-ZÀ-Ú0-9]/g, '')); });
        const s = pal.join(' ');
        if (s.replace(/[^A-ZÀ-Ú]/g, '').length < 3) continue;
        if (!melhor || s.length > melhor.length) melhor = s;
      }
      desc = melhor ? limparDesc(melhor) : null;
    }
    // cartão citado no texto
    const t = PARA_ACENTO(junto);
    let cartaoId = null, pos = Infinity;
    (cartoes || []).forEach(function (c) {
      const base = PARA_ACENTO(c.nome).replace(/^cartao\s+/, '');
      const nomes = [base].concat(base === 'nubank' ? ['nu pagamentos', 'nubank'] : []);
      nomes.forEach(function (n) { const i = t.indexOf(n); if (n.length >= 3 && i >= 0 && i < pos) { pos = i; cartaoId = c.id; } });
    });
    // data da compra (dd/mm, dd/mm/aa ou dd/mm/aaaa); sem ano = a mais recente que não está no futuro
    let data = null;
    const reD = /\b(\d{2})\/(\d{2})(?:\/(\d{4}|\d{2}))?\b/g; let mD;
    while (!data && (mD = reD.exec(junto))) {
      const dd = +mD[1], mm = +mD[2]; if (dd < 1 || dd > 31 || mm < 1 || mm > 12) continue;
      let aa = mD[3] ? +mD[3] : new Date().getFullYear(); if (aa < 100) aa += 2000;
      if (!mD[3] && new Date(aa, mm - 1, dd) > new Date()) aa--;
      data = aa + '-' + String(mm).padStart(2, '0') + '-' + String(dd).padStart(2, '0');
    }
    return {
      valor: valores.length ? valores[0].v : null, valores: valores.slice(0, 6).map(function (a) { return a.v; }),
      desc: desc, cartaoId: cartaoId, cat: sugerirCategoria((desc || '') + ' ' + junto, categorias), data: data
    };
  }

  // ---------- estado ----------
  function estadoVazio() {
    return {
      versao: 1,
      atualizadoEm: 0,
      vencOffset: 0,
      categorias: CATEGORIAS_PADRAO.slice(),
      aluguel: {
        valorFixo: 3200,
        taxas: [
          { id: uid(), nome: 'RATEIO GÁS', valor: 84.70 },
          { id: uid(), nome: 'FUNDO DE RESERVA', valor: 24.49 },
          { id: uid(), nome: 'AJUDA DE CUSTO', valor: 2.93 }
        ]
      },
      modelos: { entradas: [], contas: [] },
      cartoes: [],
      compras: [],
      reembolsos: [],
      financiamentos: [],
      meses: {}
    };
  }
  function normalizarEstado(S) {
    const base = estadoVazio();
    S = S && typeof S === 'object' ? S : {};
    for (const k of Object.keys(base)) if (S[k] == null) S[k] = base[k];
    S.log = Array.isArray(S.log) ? S.log : [];
    S.config = S.config && typeof S.config === 'object' ? S.config : {};
    S.modelos.entradas = S.modelos.entradas || [];
    S.modelos.contas = S.modelos.contas || [];
    S.reembolsos = Array.isArray(S.reembolsos) ? S.reembolsos : [];
    for (const k of Object.keys(S.meses)) {
      const m = S.meses[k];
      m.entradas = m.entradas || []; m.contas = m.contas || []; m.excluidos = m.excluidos || {};
    }
    return S;
  }
  function chavesMeses(S) { return Object.keys(S.meses).sort(); }

  // ---------- modelos (contas/entradas fixas e parceladas) ----------
  function parcelaModelo(mod, k) { return (mod.pIni || 1) + difMes(mod.inicio, k); }
  function modeloValido(mod, k) {
    if (!noIntervalo(k, mod.inicio, mod.fim)) return false;
    if (mod.pTotal) { const n = parcelaModelo(mod, k); return n >= 1 && n <= mod.pTotal; }
    return true;
  }
  function acharModeloConta(S, id) { return S.modelos.contas.find(function (x) { return x.id === id; }); }
  function acharModeloEntrada(S, id) { return S.modelos.entradas.find(function (x) { return x.id === id; }); }
  function acharCartao(S, id) { return S.cartoes.find(function (x) { return x.id === id; }); }
  function acharFin(S, id) { return S.financiamentos.find(function (x) { return x.id === id; }); }

  // ---------- financiamentos (carro, empréstimo) ----------
  function finInstancias(S, fin) {
    const out = [];
    for (const k of chavesMeses(S)) for (const ct of S.meses[k].contas) if (ct.tipo === 'fin' && ct.refId === fin.id) out.push({ k: k, ct: ct });
    return out;
  }
  // Cada mês com a conta do financiamento é 1 parcela, em ordem.
  function finAntesDe(S, fin, k) {
    let c = 0;
    for (const it of finInstancias(S, fin)) if (it.k < k) c++;
    return c;
  }
  function finNumero(S, fin, k) { return (fin.pagasAntes || 0) + finAntesDe(S, fin, k) + 1; }
  function finValido(S, fin, k) {
    if (!noIntervalo(k, fin.inicio, fin.fim)) return false;
    if (!fin.totalParcelas) return true;
    return finNumero(S, fin, k) <= fin.totalParcelas;
  }
  // Financiamento com cronograma (parcelas da planilha): a parcela do mês k é a que vence quando as contas de k são pagas
  function finParcelaDoMes(S, fin, k) {
    if (!fin.parcelas) return null;
    const alvo = addMes(k, (S && S.vencOffset) || 0);
    return fin.parcelas.find(function (p) { return !p.antecipada && p.venc && p.venc.slice(0, 7) === alvo; }) || null;
  }
  // Marca/desmarca uma parcela no cronograma e na conta do mês correspondente (os dois ficam iguais)
  function marcarParcela(S, fin, n, pago, data) {
    const p = (fin.parcelas || []).find(function (x) { return x.n === n; });
    if (p) {
      p.pago = !!pago; p.pagoEm = pago ? (data || p.pagoEm || p.venc) : null;
      if (!pago) p.antecipada = false;
    }
    for (const it of finInstancias(S, fin)) if (it.ct.parcN === n) { it.ct.pago = !!pago; it.ct.pagoEm = pago ? (data || it.ct.pagoEm || it.ct.venc) : null; }
  }
  function finResumoCrono(S, fin) {
    const ps = fin.parcelas, pagas = ps.filter(function (p) { return p.pago; }), abertas = ps.filter(function (p) { return !p.pago; });
    const soma = function (a) { return r2(a.reduce(function (s, p) { return s + (Number(p.valor) || 0); }, 0)); };
    const ent = fin.entrada && fin.entrada.pago ? Number(fin.entrada.valor) || 0 : 0;
    const valorPago = r2(soma(pagas) + ent), valorRestante = soma(abertas);
    const ultima = abertas.length ? abertas[abertas.length - 1] : pagas[pagas.length - 1];
    return {
      pagas: pagas.length, pagasSistema: pagas.length, total: ps.length, restantes: abertas.length,
      valorPago: valorPago, valorRestante: valorRestante, valorTotal: r2(valorPago + valorRestante), valorEntrada: ent,
      pct: ps.length ? Math.min(100, Math.round(pagas.length / ps.length * 1000) / 10) : null,
      quitacao: ultima && ultima.venc ? ultima.venc.slice(0, 7) : null,
      antecipadas: ps.filter(function (p) { return p.antecipada; }), proxima: abertas[0] || null,
      instancias: finInstancias(S, fin), cronograma: true
    };
  }
  function finResumo(S, fin) {
    if (fin.parcelas && fin.parcelas.length) return finResumoCrono(S, fin);
    const inst = finInstancias(S, fin);
    let pagasSis = 0, valorSis = 0, primeiraAberta = null, ultimaPaga = null;
    for (const it of inst) {
      if (it.ct.pago) { pagasSis++; valorSis += Number(it.ct.valor) || 0; ultimaPaga = it.k; }
      else if (!primeiraAberta) primeiraAberta = it.k;
    }
    const pagasAntes = fin.pagasAntes || 0;
    const pagas = pagasAntes + pagasSis;
    const total = fin.totalParcelas || 0;
    const valorPago = r2(pagasAntes * (fin.parcela || 0) + valorSis);
    const restantes = total ? Math.max(0, total - pagas) : null;
    const valorRestante = restantes != null ? r2(restantes * (fin.parcela || 0)) : null;
    const valorTotal = valorRestante != null ? r2(valorPago + valorRestante) : null;
    let quitacao = null;
    if (restantes) {
      const base = primeiraAberta || (ultimaPaga ? addMes(ultimaPaga, 1) : hojeKey());
      quitacao = addMes(base, restantes - 1);
    } else if (restantes === 0) quitacao = ultimaPaga;
    return {
      pagas: pagas, pagasSistema: pagasSis, total: total, restantes: restantes,
      valorPago: valorPago, valorRestante: valorRestante, valorTotal: valorTotal,
      pct: total ? Math.min(100, Math.round(pagas / total * 1000) / 10) : null,
      quitacao: quitacao, instancias: inst
    };
  }

  // ---------- cartões ----------
  // Retorna o nº da parcela da compra no mês k (0 = fixa), ou null se ela não aparece nesse mês.
  function compraEm(c, k) {
    if (c.pular && c.pular[k]) return null;
    // lançamento trazido da planilha: vale só no mês em que foi anotado (guarda o nº da parcela daquele mês)
    if (c.soMes) return k === c.inicio ? (c.pIni || 1) : null;
    if (c.fixo) return noIntervalo(k, c.inicio, c.fim) ? 0 : null;
    const d = difMes(c.inicio, k);
    if (d < 0) return null;
    const n = (c.pIni || 1) + d;
    return n <= (c.pTotal || 1) ? n : null;
  }
  function lancamentos(S, cartaoId, k) {
    const out = [];
    for (const c of S.compras) {
      if (c.cartaoId !== cartaoId) continue;
      const n = compraEm(c, k);
      if (n !== null) out.push({ c: c, n: n, v: valorParcela(c, n) });
    }
    return out;
  }
  function totalLancamentos(S, cartaoId, k) {
    let t = 0;
    for (const l of lancamentos(S, cartaoId, k)) t += l.v;
    return r2(t);
  }
  // Valor da parcela n. Com c.total (compra lançada pelo total), os centavos são distribuídos
  // para a soma das parcelas dar exatamente o total (214,58 em 3x = 71,52 + 71,53 + 71,53).
  function valorParcela(c, n) {
    const T = c.pTotal || 1;
    if (c.total == null || c.fixo || c.soMes || T <= 1 || !n) return Number(c.valor) || 0;
    const cents = Math.round(Number(c.total) * 100);
    if (!(cents > 0)) return Number(c.valor) || 0;
    const base = Math.floor(cents / T), resto = cents - base * T;
    return (base + (n > T - resto ? 1 : 0)) / 100;
  }
  function totalCompra(c) { return c.total != null ? r2(c.total) : r2((c.fixo ? 1 : (c.pTotal || 1)) * (Number(c.valor) || 0)); }
  // quanto ainda falta pagar depois da parcela n
  function restoCompra(c, n) {
    if (c.fixo || !n) return 0;
    let t = 0; for (let i = n + 1; i <= (c.pTotal || 1); i++) t += valorParcela(c, i);
    return r2(t);
  }
  // Já existe no mesmo cartão e mês um lançamento com o mesmo valor? (devolve o lançamento ou null)
  function duplicadoDe(S, c, k) {
    const n = compraEm(c, k); if (n === null) return null;
    const v = Math.round(valorParcela(c, n) * 100);
    return lancamentos(S, c.cartaoId, k).find(function (l) { return l.c.id !== c.id && Math.round(l.v * 100) === v; }) || null;
  }
  // ---------- saneamento do estado vindo de fora (backup importado, Gist) — AIS-FC-09 ----------
  // Confere tipos, limites, datas, meses, IDs, URLs e MIME types dos campos que o app usa. Campos desconhecidos só
  // são mantidos se forem simples (texto curto, número, booleano), para não perder dado de versões futuras.
  // IDs fora do padrão viram um ID interno novo, igual em todas as referências (mesmo texto → mesmo ID novo).
  const RE_ID = /^[A-Za-z0-9_-]{1,64}$/, RE_DATA = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/, RE_MES = /^\d{4}-(0[1-9]|1[0-2])$/;
  const RE_B64 = /^[A-Za-z0-9+/=]+$/, RE_URL_ANEXO = /^https:\/\/gist\.githubusercontent\.com\/[A-Za-z0-9_.\-/]+$/;
  const MIMES = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif', 'image/gif', 'application/octet-stream'];
  const CORES_OK = ['vermelho', 'laranja', 'amarelo', 'verde', 'azul', 'roxo', 'rosa', 'cinza'];
  const TIPOS_LOG = ['pago', 'novo', 'cartao', 'alterado', 'removido', 'sistema'];
  const LIMITES = { meses: 600, contas: 500, entradas: 200, compras: 20000, log: 50000, categorias: 200, anexos: 50, partes: 20, cartoes: 100, fins: 100, parcelas: 600, reembolsos: 5000, modelos: 1000 };
  function sanearEstado(obj) {
    const avisos = [];
    if (!obj || typeof obj !== 'object' || Array.isArray(obj)) throw new Error('backup inválido: não é um objeto');
    const hashId = function (s) {
      let a = 0x811c9dc5, b = 0x01000193; const t = String(s);
      for (let i = 0; i < t.length; i++) { const c = t.charCodeAt(i); a = Math.imul(a ^ c, 0x01000193) >>> 0; b = Math.imul(b ^ c, 0x85ebca6b) >>> 0; }
      return 'r' + a.toString(36) + b.toString(36);
    };
    const id = function (v, onde) {
      if (typeof v === 'string' && RE_ID.test(v)) return v;
      if (v == null || v === '') { avisos.push('ID vazio em ' + onde); return uid(); }
      avisos.push('ID fora do padrão em ' + onde); return hashId(v);
    };
    const ref = function (v) { return v == null || v === '' ? null : (typeof v === 'string' && RE_ID.test(v) ? v : hashId(v)); };
    const str = function (v, max) { if (v == null) return ''; return String(v).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').slice(0, max || 200); };
    const num = function (v, min, max) { const n = Number(v); if (!isFinite(n)) return 0; return Math.min(max == null ? 1e9 : max, Math.max(min == null ? -1e9 : min, n)); };
    const int = function (v, min, max) { return Math.round(num(v, min, max)); };
    const data = function (v) { return typeof v === 'string' && RE_DATA.test(v.slice(0, 10)) ? v.slice(0, 10) : null; };
    const mes = function (v) { return typeof v === 'string' && RE_MES.test(v) ? v : null; };
    const lista = function (v, max, onde) { if (!Array.isArray(v)) return []; if (v.length > max) { avisos.push(onde + ': cortado em ' + max); return v.slice(0, max); } return v; };
    const objeto = function (v) { return v && typeof v === 'object' && !Array.isArray(v) ? v : null; };
    // campos desconhecidos: só simples e curtos
    function extras(o, conhecidos, dest) {
      Object.keys(o).forEach(function (k) {
        if (conhecidos.indexOf(k) >= 0 || !/^[A-Za-z_][A-Za-z0-9_]{0,40}$/.test(k) || k === '__proto__' || k === 'constructor' || k === 'prototype') return;
        const v = o[k];
        if (typeof v === 'number' && isFinite(v)) dest[k] = v;
        else if (typeof v === 'boolean') dest[k] = v;
        else if (typeof v === 'string' && v.length <= 500) dest[k] = str(v, 500);
        else if (v !== null && v !== undefined) avisos.push('campo ignorado: ' + k);
      });
      return dest;
    }
    function anexos(v, onde) {
      return lista(v, LIMITES.anexos, onde).map(function (a) {
        a = objeto(a); if (!a) return null;
        if (typeof a.g !== 'string' || !/^[A-Za-z0-9]{1,64}$/.test(a.g)) { avisos.push('anexo sem Gist válido em ' + onde); return null; }
        const partes = lista(a.partes, LIMITES.partes, onde).filter(function (u) { return typeof u === 'string' && RE_URL_ANEXO.test(u); });
        if (!partes.length || partes.length !== (a.partes || []).length) { avisos.push('anexo com link inválido em ' + onde); return null; }
        const r = { id: id(a.id, onde), g: a.g, nome: str(a.nome, 120) || 'nota', tipo: MIMES.indexOf(a.tipo) >= 0 ? a.tipo : 'application/octet-stream', tam: int(a.tam, 0, 64 * 1024 * 1024), partes: partes, em: data(a.em) };
        if (a.removerPendente) r.removerPendente = true;
        return r;
      }).filter(Boolean);
    }
    function mapaBool(v, chaveOk) { const o = {}; const m = objeto(v); if (m) Object.keys(m).forEach(function (k) { const k2 = chaveOk(k); if (k2 && m[k]) o[k2] = true; }); return o; }
    const S = {};
    S.versao = int(obj.versao == null ? 1 : obj.versao, 0, 1000);
    S.atualizadoEm = num(obj.atualizadoEm, 0, 1e14);
    if (obj.rev != null) S.rev = int(obj.rev, 0, 1e12);
    S.vencOffset = int(obj.vencOffset, -12, 12);
    S.categorias = lista(obj.categorias, LIMITES.categorias, 'categorias').map(function (c) { return str(c, 40).toUpperCase(); }).filter(function (c, i, a) { return c && a.indexOf(c) === i; });
    if (!S.categorias.length) S.categorias = CATEGORIAS_PADRAO.slice();
    const al = objeto(obj.aluguel) || {};
    S.aluguel = { valorFixo: num(al.valorFixo, 0), taxas: lista(al.taxas, 50, 'taxas').map(function (x) { x = objeto(x) || {}; return { id: id(x.id, 'taxa'), nome: str(x.nome, 80), valor: num(x.valor) }; }) };
    const mod = objeto(obj.modelos) || {};
    const modelo = function (x, onde) {
      x = objeto(x); if (!x) return null;
      const r = extras(x, ['id', 'nome', 'valor', 'dia', 'inicio', 'fim', 'pIni', 'pTotal', 'formula'], {});
      r.id = id(x.id, onde); r.nome = str(x.nome, 120); r.valor = num(x.valor); r.inicio = mes(x.inicio); r.fim = mes(x.fim);
      if (x.dia != null) r.dia = int(x.dia, 1, 31);
      if (x.pTotal) { r.pTotal = int(x.pTotal, 1, 999); r.pIni = int(x.pIni || 1, 1, r.pTotal); }
      if (x.formula) r.formula = str(x.formula, 200);
      return r;
    };
    S.modelos = { contas: lista(mod.contas, LIMITES.modelos, 'modelos').map(function (x) { return modelo(x, 'conta fixa'); }).filter(Boolean),
      entradas: lista(mod.entradas, LIMITES.modelos, 'modelos').map(function (x) { return modelo(x, 'entrada fixa'); }).filter(Boolean) };
    S.cartoes = lista(obj.cartoes, LIMITES.cartoes, 'cartões').map(function (c) {
      c = objeto(c); if (!c) return null;
      return extras(c, ['id', 'nome', 'dia', 'inicio', 'fim'], { id: id(c.id, 'cartão'), nome: str(c.nome, 60) || 'Cartão', dia: int(c.dia || 10, 1, 31), inicio: mes(c.inicio), fim: mes(c.fim) });
    }).filter(Boolean);
    S.compras = lista(obj.compras, LIMITES.compras, 'compras').map(function (c) {
      c = objeto(c); if (!c) return null;
      const r = extras(c, ['id', 'cartaoId', 'desc', 'cat', 'valor', 'total', 'inicio', 'fim', 'pIni', 'pTotal', 'fixo', 'soMes', 'pular', 'cor', 'data', 'notas'], {});
      r.id = id(c.id, 'compra'); r.cartaoId = ref(c.cartaoId); r.desc = str(c.desc, 120); r.cat = str(c.cat, 40).toUpperCase() || 'OUTROS';
      r.valor = num(c.valor); r.inicio = mes(c.inicio);
      if (!r.inicio) { avisos.push('compra sem mês'); return null; }
      if (c.fixo) { r.fixo = true; r.fim = mes(c.fim); } else { r.pTotal = int(c.pTotal || 1, 1, 999); r.pIni = int(c.pIni || 1, 1, r.pTotal); if (c.fim) r.fim = mes(c.fim); }
      if (c.total != null && !c.fixo) r.total = num(c.total);
      if (c.soMes) r.soMes = true;
      if (c.pular) r.pular = mapaBool(c.pular, mes);
      if (CORES_OK.indexOf(c.cor) >= 0) r.cor = c.cor;
      if (data(c.data)) r.data = data(c.data);
      if (c.notas) r.notas = anexos(c.notas, 'compra');
      return r;
    }).filter(Boolean);
    S.financiamentos = lista(obj.financiamentos, LIMITES.fins, 'financiamentos').map(function (f) {
      f = objeto(f); if (!f) return null;
      const r = extras(f, ['id', 'nome', 'inicio', 'fim', 'dia', 'parcela', 'totalParcelas', 'pagasAntes', 'parcelas', 'entrada'], {});
      r.id = id(f.id, 'financiamento'); r.nome = str(f.nome, 80); r.inicio = mes(f.inicio); r.fim = mes(f.fim); r.dia = int(f.dia || 10, 1, 31); r.parcela = num(f.parcela);
      if (f.totalParcelas) r.totalParcelas = int(f.totalParcelas, 1, 999);
      if (f.pagasAntes != null) r.pagasAntes = int(f.pagasAntes, 0, 999);
      if (Array.isArray(f.parcelas)) r.parcelas = lista(f.parcelas, LIMITES.parcelas, 'parcelas').map(function (p) {
        p = objeto(p) || {};
        // campos simples a mais (ex.: total) passam adiante, como no resto do estado
        return extras(p, ['n', 'venc', 'valor', 'pago', 'pagoEm', 'antecipada'], { n: int(p.n, 1, 999), venc: data(p.venc), valor: num(p.valor), pago: !!p.pago, pagoEm: data(p.pagoEm), antecipada: !!p.antecipada });
      });
      const e = objeto(f.entrada); if (e) r.entrada = extras(e, ['valor', 'pago'], { valor: num(e.valor), pago: !!e.pago });
      return r;
    }).filter(Boolean);
    S.meses = {};
    const ms = objeto(obj.meses) || {};
    Object.keys(ms).slice(0, LIMITES.meses).forEach(function (k) {
      if (!mes(k)) { avisos.push('mês inválido ignorado'); return; }
      const m = objeto(ms[k]) || {};
      const r = extras(m, ['entradas', 'contas', 'excluidos', 'notas', 'parcial'], {});
      r.entradas = lista(m.entradas, LIMITES.entradas, 'entradas').map(function (e) {
        e = objeto(e); if (!e) return null;
        const x = extras(e, ['id', 'modeloId', 'nome', 'valor', 'formula', 'recebido', 'recebidoEm'], { id: id(e.id, 'entrada'), nome: str(e.nome, 120), valor: num(e.valor) });
        if (e.modeloId) x.modeloId = ref(e.modeloId);
        if (e.formula) x.formula = str(e.formula, 200);
        if (e.recebido) { x.recebido = true; x.recebidoEm = data(e.recebidoEm); }
        return x;
      }).filter(Boolean);
      r.contas = lista(m.contas, LIMITES.contas, 'contas').map(function (c) {
        c = objeto(c); if (!c) return null;
        const tipo = ['conta', 'cartao', 'fin'].indexOf(c.tipo) >= 0 ? c.tipo : 'conta';
        const x = extras(c, ['id', 'tipo', 'refId', 'modeloId', 'parcN', 'nome', 'valor', 'ajuste', 'venc', 'pago', 'pagoEm', 'pagoBanco', 'notas'], {});
        x.id = id(c.id, 'conta'); x.tipo = tipo; x.nome = str(c.nome, 120); x.valor = num(c.valor); x.venc = data(c.venc); x.pago = !!c.pago; x.pagoEm = c.pago ? data(c.pagoEm) : null;
        if (c.refId) x.refId = ref(c.refId);
        if (c.modeloId) x.modeloId = ref(c.modeloId);
        if (c.parcN != null) x.parcN = int(c.parcN, 1, 999);
        if (tipo === 'cartao') x.ajuste = num(c.ajuste);
        if (c.pagoBanco) x.pagoBanco = str(c.pagoBanco, 40);
        if (c.notas) x.notas = anexos(c.notas, 'conta');
        return x;
      }).filter(Boolean);
      r.excluidos = mapaBool(m.excluidos, function (key) { const p = String(key).match(/^([cmef]):(.+)$/); return p ? p[1] + ':' + ref(p[2]) : null; });
      if (Array.isArray(m.notas)) r.notas = lista(m.notas, 50, 'lembretes').map(function (n) { return str(n, 500); });
      if (m.parcial) r.parcial = true;
      S.meses[k] = r;
    });
    S.reembolsos = lista(obj.reembolsos, LIMITES.reembolsos, 'reembolsos').map(function (x) {
      x = objeto(x); if (!x) return null;
      const r = extras(x, ['id', 'k', 'nome', 'valor', 'pagoEm', 'notas', 'solicitadoEm', 'comprov', 'recebidoEm', 'valorRecebido'], {});
      r.id = id(x.id, 'reembolso'); r.k = mes(x.k) || (data(x.pagoEm) || '').slice(0, 7) || null; r.nome = str(x.nome, 120); r.valor = num(x.valor, 0);
      if (!r.k) { avisos.push('reembolso sem mês'); return null; }
      r.pagoEm = data(x.pagoEm); r.notas = anexos(x.notas, 'reembolso'); r.comprov = anexos(x.comprov, 'reembolso');
      if (data(x.solicitadoEm)) r.solicitadoEm = data(x.solicitadoEm);
      if (data(x.recebidoEm)) { r.recebidoEm = data(x.recebidoEm); r.valorRecebido = num(x.valorRecebido, 0); }
      return r;
    }).filter(Boolean);
    const rc = objeto(obj.reembolsosCifrado);
    if (rc && rc.v === 1 && typeof rc.iv === 'string' && RE_B64.test(rc.iv) && typeof rc.ct === 'string' && RE_B64.test(rc.ct) && rc.ct.length < 50e6)
      S.reembolsosCifrado = { v: 1, alg: 'AES-GCM', chave: typeof rc.chave === 'string' && RE_B64.test(rc.chave) ? rc.chave : null, iv: rc.iv, ct: rc.ct };
    S.log = lista(obj.log, LIMITES.log, 'histórico').map(function (e) {
      e = objeto(e); if (!e) return null;
      const r = { t: num(e.t, 0, 1e14), tipo: TIPOS_LOG.indexOf(e.tipo) >= 0 ? e.tipo : 'sistema', txt: str(e.txt, 500), k: mes(e.k) };
      if (e.r || /reembolso/i.test(r.txt)) r.r = 1; // registro de reembolso: só vai ao Gist dentro do bloco cifrado
      return r;
    }).filter(Boolean);
    const cfg = objeto(obj.config) || {};
    S.config = extras(cfg, ['wa'], {});
    const wa = objeto(cfg.wa);
    if (wa) {
      S.config.wa = { auto: wa.auto !== false, janela: int(wa.janela == null ? 3 : wa.janela, 0, 60) };
      if (wa.fone) S.config.wa.fone = String(wa.fone).replace(/\D/g, '').slice(0, 15);
      if (wa.apikey) S.config.wa.apikey = String(wa.apikey).replace(/[^A-Za-z0-9]/g, '').slice(0, 40);
    }
    const nc = objeto(obj.notasCfg);
    const emb = function (w) { w = objeto(w); return w && typeof w.iv === 'string' && RE_B64.test(w.iv) && typeof w.ct === 'string' && RE_B64.test(w.ct) && w.ct.length < 4096 ? { iv: w.iv, ct: w.ct } : null; };
    if (nc && typeof nc.salt === 'string' && RE_B64.test(nc.salt) && emb(nc.p)) {
      S.notasCfg = { v: 1, salt: nc.salt, p: emb(nc.p) };
      if (emb(nc.l)) S.notasCfg.l = emb(nc.l);
      if (nc.em) S.notasCfg.em = num(nc.em, 0, 1e14); // quando as senhas foram trocadas (a mais nova vence num conflito)
    }
    return { S: normalizarEstado(S), avisos: avisos };
  }
  // ---------- nota fiscal / recibo: valor total e data (texto do PDF ou da foto) ----------
  function lerNotaFiscal(texto, hojeISO) {
    const linhas = String(texto || '').replace(/\r/g, '').split('\n').map(function (s) { return s.replace(/\s+/g, ' ').trim(); }).filter(Boolean);
    const reNum = /(?:R\$\s*)?(\d{1,3}(?:\.\d{3})+,\d{2}|\d+,\d{2})(?!\d)/g;
    // linhas de impostos, deduções e descontos não são o valor da nota
    const FORA = /dedu|desconto|tribut|imposto|reten|\bpis\b|cofins|inss|irrf|csll|al[ií]quota|base de c[aá]lculo|cr[eé]dito|aproximad|troco/i;
    const nums = function (s) { const o = []; let m; reNum.lastIndex = 0; while ((m = reNum.exec(s))) { const v = parseValor(m[1]); if (v != null && v > 0) o.push(v); } return o; };
    // rótulos do valor, do mais confiável para o menos
    const ROT = [/valor\s+total\s+d[aoe]s?\s*(nota|servi[cç]os?|nfs|nf\b)/i, /valor\s+l[ií]quido/i, /(total|valor)\s+a\s+pagar/i, /(valor|total)\s+pago/i,
      /valor\s+total/i, /valor\s+d[oa]s?\s+servi[cç]os?/i, /\btotal\b/i, /\bvalor\b/i];
    let valor = null;
    for (const re of ROT) {
      for (let i = 0; i < linhas.length && valor == null; i++) {
        const l = linhas[i], m = l.match(re); if (!m) continue;
        if (FORA.test(l.slice(m.index, m.index + m[0].length + 22))) continue;
        let v = nums(l.slice(m.index + m[0].length))[0];
        for (let j = 1; v == null && j <= 2 && i + j < linhas.length; j++) { if (!FORA.test(linhas[i + j])) v = nums(linhas[i + j])[0]; }
        if (v != null) valor = v;
      }
      if (valor != null) break;
    }
    const todos = {};
    linhas.forEach(function (l) { if (!FORA.test(l)) nums(l).forEach(function (v) { todos[v] = 1; }); });
    let valores = Object.keys(todos).map(Number).sort(function (a, b) { return b - a; });
    if (valor == null && valores.length) valor = valores[0]; // recibo sem rótulo: o maior valor
    if (valor != null) valores = [valor].concat(valores.filter(function (v) { return v !== valor; }));
    // data: emissão > pagamento/atendimento > "data" > a primeira data completa
    const dataDe = function (s) {
      const m = s.match(/\b(\d{2})\/(\d{2})\/(\d{4}|\d{2})\b/); if (!m) return null;
      let aa = +m[3]; if (aa < 100) aa += 2000;
      const dd = +m[1], mm = +m[2]; if (dd < 1 || dd > 31 || mm < 1 || mm > 12) return null;
      const iso = aa + '-' + String(mm).padStart(2, '0') + '-' + String(dd).padStart(2, '0');
      return hojeISO && iso > hojeISO ? null : iso;
    };
    let data = null;
    for (const re of [/emiss[aã]o/i, /data\s+d[oa]\s+(pagamento|atendimento|consulta)|pago\s+em/i, /\bdata\b/i]) {
      for (let i = 0; i < linhas.length && !data; i++) {
        const m = linhas[i].match(re); if (!m) continue;
        data = dataDe(linhas[i].slice(m.index));
        for (let j = 1; !data && j <= 2 && i + j < linhas.length; j++) data = dataDe(linhas[i + j]);
      }
      if (data) break;
    }
    for (let i = 0; i < linhas.length && !data; i++) data = dataDe(linhas[i]);
    return { valor: valor, valores: valores.slice(0, 6), data: data };
  }
  // ---------- extrato do banco (PDF) ----------
  // linhas = [{ cels: [{ x, t }] }] na ordem da página. Devolve { itens, pagamentos, total, ref, cabecalho }.
  function lerExtrato(linhas, hojeISO) {
    const reVal = /^-?\s*(?:R\$\s*)?-?\s*\d{1,3}(?:\.\d{3})*,\d{2}$/;
    const val = function (t) { const s = String(t); const n = Number(s.replace(/[^\d,]/g, '').replace(',', '.')); return /-/.test(s) ? -n : n; };
    const semAc = function (s) { return String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim(); };
    const txt = function (l) { return l.cels.map(function (c) { return c.t; }).join(' '); };
    let hi = linhas.findIndex(function (l) { return l.cels.some(function (c) { return semAc(c.t) === 'historico'; }); });
    let colDesc = null, colFim = null;
    if (hi >= 0) {
      const h = linhas[hi].cels, ih = h.findIndex(function (c) { return semAc(c.t) === 'historico'; });
      colDesc = h[ih].x; colFim = h[ih + 1] ? h[ih + 1].x : null;
    }
    const cab = (hi >= 0 ? linhas.slice(0, hi) : linhas.slice(0, 6)).map(txt).join(' ');
    let ref = hojeISO || null;
    const mr = cab.match(/(\d{2})\/(\d{2})\/(\d{4})/); if (mr) ref = mr[3] + '-' + mr[2] + '-' + mr[1];
    const ehDesc = function (c) { return colDesc == null || (c.x >= colDesc - 8 && (colFim == null || c.x < colFim - 4)); };
    const itens = [], pagamentos = []; let total = null, cur = null;
    (hi >= 0 ? linhas.slice(hi + 1) : linhas).forEach(function (l) {
      if (!l.cels.length) return;
      const t = txt(l);
      if (/total da fatura/i.test(t)) { const u = l.cels[l.cels.length - 1].t; if (reVal.test(u.trim())) total = val(u); cur = null; return; }
      if (/\btotal\b/i.test(t) && !/^\d{2}\//.test(l.cels[0].t)) { cur = null; return; }
      const m = l.cels[0].t.match(/^(\d{2})\/(\d{2})(?:\/(\d{2,4}))?(?:\s+(.*))?$/);
      const ult = l.cels[l.cels.length - 1].t.trim();
      if (m && l.cels.length > 1 && reVal.test(ult)) {
        const dd = +m[1], mm = +m[2]; if (dd < 1 || dd > 31 || mm < 1 || mm > 12) return;
        let aa = m[3] ? +m[3] : (ref ? +ref.slice(0, 4) : new Date().getFullYear()); if (aa < 100) aa += 2000;
        let data = aa + '-' + String(mm).padStart(2, '0') + '-' + String(dd).padStart(2, '0');
        if (!m[3] && ref && data > ref) data = (aa - 1) + data.slice(4);
        let desc;
        if (colDesc != null) desc = (m[4] ? m[4] + ' ' : '') + l.cels.slice(1, -1).filter(ehDesc).map(function (c) { return c.t; }).join(' ');
        else { const tk = t.split(/\s+/).slice(1, -1); while (tk.length && /^(R\$|US\$|-?[\d.,]+)$/.test(tk[tk.length - 1])) tk.pop(); desc = tk.join(' '); }
        cur = { data: data, desc: desc, valor: val(ult) };
        itens.push(cur);
        return;
      }
      // continuação da descrição (linha de baixo sem data)
      if (cur && !m) { const ext = l.cels.filter(function (c) { return ehDesc(c) && !reVal.test(c.t.trim()); }).map(function (c) { return c.t; }).join(' '); if (ext && ext.length < 40) cur.desc += ' ' + ext; }
    });
    const compras = [];
    itens.forEach(function (it) {
      it.desc = String(it.desc || '').replace(/\s+/g, ' ').trim();
      const p = it.desc.match(/^(.*?)\s*(\d{1,2})\s*\/\s*(\d{1,2})$/);
      if (p && +p[2] >= 1 && +p[2] <= +p[3] && +p[3] > 1 && +p[3] <= 48) { it.desc = p[1].trim(); it.n = +p[2]; it.t = +p[3]; }
      if (it.valor < 0 && /pagamento|pgto/i.test(it.desc)) pagamentos.push(it); else compras.push(it);
    });
    return { itens: compras, pagamentos: pagamentos, total: total, ref: ref, cabecalho: cab };
  }
  // Compara o extrato com os lançamentos do cartão no mês: pareia por valor (e parcela, quando tem).
  function conferirExtrato(S, cartaoId, k, itens) {
    const cents = function (x) { return Math.round(x * 100); };
    const app = lancamentos(S, cartaoId, k).map(function (l) { return { id: l.c.id, desc: l.c.desc, v: l.v, n: l.c.fixo ? 0 : l.n, t: l.c.fixo ? 0 : (l.c.pTotal || 1), fixo: !!l.c.fixo, data: l.c.data, ok: false }; });
    const banco = (itens || []).map(function (b) { return Object.assign({}, b, { ok: false }); });
    const par = function (b, a) { a.ok = b.ok = true; b.app = a; };
    banco.forEach(function (b) { if (!b.t) return; const a = app.find(function (a) { return !a.ok && cents(a.v) === cents(b.valor) && a.n === b.n && a.t === b.t; }); if (a) par(b, a); });
    banco.forEach(function (b) { if (b.ok) return; const a = app.find(function (a) { return !a.ok && cents(a.v) === cents(b.valor); }); if (a) par(b, a); });
    const sobram = app.filter(function (a) { return !a.ok; });
    sobram.forEach(function (a) { a.dup = app.some(function (o) { return o !== a && cents(o.v) === cents(a.v); }); });
    return { batem: banco.filter(function (b) { return b.ok; }), faltam: banco.filter(function (b) { return !b.ok; }), sobram: sobram,
      totalBanco: r2(banco.reduce(function (s, b) { return s + b.valor; }, 0)), totalApp: totalLancamentos(S, cartaoId, k), nApp: app.length };
  }

  // ---------- valor e rótulo de uma conta no mês ----------
  function valorConta(S, k, ct) {
    if (ct.tipo === 'cartao') return r2(totalLancamentos(S, ct.refId, k) + (Number(ct.ajuste) || 0));
    return r2(ct.valor);
  }
  function rotuloConta(S, k, ct) {
    if (ct.tipo === 'cartao') { const c = acharCartao(S, ct.refId); return c ? c.nome : ct.nome; }
    if (ct.tipo === 'fin') {
      const f = acharFin(S, ct.refId);
      if (!f) return ct.nome;
      if (f.parcelas && ct.parcN) return f.nome + ' ' + ct.parcN + '/' + f.parcelas.length;
      return f.nome + ' ' + finNumero(S, f, k) + '/' + (f.totalParcelas || '?');
    }
    if (ct.modeloId) {
      const mod = acharModeloConta(S, ct.modeloId);
      if (mod) return mod.pTotal ? mod.nome + ' ' + parcelaModelo(mod, k) + '/' + mod.pTotal : mod.nome;
    }
    return ct.nome;
  }
  // Nome para agrupar no dash (sem o nº da parcela)
  function grupoConta(S, ct) {
    if (ct.tipo === 'cartao') { const c = acharCartao(S, ct.refId); return c ? c.nome : ct.nome; }
    if (ct.tipo === 'fin') { const f = acharFin(S, ct.refId); return f ? f.nome : ct.nome; }
    if (ct.modeloId) { const mod = acharModeloConta(S, ct.modeloId); if (mod) return mod.nome; }
    const p = extrairParcelaNome(ct.nome);
    return p ? p.base : ct.nome;
  }
  function nomeEntrada(S, e) {
    if (e.modeloId) { const mod = acharModeloEntrada(S, e.modeloId); if (mod) return mod.nome; }
    return e.nome;
  }

  // ---------- geração / reconciliação dos meses ----------
  // Garante no mês k as instâncias de tudo que é fixo/parcelado e remove (se não pago) o que deixou de valer.
  function preencherMes(S, k) {
    const m = S.meses[k];
    if (!m) return;
    m.excluidos = m.excluidos || {};
    const exc = m.excluidos;

    for (const mod of S.modelos.entradas) {
      const tem = m.entradas.some(function (e) { return e.modeloId === mod.id; });
      if (modeloValido(mod, k)) {
        if (!tem && !exc['e:' + mod.id]) m.entradas.push(Object.assign({ id: uid(), modeloId: mod.id, nome: mod.nome, valor: r2(mod.valor) }, mod.formula ? { formula: mod.formula } : {}));
      } else if (tem) {
        m.entradas = m.entradas.filter(function (e) { return e.modeloId !== mod.id; });
      }
    }
    for (const mod of S.modelos.contas) {
      const tem = m.contas.some(function (c) { return c.modeloId === mod.id; });
      if (modeloValido(mod, k)) {
        if (!tem && !exc['m:' + mod.id]) m.contas.push({ id: uid(), tipo: 'conta', modeloId: mod.id, nome: mod.nome, valor: r2(mod.valor), venc: vencDe(S, k, mod.dia), pago: false, pagoEm: null });
      } else if (tem) {
        m.contas = m.contas.filter(function (c) { return c.modeloId !== mod.id || c.pago; });
      }
    }
    for (const cart of S.cartoes) {
      const tem = m.contas.some(function (c) { return c.tipo === 'cartao' && c.refId === cart.id; });
      if (noIntervalo(k, cart.inicio, cart.fim)) {
        if (!tem && !exc['c:' + cart.id]) m.contas.push({ id: uid(), tipo: 'cartao', refId: cart.id, nome: cart.nome, ajuste: 0, venc: vencDe(S, k, cart.dia), pago: false, pagoEm: null });
      } else if (tem) {
        m.contas = m.contas.filter(function (c) {
          return !(c.tipo === 'cartao' && c.refId === cart.id && !c.pago && !c.ajuste && !lancamentos(S, cart.id, k).length);
        });
      }
    }
    for (const fin of S.financiamentos) {
      const tem = m.contas.some(function (c) { return c.tipo === 'fin' && c.refId === fin.id; });
      if (fin.parcelas) {
        const p = noIntervalo(k, fin.inicio, fin.fim) ? finParcelaDoMes(S, fin, k) : null;
        if (p && !tem && !exc['f:' + fin.id]) m.contas.push({ id: uid(), tipo: 'fin', refId: fin.id, parcN: p.n, nome: fin.nome, valor: r2(p.valor), venc: p.venc, pago: !!p.pago, pagoEm: p.pagoEm || null });
        else if (!p && tem) m.contas = m.contas.filter(function (c) { return !(c.tipo === 'fin' && c.refId === fin.id && !c.pago); });
        continue;
      }
      if (tem) {
        if (!noIntervalo(k, fin.inicio, fin.fim) || (fin.totalParcelas && finNumero(S, fin, k) > fin.totalParcelas))
          m.contas = m.contas.filter(function (c) { return !(c.tipo === 'fin' && c.refId === fin.id && !c.pago); });
      } else if (finValido(S, fin, k) && !exc['f:' + fin.id]) {
        m.contas.push({ id: uid(), tipo: 'fin', refId: fin.id, nome: fin.nome, valor: r2(fin.parcela), venc: vencDe(S, k, fin.dia), pago: false, pagoEm: null });
      }
    }
  }
  // Cria o mês k e todos os meses que faltam entre ele e os já existentes (mantém a sequência das parcelas).
  function garantirMes(S, k) {
    if (S.meses[k]) return S.meses[k];
    const ks = chavesMeses(S);
    let de = k, ate = k;
    if (ks.length) {
      if (k > ks[ks.length - 1]) de = addMes(ks[ks.length - 1], 1);
      else if (k < ks[0]) ate = addMes(ks[0], -1);
    }
    for (let x = de; x <= ate; x = addMes(x, 1)) {
      if (!S.meses[x]) { S.meses[x] = { entradas: [], contas: [], excluidos: {} }; preencherMes(S, x); }
    }
    if (ks.length && k < ks[0]) reconciliar(S, ks[0]);
    return S.meses[k];
  }
  function reconciliar(S, desde) {
    for (const k of chavesMeses(S)) if (!desde || k >= desde) preencherMes(S, k);
  }
  // Atualiza o valor das instâncias não pagas de um modelo a partir do mês k
  function propagarValorModelo(S, tipo, modeloId, valor, desde, formula) {
    for (const k of chavesMeses(S)) {
      if (k < desde) continue;
      const lista = tipo === 'entrada' ? S.meses[k].entradas : S.meses[k].contas;
      for (const it of lista) if (it.modeloId === modeloId && !it.pago) {
        it.valor = r2(valor);
        if (formula) it.formula = formula; else delete it.formula;
      }
    }
  }

  // ---------- totais ----------
  function totaisMes(S, k) {
    const m = S.meses[k];
    const t = { entradas: 0, saidas: 0, pago: 0, aPagar: 0, sobra: 0, cartoes: 0, qtd: 0, qtdPagas: 0, existe: !!m };
    if (!m) return t;
    for (const e of m.entradas) t.entradas += Number(e.valor) || 0;
    for (const ct of m.contas) {
      const v = valorConta(S, k, ct);
      t.saidas += v; t.qtd++;
      if (ct.tipo === 'cartao') t.cartoes += v;
      if (ct.pago) { t.pago += v; t.qtdPagas++; }
    }
    t.entradas = r2(t.entradas); t.saidas = r2(t.saidas); t.pago = r2(t.pago); t.cartoes = r2(t.cartoes);
    t.aPagar = r2(t.saidas - t.pago); t.sobra = r2(t.entradas - t.saidas);
    return t;
  }

  // ---------- vencimentos / avisos ----------
  function diasEntre(deISO, ateISO) { return Math.round((Date.parse(ateISO + 'T12:00:00Z') - Date.parse(deISO + 'T12:00:00Z')) / 864e5); }
  // Nível de urgência de uma conta em aberto: quanto mais perto do vencimento, mais vermelho.
  function urgencia(dias) {
    if (dias == null) return '';
    if (dias < 0) return 'atraso';
    if (dias === 0) return 'u5';
    if (dias === 1) return 'u4';
    if (dias <= 3) return 'u3';
    if (dias <= 5) return 'u2';
    if (dias <= 7) return 'u1';
    return '';
  }
  // Contas não pagas (de qualquer mês) vencidas ou que vencem em até 'janela' dias.
  function pendencias(S, hojeISO, janela) {
    const out = [];
    for (const k of chavesMeses(S)) {
      for (const ct of S.meses[k].contas) {
        if (ct.pago || !ct.venc) continue;
        const v = valorConta(S, k, ct);
        if (!v) continue;
        const d = diasEntre(hojeISO, ct.venc);
        if (d <= janela) out.push({ k: k, ct: ct, dias: d, valor: v, nome: rotuloConta(S, k, ct), nivel: urgencia(d) });
      }
    }
    return out.sort(function (a, b) { return a.dias - b.dias; });
  }
  function textoLembrete(S, hojeISO, janela) {
    const lst = pendencias(S, hojeISO, janela);
    if (!lst.length) return '';
    const BR = function (v) { return 'R$ ' + Number(v).toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+(?!\d))/g, '.'); };
    const dt = function (iso) { return iso.slice(8, 10) + '/' + iso.slice(5, 7); };
    const venc = lst.filter(function (x) { return x.dias < 0; }), prox = lst.filter(function (x) { return x.dias >= 0; });
    let t = '*Finanças Casa* 🔔\n';
    if (venc.length) t += '\n🔴 *Vencidas*\n' + venc.map(function (x) { return '• ' + x.nome + ' ' + BR(x.valor) + ' (venceu ' + dt(x.ct.venc) + ')'; }).join('\n') + '\n';
    if (prox.length) t += '\n🟠 *Vencendo*\n' + prox.map(function (x) { return '• ' + x.nome + ' ' + BR(x.valor) + ' (' + (x.dias === 0 ? 'HOJE' : x.dias === 1 ? 'amanhã' : 'em ' + x.dias + ' dias') + ', ' + dt(x.ct.venc) + ')'; }).join('\n') + '\n';
    const tot = lst.reduce(function (s, x) { return s + x.valor; }, 0);
    return t + '\nTotal: *' + BR(tot) + '*';
  }

  // ---------- histórico de alterações (compara antes × depois de cada ação) ----------
  function brl(v) { return 'R$ ' + (Number(v) || 0).toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+(?!\d))/g, '.'); }
  function porId(arr) { const o = {}; (arr || []).forEach(function (x) { o[x.id] = x; }); return o; }
  function diffEstado(A, B) {
    const out = [];
    let marcaR = false; // ligado na parte dos reembolsos: o registro leva r:1 (dado de saúde, cifrado no Gist)
    const add = function (tipo, txt, k) { const e = { tipo: tipo, txt: txt, k: k || null }; if (marcaR) e.r = 1; out.push(e); };
    const nomeCartao = function (S, id) { const c = (S.cartoes || []).find(function (x) { return x.id === id; }); return c ? c.nome : 'cartão'; };
    const parc = function (c) { return c.fixo ? ' (fixa)' : (c.pTotal > 1 ? ' (' + (c.pIni || 1) + '/' + c.pTotal + ')' : ''); };
    const modNovo = {}, modValorMudou = {};

    // modelos (contas e entradas que repetem)
    [['contas', 'Conta'], ['entradas', 'Entrada']].forEach(function (par) {
      const a = porId(A.modelos[par[0]]), b = porId(B.modelos[par[0]]);
      Object.keys(b).forEach(function (id) {
        const x = b[id], y = a[id];
        if (!y) { modNovo[id] = 1; add('novo', par[1] + (x.pTotal ? ' parcelada ' : ' fixa ') + 'criada: ' + x.nome + ' ' + brl(x.valor) + (x.pTotal ? ' (' + x.pIni + '/' + x.pTotal + ')' : '') + ' a partir de ' + nomeMesCurto(x.inicio), x.inicio); return; }
        if (y.nome !== x.nome) add('alterado', par[1] + ' renomeada: ' + y.nome + ' → ' + x.nome);
        if (r2(y.valor) !== r2(x.valor)) { modValorMudou[id] = 1; add('alterado', 'Valor padrão de ' + x.nome + ': ' + brl(y.valor) + ' → ' + brl(x.valor)); }
        if ((y.fim || null) !== (x.fim || null)) add(x.fim ? 'removido' : 'alterado', x.fim ? x.nome + ' parou de repetir a partir de ' + nomeMesCurto(addMes(x.fim, 1)) : x.nome + ' voltou a repetir');
        if (y.dia !== x.dia && x.dia) add('alterado', 'Vencimento de ' + x.nome + ': dia ' + y.dia + ' → dia ' + x.dia);
      });
      Object.keys(a).forEach(function (id) { if (!b[id]) add('removido', par[1] + ' que repetia removida: ' + a[id].nome); });
    });
    // cartões e financiamentos
    const ca = porId(A.cartoes), cb = porId(B.cartoes);
    Object.keys(cb).forEach(function (id) {
      const x = cb[id], y = ca[id];
      if (!y) { modNovo[id] = 1; add('novo', 'Cartão criado: ' + x.nome + ' (vence dia ' + x.dia + ')', x.inicio); return; }
      if (y.nome !== x.nome) add('alterado', 'Cartão renomeado: ' + y.nome + ' → ' + x.nome);
      if (y.dia !== x.dia) add('alterado', 'Vencimento do cartão ' + x.nome + ': dia ' + y.dia + ' → dia ' + x.dia);
      if ((y.fim || null) !== (x.fim || null)) add('removido', 'Cartão ' + x.nome + (x.fim ? ' encerrado a partir de ' + nomeMesCurto(addMes(x.fim, 1)) : ' reativado'));
    });
    const fa = porId(A.financiamentos), fb = porId(B.financiamentos);
    Object.keys(fb).forEach(function (id) {
      const x = fb[id], y = fa[id];
      if (!y) { modNovo[id] = 1; add('novo', 'Financiamento criado: ' + x.nome + ' ' + brl(x.parcela) + (x.totalParcelas ? ' × ' + x.totalParcelas : ''), x.inicio); return; }
      if (r2(y.parcela) !== r2(x.parcela)) { modValorMudou[id] = 1; add('alterado', 'Parcela de ' + x.nome + ': ' + brl(y.parcela) + ' → ' + brl(x.parcela)); }
      if ((y.totalParcelas || 0) !== (x.totalParcelas || 0)) add('alterado', 'Total de parcelas de ' + x.nome + ': ' + (y.totalParcelas || '?') + ' → ' + (x.totalParcelas || '?'));
      if ((y.pagasAntes || 0) !== (x.pagasAntes || 0)) add('alterado', 'Parcelas pagas antes do app (' + x.nome + '): ' + (y.pagasAntes || 0) + ' → ' + (x.pagasAntes || 0));
      if (y.nome !== x.nome) add('alterado', 'Financiamento renomeado: ' + y.nome + ' → ' + x.nome);
      if ((y.fim || null) !== (x.fim || null)) add('removido', x.nome + (x.fim ? ' encerrado' : ' reativado'));
    });
    // lançamentos de cartão
    const pa = porId(A.compras), pb = porId(B.compras);
    Object.keys(pb).forEach(function (id) {
      const x = pb[id], y = pa[id], cn = nomeCartao(B, x.cartaoId);
      if (!y) { add('cartao', 'Lançamento em ' + cn + ': ' + x.desc + ' ' + brl(x.valor) + parc(x) + ' · ' + (x.cat || 'OUTROS'), x.inicio); return; }
      const m = [];
      if (y.desc !== x.desc) m.push('descrição ' + y.desc + ' → ' + x.desc);
      if (r2(y.valor) !== r2(x.valor)) m.push(brl(y.valor) + ' → ' + brl(x.valor));
      if (y.cat !== x.cat) m.push('categoria ' + y.cat + ' → ' + x.cat);
      if ((y.cor || '') !== (x.cor || '')) m.push('cor ' + (x.cor || 'sem cor'));
      if (y.cartaoId !== x.cartaoId) m.push('cartão ' + nomeCartao(A, y.cartaoId) + ' → ' + cn);
      if (y.pTotal !== x.pTotal || y.pIni !== x.pIni || y.inicio !== x.inicio) m.push('parcelas ' + parc(y).trim() + ' → ' + parc(x).trim());
      if (m.length) add('cartao', 'Lançamento alterado (' + x.desc + '): ' + m.join(', '));
      notasDiff(y.notas, x.notas, x.desc, x.inicio);
      if ((y.fim || null) !== (x.fim || null) && x.fim) add('removido', 'Fixa no cartão removida: ' + x.desc + ' a partir de ' + nomeMesCurto(addMes(x.fim, 1)));
      const py = Object.keys(y.pular || {}), px = Object.keys(x.pular || {});
      px.filter(function (k) { return py.indexOf(k) < 0; }).forEach(function (k) { add('removido', x.desc + ' tirada só de ' + nomeMesCurto(k), k); });
    });
    Object.keys(pa).forEach(function (id) { if (!pb[id]) add('removido', 'Lançamento excluído de ' + nomeCartao(A, pa[id].cartaoId) + ': ' + pa[id].desc + ' ' + brl(pa[id].valor) + parc(pa[id]), pa[id].inicio); });
    function notasDiff(na, nb, quem, k) {
      const ia = {}; (na || []).forEach(function (n) { ia[n.id] = n; });
      const ib = {}; (nb || []).forEach(function (n) { ib[n.id] = n; });
      Object.keys(ib).forEach(function (id) { if (!ia[id]) add('novo', 'Nota anexada em ' + quem + ': ' + ib[id].nome, k); });
      Object.keys(ia).forEach(function (id) { if (!ib[id]) add('removido', 'Nota removida de ' + quem + ': ' + ia[id].nome, k); });
    }
    // reembolsos médicos
    marcaR = true;
    const ra = porId(A.reembolsos || []), rb = porId(B.reembolsos || []);
    Object.keys(rb).forEach(function (id) {
      const x = rb[id], y = ra[id];
      if (!y) { add('novo', 'Reembolso lançado: ' + x.nome + ' ' + brl(x.valor), x.k); return; }
      const m = [];
      if (y.nome !== x.nome) m.push('nome ' + y.nome + ' → ' + x.nome);
      if (r2(y.valor) !== r2(x.valor)) m.push(brl(y.valor) + ' → ' + brl(x.valor));
      if ((y.pagoEm || '') !== (x.pagoEm || '')) m.push('pago em ' + (x.pagoEm || '—'));
      if (m.length) add('alterado', 'Reembolso alterado (' + x.nome + '): ' + m.join(', '), x.k);
      if (!y.solicitadoEm && x.solicitadoEm) add('novo', 'Reembolso solicitado: ' + x.nome + ' ' + brl(x.valor), x.k);
      if (y.solicitadoEm && !x.solicitadoEm) add('alterado', 'Solicitação de reembolso desfeita: ' + x.nome, x.k);
      if (!y.recebidoEm && x.recebidoEm && !(Number(x.valorRecebido) > 0)) add('alterado', 'Reembolso não aprovado: ' + x.nome + ' ' + brl(x.valor), x.k);
      else if (!y.recebidoEm && x.recebidoEm) add('pago', 'Reembolso recebido: ' + x.nome + ' ' + brl(x.valorRecebido) + (r2(x.valorRecebido) < r2(x.valor) ? ' de ' + brl(x.valor) : ' (total)'), x.k);
      if (y.recebidoEm && !x.recebidoEm) add('alterado', 'Recebimento de reembolso desfeito: ' + x.nome, x.k);
      notasDiff(y.notas, x.notas, 'reembolso ' + x.nome, x.k);
      notasDiff(y.comprov, x.comprov, 'reembolso ' + x.nome + ' (print)', x.k);
    });
    Object.keys(ra).forEach(function (id) { if (!rb[id]) add('removido', 'Reembolso excluído: ' + ra[id].nome + ' ' + brl(ra[id].valor), ra[id].k); });
    marcaR = false;
    // meses: contas e entradas de cada mês
    const jaValor = {};
    chavesMeses(B).forEach(function (k) {
      const ma = A.meses[k], mb = B.meses[k];
      if (!ma) return; // mês gerado agora (automático)
      const rot = function (S, ct) { return rotuloConta(S, k, ct); };
      const a = porId(ma.contas), b = porId(mb.contas);
      Object.keys(b).forEach(function (id) {
        const x = b[id], y = a[id];
        const dono = x.modeloId || x.refId;
        if (!y) { if (!dono || !modNovo[dono]) add('novo', 'Conta no mês: ' + rot(B, x) + ' ' + brl(valorConta(B, k, x)), k); return; }
        notasDiff(y.notas, x.notas, rot(B, x) + ' ' + nomeMesCurto(k), k);
        if (!!y.pago !== !!x.pago) add(x.pago ? 'pago' : 'alterado', (x.pago ? 'Pagou ' : 'Desmarcou pagamento: ') + rot(B, x) + ' ' + brl(valorConta(B, k, x)) + (x.pago && x.pagoBanco ? ' · ' + x.pagoBanco : ''), k);
        if (x.tipo !== 'cartao' && r2(y.valor) !== r2(x.valor)) {
          if (!(dono && modValorMudou[dono] && jaValor[dono])) add('alterado', 'Valor de ' + rot(B, x) + ': ' + brl(y.valor) + ' → ' + brl(x.valor) + (dono && modValorMudou[dono] ? ' (e meses seguintes)' : ''), k);
          if (dono) jaValor[dono] = 1;
        }
        if (x.tipo === 'cartao' && r2(y.ajuste) !== r2(x.ajuste)) add('cartao', 'Valor sem detalhar de ' + rot(B, x) + ': ' + brl(y.ajuste) + ' → ' + brl(x.ajuste), k);
        if (y.venc !== x.venc && !(dono && modValorMudou[dono])) add('alterado', 'Vencimento de ' + rot(B, x) + ': ' + (y.venc || '-') + ' → ' + (x.venc || '-'), k);
      });
      Object.keys(a).forEach(function (id) {
        if (b[id]) return;
        const y = a[id], dono = y.modeloId || y.refId;
        const modFim = dono && ((B.modelos.contas.find(function (m) { return m.id === dono; }) || {}).fim !== ((A.modelos.contas.find(function (m) { return m.id === dono; }) || {}).fim));
        if (!modFim) add('removido', 'Conta tirada do mês: ' + rot(A, y), k);
      });
      const ea = porId(ma.entradas), eb = porId(mb.entradas);
      Object.keys(eb).forEach(function (id) {
        const x = eb[id], y = ea[id];
        if (!y) { if (!x.modeloId || !modNovo[x.modeloId]) add('novo', 'Entrada no mês: ' + nomeEntrada(B, x) + ' ' + brl(x.valor), k); return; }
        if (!!y.recebido !== !!x.recebido) add(x.recebido ? 'pago' : 'alterado', (x.recebido ? 'Recebeu ' : 'Desmarcou recebimento: ') + nomeEntrada(B, x) + ' ' + brl(x.valor), k);
        if (r2(y.valor) !== r2(x.valor) && !(x.modeloId && modValorMudou[x.modeloId] && jaValor[x.modeloId])) {
          add('alterado', 'Entrada ' + nomeEntrada(B, x) + ': ' + brl(y.valor) + ' → ' + brl(x.valor), k);
          if (x.modeloId) jaValor[x.modeloId] = 1;
        }
      });
      Object.keys(ea).forEach(function (id) { if (!eb[id]) add('removido', 'Entrada tirada do mês: ' + nomeEntrada(A, ea[id]), k); });
    });
    // aluguel e categorias
    if (r2(A.aluguel.valorFixo) !== r2(B.aluguel.valorFixo)) add('alterado', 'Aluguel fixo: ' + brl(A.aluguel.valorFixo) + ' → ' + brl(B.aluguel.valorFixo));
    const ta = JSON.stringify(A.aluguel.taxas), tb = JSON.stringify(B.aluguel.taxas);
    if (ta !== tb) add('alterado', 'Taxas do aluguel atualizadas: ' + B.aluguel.taxas.map(function (t) { return t.nome + ' ' + brl(t.valor); }).join(', '));
    B.categorias.filter(function (c) { return A.categorias.indexOf(c) < 0; }).forEach(function (c) { add('novo', 'Categoria criada: ' + c); });
    A.categorias.filter(function (c) { return B.categorias.indexOf(c) < 0; }).forEach(function (c) { add('removido', 'Categoria removida: ' + c); });
    return out;
  }

  // ---------- aluguel ----------
  function aluguelLiquido(a) {
    let t = Number(a.valorFixo) || 0;
    for (const x of a.taxas || []) t -= Number(x.valor) || 0;
    return r2(t);
  }

  // ---------- importação da planilha (CSV exportado do Excel/Google) ----------
  function parseCSV(text) {
    text = String(text || '').replace(/^\uFEFF/, '');
    const firstLine = text.split(/\r?\n/, 1)[0];
    let sep = ',';
    if (/^sep=(.)/i.test(firstLine)) { sep = firstLine.charAt(4); text = text.slice(firstLine.length).replace(/^\r?\n/, ''); }
    else if ((firstLine.match(/;/g) || []).length > (firstLine.match(/,/g) || []).length) sep = ';';
    const rows = []; let row = [], cell = '', q = false;
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (q) {
        if (ch === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; }
        else cell += ch;
      } else if (ch === '"') q = true;
      else if (ch === sep) { row.push(cell); cell = ''; }
      else if (ch === '\n' || ch === '\r') {
        if (ch === '\r' && text[i + 1] === '\n') i++;
        row.push(cell); rows.push(row); row = []; cell = '';
      } else cell += ch;
    }
    if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
    return rows;
  }
  const MES_IDX = { janeiro: 1, fevereiro: 2, 'março': 3, marco: 3, abril: 4, maio: 5, junho: 6, julho: 7, agosto: 8, setembro: 9, outubro: 10, novembro: 11, dezembro: 12 };
  function parseDia(s) { const m = String(s || '').match(/^\s*(\d{1,2})\s*\//); return m ? +m[1] : null; }
  function ehCartao(nome) { return /cart[aã]o|nubank|mercado\s*livre|amazon|bradesco|ita[uú]|santander|c6|inter\b|picpay|neon|ourocard|credicard|porto/i.test(nome); }
  function ehFin(nome) { return /^(carro|moto|empr[eé]stimo|financiamento)\b/i.test(normNome(nome)); }

  // nomes escritos de jeitos diferentes na planilha
  function canonNome(n) {
    const t = normNome(n);
    if (/^b[r]?adesco/i.test(t)) return 'Bradesco';
    if (/^dizimo/i.test(t)) return t;
    return t;
  }
  function importarPlanilhaCSV(text, anterior) { return importarPlanilhaRows(parseCSV(text), anterior); }
  function importarPlanilhaRows(rows, anterior) {
    const blocos = [];
    let b = null;
    for (let i = 0; i < rows.length; i++) {
      const c0 = normNome(rows[i][0]).toLowerCase();
      const mm = c0.match(/^([a-zç]+)\s+(\d{4})$/);
      if (mm && MES_IDX[mm[1]]) { b = { k: mesKey(+mm[2], MES_IDX[mm[1]]) }; blocos.push(b); continue; }
      if (!b) continue;
      if (c0 === 'entrada' && i > 0) { b.entNomes = rows[i - 1]; b.entVals = rows[i]; }
      else if ((c0 === 'saida' || c0 === 'saída') && i > 0) {
        b.saiNomes = rows[i - 1]; b.saiVals = rows[i];
        for (let j = i + 1; j <= i + 3 && j < rows.length; j++) {
          if (rows[j].slice(1, 6).some(function (x) { return /^(true|false|verdadeiro|falso)$/i.test(String(x).trim()); })) { b.pagos = rows[j]; break; }
        }
      } else if (c0 === 'vencimento') b.venc = rows[i];
    }
    if (!blocos.length) throw new Error('Não encontrei meses na planilha (linhas como "janeiro 2026").');

    const S = estadoVazio();
    S.vencOffset = 1; // na planilha, as contas do mês M vencem no mês M+1 (ex.: janeiro → 03/02)
    if (anterior) { S.categorias = anterior.categorias || S.categorias; S.aluguel = anterior.aluguel || S.aluguel; }
    blocos.sort(function (a, b2) { return a.k < b2.k ? -1 : 1; });
    const ultimoK = blocos[blocos.length - 1].k;
    const cartoes = {}, fins = {}, modC = {}, modE = {};

    function limiteCols(nomes) {
      let lim = nomes.length;
      for (let c = 1; c < nomes.length; c++) if (/^total/i.test(normNome(nomes[c]))) { lim = c; break; }
      return lim;
    }
    function chaveDia(nome) { const p = extrairParcelaNome(nome); return (p ? p.base : normNome(nome)).toLowerCase().replace(/[^a-z0-9à-ú ]/gi, '').trim(); }
    // dia de vencimento mais comum de cada conta (para meses em que a planilha não trouxe a data)
    const contDias = {};
    for (const bl of blocos) {
      if (!bl.saiNomes || !bl.venc) continue;
      for (let c = 1; c < bl.saiNomes.length; c++) {
        const d = parseDia(bl.venc[c]); const n = chaveDia(bl.saiNomes[c]);
        if (!d || !n) continue;
        contDias[n] = contDias[n] || {}; contDias[n][d] = (contDias[n][d] || 0) + 1;
      }
    }
    function diaPadrao(nome) {
      const o = contDias[chaveDia(nome)]; if (!o) return null;
      return +Object.keys(o).sort(function (a, b2) { return o[b2] - o[a]; })[0];
    }
    for (const bl of blocos) {
      const mes = { entradas: [], contas: [], excluidos: {} };
      S.meses[bl.k] = mes;
      if (bl.entNomes) {
        const notas = [];
        for (let c = limiteCols(bl.entNomes) + 1; c < bl.entNomes.length; c++) { const t = normNome(bl.entNomes[c]); if (t) notas.push(t); }
        if (notas.length) mes.notas = notas;
      }
      if (bl.entNomes) {
        const lim = limiteCols(bl.entNomes);
        for (let c = 1; c < lim; c++) {
          const v = parseValor(bl.entVals[c]);
          if (v == null) continue;
          const nome = normNome(bl.entNomes[c]) || 'Outros';
          const key = nome.toLowerCase();
          let mod = modE[key];
          if (!mod) { mod = modE[key] = { id: uid(), nome: nome, valor: v, inicio: bl.k, fim: null, _ult: bl.k }; S.modelos.entradas.push(mod); }
          mod.valor = v; mod._ult = bl.k;
          mes.entradas.push({ id: uid(), modeloId: mod.id, nome: nome, valor: v });
        }
      }
      if (bl.saiNomes) {
        const lim = limiteCols(bl.saiNomes);
        for (let c = 1; c < lim; c++) {
          const nome = canonNome(bl.saiNomes[c]);
          const v = parseValor(bl.saiVals[c]);
          if (!nome || v == null) continue;
          const pago = bl.pagos ? /^(true|verdadeiro)$/i.test(String(bl.pagos[c]).trim()) : false;
          const dia = (bl.venc && parseDia(bl.venc[c])) || diaPadrao(nome) || null;
          const venc = vencDe(S, bl.k, dia || 10);
          const base = { id: uid(), venc: venc, pago: pago, pagoEm: pago ? venc : null };
          if (ehFin(nome)) {
            const key = nome.toLowerCase();
            let f = fins[key];
            if (!f) { f = fins[key] = { id: uid(), nome: nome, parcela: v, totalParcelas: 0, pagasAntes: 0, inicio: bl.k, fim: null, dia: dia || 10 }; S.financiamentos.push(f); }
            f.parcela = v; if (dia) f.dia = dia;
            mes.contas.push(Object.assign(base, { tipo: 'fin', refId: f.id, nome: nome, valor: v }));
          } else if (ehCartao(nome)) {
            const key = nome.toLowerCase();
            let ca = cartoes[key];
            if (!ca) { ca = cartoes[key] = { id: uid(), nome: nome, dia: dia || 10, inicio: bl.k, fim: null }; S.cartoes.push(ca); }
            if (dia) ca.dia = dia;
            mes.contas.push(Object.assign(base, { tipo: 'cartao', refId: ca.id, nome: nome, ajuste: v }));
          } else {
            const p = extrairParcelaNome(nome);
            const baseNome = p ? p.base : nome;
            const key = (p ? 'p:' : '') + baseNome.toLowerCase();
            let mod = modC[key];
            if (!mod) {
              mod = modC[key] = { id: uid(), nome: baseNome, valor: v, dia: dia || 10, inicio: p ? addMes(bl.k, -(p.ini - 1)) : bl.k, fim: null, _ult: bl.k };
              if (p) { mod.pIni = 1; mod.pTotal = p.total; }
              S.modelos.contas.push(mod);
            }
            mod.valor = v; mod._ult = bl.k; if (dia) mod.dia = dia;
            mes.contas.push(Object.assign(base, { tipo: 'conta', modeloId: mod.id, nome: nome, valor: v }));
          }
        }
      }
    }
    // O que parou de aparecer antes do último mês da planilha não continua nos meses seguintes
    const todos = S.modelos.entradas.concat(S.modelos.contas);
    for (const mod of todos) { if (mod._ult < ultimoK) mod.fim = mod._ult; delete mod._ult; }
    // Meses do mês atual em diante: marca como excluído o que o modelo traria mas a planilha não tem (respeita a planilha)
    for (const bl of blocos) {
      const mes = S.meses[bl.k];
      for (const mod of S.modelos.contas) if (modeloValido(mod, bl.k) && !mes.contas.some(function (c) { return c.modeloId === mod.id; })) mes.excluidos['m:' + mod.id] = true;
      for (const mod of S.modelos.entradas) if (modeloValido(mod, bl.k) && !mes.entradas.some(function (e) { return e.modeloId === mod.id; })) mes.excluidos['e:' + mod.id] = true;
      for (const ca of S.cartoes) if (noIntervalo(bl.k, ca.inicio, ca.fim) && !mes.contas.some(function (c) { return c.tipo === 'cartao' && c.refId === ca.id; })) mes.excluidos['c:' + ca.id] = true;
      for (const f of S.financiamentos) if (noIntervalo(bl.k, f.inicio, f.fim) && !mes.contas.some(function (c) { return c.tipo === 'fin' && c.refId === f.id; })) mes.excluidos['f:' + f.id] = true;
    }
    return { estado: S, meses: blocos.map(function (x) { return x.k; }) };
  }

  const API = {
    MESES: MESES, MESES_CURTO: MESES_CURTO, CATEGORIAS_PADRAO: CATEGORIAS_PADRAO,
    uid: uid, r2: r2, mesKey: mesKey, parseMes: parseMes, addMes: addMes, difMes: difMes, hojeKey: hojeKey,
    nomeMes: nomeMes, nomeMesCurto: nomeMesCurto, dataVenc: dataVenc, vencDe: vencDe, normNome: normNome, noIntervalo: noIntervalo,
    parseParcela: parseParcela, extrairParcelaNome: extrairParcelaNome, parseValor: parseValor, calcular: calcular, lerGasto: lerGasto, sugerirCategoria: sugerirCategoria,
    estadoVazio: estadoVazio, normalizarEstado: normalizarEstado, chavesMeses: chavesMeses,
    parcelaModelo: parcelaModelo, modeloValido: modeloValido,
    acharModeloConta: acharModeloConta, acharModeloEntrada: acharModeloEntrada, acharCartao: acharCartao, acharFin: acharFin,
    finValido: finValido, finNumero: finNumero, finResumo: finResumo, finParcelaDoMes: finParcelaDoMes, marcarParcela: marcarParcela,
    compraEm: compraEm, lancamentos: lancamentos, totalLancamentos: totalLancamentos,
    valorParcela: valorParcela, totalCompra: totalCompra, restoCompra: restoCompra, duplicadoDe: duplicadoDe, sanearEstado: sanearEstado, lerNotaFiscal: lerNotaFiscal, lerExtrato: lerExtrato, conferirExtrato: conferirExtrato,
    valorConta: valorConta, rotuloConta: rotuloConta, grupoConta: grupoConta, nomeEntrada: nomeEntrada,
    preencherMes: preencherMes, garantirMes: garantirMes, reconciliar: reconciliar, propagarValorModelo: propagarValorModelo,
    totaisMes: totaisMes, aluguelLiquido: aluguelLiquido,
    diasEntre: diasEntre, urgencia: urgencia, pendencias: pendencias, textoLembrete: textoLembrete, diffEstado: diffEstado, brl: brl,
    parseCSV: parseCSV, importarPlanilhaCSV: importarPlanilhaCSV, importarPlanilhaRows: importarPlanilhaRows
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  else root.FC = API;
})(typeof window !== 'undefined' ? window : this);
