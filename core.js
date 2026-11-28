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
      financiamentos: [],
      meses: {}
    };
  }
  function normalizarEstado(S) {
    const base = estadoVazio();
    S = S && typeof S === 'object' ? S : {};
    for (const k of Object.keys(base)) if (S[k] == null) S[k] = base[k];
    S.modelos.entradas = S.modelos.entradas || [];
    S.modelos.contas = S.modelos.contas || [];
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
  function finResumo(S, fin) {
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
      if (n !== null) out.push({ c: c, n: n });
    }
    return out;
  }
  function totalLancamentos(S, cartaoId, k) {
    let t = 0;
    for (const l of lancamentos(S, cartaoId, k)) t += Number(l.c.valor) || 0;
    return r2(t);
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
        if (!tem && !exc['e:' + mod.id]) m.entradas.push({ id: uid(), modeloId: mod.id, nome: mod.nome, valor: r2(mod.valor) });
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
  function propagarValorModelo(S, tipo, modeloId, valor, desde) {
    for (const k of chavesMeses(S)) {
      if (k < desde) continue;
      const lista = tipo === 'entrada' ? S.meses[k].entradas : S.meses[k].contas;
      for (const it of lista) if (it.modeloId === modeloId && !it.pago) it.valor = r2(valor);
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

  function importarPlanilhaCSV(text, anterior) {
    const rows = parseCSV(text);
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
          const nome = normNome(bl.saiNomes[c]);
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
    parseParcela: parseParcela, extrairParcelaNome: extrairParcelaNome, parseValor: parseValor,
    estadoVazio: estadoVazio, normalizarEstado: normalizarEstado, chavesMeses: chavesMeses,
    parcelaModelo: parcelaModelo, modeloValido: modeloValido,
    acharModeloConta: acharModeloConta, acharModeloEntrada: acharModeloEntrada, acharCartao: acharCartao, acharFin: acharFin,
    finValido: finValido, finNumero: finNumero, finResumo: finResumo,
    compraEm: compraEm, lancamentos: lancamentos, totalLancamentos: totalLancamentos,
    valorConta: valorConta, rotuloConta: rotuloConta, grupoConta: grupoConta, nomeEntrada: nomeEntrada,
    preencherMes: preencherMes, garantirMes: garantirMes, reconciliar: reconciliar, propagarValorModelo: propagarValorModelo,
    totaisMes: totaisMes, aluguelLiquido: aluguelLiquido,
    parseCSV: parseCSV, importarPlanilhaCSV: importarPlanilhaCSV
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  else root.FC = API;
})(typeof window !== 'undefined' ? window : this);
