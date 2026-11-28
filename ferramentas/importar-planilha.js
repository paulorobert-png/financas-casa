// Importa a planilha completa (abas exportadas em HTML pelo Google Sheets) para o formato do app.
// Uso: node ferramentas/importar-planilha.js "<pasta com os .html>" "<saida.json>"
// Lê: "Contas do mes AAAA", "Cartões <Mês> [AAAA]" (sem ano = 2024) e "Prestação carro Emprestimo".
// Não imprime valores nem nomes (só contagens), para poder rodar em qualquer lugar.
const fs = require('fs'), path = require('path');
const FC = require('../core.js');
const linhasHtml = require('./ler-html-sheets.js');

const DIR = process.argv[2], SAIDA = process.argv[3];
const ANO_SEM_ANO = 2024;
const MES = { janeiro: 1, fevereiro: 2, 'março': 3, marco: 3, 'maço': 3, abril: 4, maio: 5, junho: 6, julho: 7, agosto: 8, setembro: 9, outubro: 10, novembro: 11, dezembro: 12 };
const ler = f => linhasHtml(fs.readFileSync(path.join(DIR, f), 'utf8'));
const arqs = fs.readdirSync(DIR).filter(f => /\.html$/i.test(f));
const log = [];

// ---------- 1) contas do mês (entradas, saídas, pagos, vencimentos) ----------
// separa as linhas em blocos de mês ("janeiro 2026" ... até o próximo mês)
function blocosDeMes(rs) {
  const out = {}; let atual = null;
  rs.forEach(r => {
    const m = FC.normNome(r[0]).toLowerCase().match(/^([a-zç]+)\s+(\d{4})$/);
    if (m && MES[m[1]]) { atual = FC.mesKey(+m[2], MES[m[1]]); out[atual] = []; }
    if (atual) out[atual].push(r);
  });
  return out;
}
const blocos = {};
// CSV antigo (opcional): meses que a exportação em HTML não trouxe
const CSV = process.argv[4];
if (CSV && fs.existsSync(CSV)) Object.assign(blocos, blocosDeMes(FC.parseCSV(fs.readFileSync(CSV, 'utf8'))));
// abas HTML (mais novas) têm prioridade
arqs.filter(f => /contas do m[eê]s/i.test(f)).sort().forEach(f => Object.assign(blocos, blocosDeMes(ler(f))));
let rows = [];
Object.keys(blocos).sort().forEach(k => { rows = rows.concat(blocos[k]); });
const imp = FC.importarPlanilhaRows(rows);
const S = FC.normalizarEstado(imp.estado);
const mesesMensais = imp.meses.slice();
log.push('meses com contas do mês: ' + mesesMensais.length + ' (' + mesesMensais[0] + ' a ' + mesesMensais[mesesMensais.length - 1] + ')');

// ---------- 2) cartões: cada gasto anotado vira um lançamento do mês ----------
function canonCartao(t) {
  const s = t.toUpperCase();
  if (/PDA/.test(s)) return 'Cartão PDA';
  if (/NUBANK/.test(s)) return 'Nubank';
  if (/MERCADO\s*LIVRE|MELI/.test(s)) return 'Mercado Livre';
  if (/AMAZON/.test(s)) return 'Amazon';
  if (/BRADESCO/.test(s)) return 'Bradesco';
  if (/SANTANDER/.test(s)) return 'Santander';
  if (/DINHEIRO/.test(s)) return 'Dinheiro';
  return null;
}
const REGRAS = [
  ['SEGURO', /segur|lovi|loovi|porto/], ['MERCADO', /mercado(?!\s*(livre|car|pago))|atacad|assa[ií]|carrefour|hortifr|sacol[aã]o|feira|padaria|extra\b|dia\b/],
  ['FARMÁCIA', /farm[aá]c|drog|raia|pague menos/], ['COMBUSTÍVEL', /gasolin|posto|etanol|combust|shell|ipiranga/],
  ['COMIDA', /comida|ifood|lanche|pizza|burg|a[cç]a[ií]|restaur|almo[cç]|jantar|caf[eé]|sorvete|mc ?donald|bk\b|habib|coxinha|pastel|doce|bolo/],
  ['TRANSPORTE', /uber|\b99\b|\bvt\b|ped[aá]gio|estaciona|metr[oô]|[oô]nibus|bilhete|sem parar|tag/],
  ['ASSINATURAS', /vivo|netflix|spotify|stream|prime|\btim\b|claro|youtube|disney|hbo|max\b|apple|google|icloud|deezer|globo/],
  ['SAÚDE', /psic|pisic|exame|m[eé]dic|dentist|laser|aparelho|consulta|hospital|clinic|cl[ií]nic|vacina|terapia|massagem/],
  ['EDUCAÇÃO', /curso|ingl[eê]s|escola|livro|faculd|material/],
  ['CARRO', /auto ?el[eé]tric|mercado car|mec[aâ]nic|pneu|oficina|lava ?r[aá]pido|ipva|licenciamento|detran|\bcarro\b/],
  ['LAZER', /pousada|magic city|action park|cinema|viagem|ps5|gta|jogo|show|parque|hotel|passeio|futebol/],
  ['CASA', /ferro|panela|aquecedor|t[aá]?[uú]?bua|tauba|cama|ventilador|m[aá]quina|casa|m[oó]vel|colch|luz|[aá]gua|g[aá]s\b|limpeza|utens/],
  ['ROUPAS', /roupa|sapato|t[eê]nis|shein|renner|riachuelo|c&a|camis|cal[cç]a|vestido/],
  ['BELEZA', /cabelo|unha|sal[aã]o|barbe|manicure|maquiag|perfum|cosm[eé]t/],
  ['PRESENTES', /presente|anivers/], ['PETS', /pet|ra[cç][aã]o|veterin/], ['COMPRAS ONLINE', /shopee|amazon|mercado livre|aliexpress|magalu|shein/]
];
function categoria(desc) {
  const d = desc.toLowerCase();
  for (const [c, re] of REGRAS) if (re.test(d)) return c;
  return 'OUTROS';
}
const porNome = {}; S.cartoes.forEach(c => { porNome[c.nome] = c; });
function cartao(nome) {
  if (!porNome[nome]) { const c = { id: FC.uid(), nome: nome, dia: 10, inicio: null, fim: null }; S.cartoes.push(c); porNome[nome] = c; }
  return porNome[nome];
}
const itensPorCartaoMes = {}; // `${cartaoId}|${k}` -> [{desc, valor, base, n, total}]
const totalGasto = {};        // `${cartaoId}|${k}` -> "TOTAL GASTO" da aba do cartão
let nItens = 0;
arqs.filter(f => /^\s*cart/i.test(f)).forEach(f => {
  const m = f.trim().match(/^cart\S*\s+(\S+)\s*(\d{4})?\.html$/i);
  if (!m || !MES[m[1].toLowerCase()]) { log.push('aba ignorada: ' + f); return; }
  const k = FC.mesKey(m[2] ? +m[2] : ANO_SEM_ANO, MES[m[1].toLowerCase()]);
  const rs = ler(f);
  const hi = rs.findIndex(r => r.some(c => canonCartao(c) && /\/|DINHEIRO/i.test(c)));
  if (hi < 0) return;
  const fimItens = rs.findIndex((r, i) => i > hi && r.some(c => /^TOTAL GASTO/i.test(c)));
  rs[hi].forEach((tit, col) => {
    const nome = canonCartao(tit); if (!nome) return;
    const lista = [];
    for (let r = hi + 1; r < (fimItens < 0 ? rs.length : fimItens); r++) {
      let desc = FC.normNome(rs[r][col] || '');
      const v = FC.parseValor(rs[r][col + 1]);
      if (/^PRODUTO/i.test(desc) || v == null || (!desc && !v)) continue;
      if (!desc) desc = 'SEM DESCRIÇÃO';
      const p = FC.extrairParcelaNome(desc);
      lista.push({ desc: desc, valor: v, base: p ? p.base : desc, n: p ? p.ini : 1, total: p ? p.total : 1 });
    }
    if (!lista.length) return;
    const c = cartao(nome);
    const chave = c.id + '|' + k;
    itensPorCartaoMes[chave] = (itensPorCartaoMes[chave] || []).concat(lista);
    const tot = fimItens >= 0 ? FC.parseValor(rs[fimItens][col + 1]) : null;
    if (tot != null) totalGasto[chave] = FC.r2((totalGasto[chave] || 0) + tot);
    nItens += lista.length;
  });
});
log.push('gastos de cartão lidos: ' + nItens);

// grupos de parcelas (mesmo cartão + mesmo nome + mesmo total): corrige número repetido e continua no futuro
const grupos = {};
Object.keys(itensPorCartaoMes).forEach(ch => {
  const [cid, k] = ch.split('|');
  itensPorCartaoMes[ch].forEach(it => {
    if (it.total < 2) return;
    const g = cid + '|' + it.base.toUpperCase() + '|' + it.total;
    (grupos[g] = grupos[g] || []).push(Object.assign(it, { k: k, cid: cid }));
  });
});
const ultimoMesPlanilha = Object.keys(itensPorCartaoMes).map(ch => ch.split('|')[1]).sort().pop();
const continuacoes = [];
Object.values(grupos).forEach(lst => {
  lst.sort((a, b) => a.k < b.k ? -1 : a.k > b.k ? 1 : a.n - b.n);
  const porMes = {}; lst.forEach(it => { porMes[it.k] = (porMes[it.k] || 0) + 1; });
  const umPorMes = Object.values(porMes).every(x => x === 1);
  if (umPorMes) {
    for (let i = 1; i < lst.length; i++) {
      const esp = lst[i - 1].n + FC.difMes(lst[i - 1].k, lst[i].k);
      if (lst[i].n < esp && esp <= lst[i].total) lst[i].n = esp; // ex.: "4/12" repetido no mês seguinte vira 5/12
    }
  }
  const ultK = lst[lst.length - 1].k;
  if (ultK < FC.addMes(ultimoMesPlanilha, -1)) return; // série antiga, não continua
  lst.filter(it => it.k === ultK && it.n < it.total).forEach(it => continuacoes.push(it));
});

// grava os lançamentos e acerta as faturas
let nFat = 0, difs = 0;
const hoje = FC.hojeKey();
Object.keys(itensPorCartaoMes).forEach(ch => {
  const [cid, k] = ch.split('|');
  const c = S.cartoes.find(x => x.id === cid);
  const itens = itensPorCartaoMes[ch];
  itens.forEach(it => S.compras.push({ id: FC.uid(), cartaoId: cid, desc: it.base, cat: categoria(it.desc), valor: it.valor, pIni: it.n, pTotal: it.total, inicio: k, soMes: true }));
  const soma = FC.r2(itens.reduce((s, it) => s + it.valor, 0));
  if (!S.meses[k]) S.meses[k] = { entradas: [], contas: [], excluidos: {}, parcial: true };
  const mes = S.meses[k];
  let ct = mes.contas.find(x => x.tipo === 'cartao' && x.refId === cid);
  if (ct) {
    const dif = FC.r2((Number(ct.ajuste) || 0) - soma);
    ct.ajuste = Math.abs(dif) < 0.01 ? 0 : dif; // o que a planilha de contas tem a mais que os gastos anotados
    if (ct.ajuste) difs++;
  } else {
    const venc = FC.vencDe(S, k, c.dia || 10), pago = k < hoje || mes.parcial;
    // sem aba de contas: a fatura fica igual ao "TOTAL GASTO" da aba do cartão
    const tg = totalGasto[ch], dif = tg != null ? FC.r2(tg - soma) : 0;
    mes.contas.push({ id: FC.uid(), tipo: 'cartao', refId: cid, nome: c.nome, ajuste: Math.abs(dif) < 0.01 ? 0 : dif, venc: venc, pago: pago, pagoEm: pago ? venc : null });
    if (Math.abs(dif) >= 0.01) difs++;
    delete mes.excluidos['c:' + cid];
  }
  if (!c.inicio || k < c.inicio) c.inicio = k;
  if (!c._ult || k > c._ult) c._ult = k;
  nFat++;
});
// cartões que sumiram da planilha (ex.: Santander) param no último mês com gasto
const naAbaDeContas = id => S.meses[mesesMensais[mesesMensais.length - 1]].contas.some(x => x.tipo === 'cartao' && x.refId === id);
S.cartoes.forEach(c => {
  if (c._ult && c._ult < FC.addMes(ultimoMesPlanilha, -2) && !naAbaDeContas(c.id)) c.fim = c._ult;
  if (!c.inicio) c.inicio = mesesMensais[0];
  delete c._ult;
});
// parcelas que continuam depois da planilha (seguem sozinhas: 10/12, 11/12...)
continuacoes.forEach(it => S.compras.push({ id: FC.uid(), cartaoId: it.cid, desc: it.base, cat: categoria(it.desc), valor: it.valor, pIni: it.n + 1, pTotal: it.total, inicio: FC.addMes(it.k, 1) }));
// gastos fixos: mesmo nome e valor nos 3 últimos meses do cartão viram "fixa todo mês" a partir do mês seguinte
let nFixas = 0;
S.cartoes.forEach(c => {
  const ks = [0, 1, 2].map(i => FC.addMes(ultimoMesPlanilha, -i));
  const listas = ks.map(k => (itensPorCartaoMes[c.id + '|' + k] || []).filter(it => it.total < 2));
  if (listas.some(l => !l.length)) return;
  listas[0].forEach(it => {
    if (listas.every(l => l.some(x => x.base.toUpperCase() === it.base.toUpperCase() && x.valor === it.valor)) && !S.compras.some(x => x.fixo && x.cartaoId === c.id && x.desc === it.base)) {
      S.compras.push({ id: FC.uid(), cartaoId: c.id, desc: it.base, cat: categoria(it.desc), valor: it.valor, fixo: true, inicio: FC.addMes(ultimoMesPlanilha, 1), fim: null });
      nFixas++;
    }
  });
});
// categorias novas usadas
S.compras.forEach(x => { if (S.categorias.indexOf(x.cat) < 0) S.categorias.push(x.cat); });
log.push('faturas de cartão: ' + nFat + ' (meses só com cartão: ' + Object.values(S.meses).filter(m => m.parcial).length + ', faturas com diferença para a aba de contas: ' + difs + ')');
log.push('parcelas que continuam depois de ' + ultimoMesPlanilha + ': ' + continuacoes.length + ' | fixas no cartão: ' + nFixas);

// ---------- 3) carro e empréstimo: cronograma completo ----------
const fFin = arqs.find(f => /presta/i.test(f));
if (fFin) {
  const rs = ler(fFin);
  const letras = rs[0]; // A, B, C... (colunas escondidas não aparecem)
  const col = l => letras.indexOf(l);
  const iso = s => { const m = String(s || '').match(/(\d{2})\/(\d{2})\/(\d{4})/); return m ? m[3] + '-' + m[2] + '-' + m[1] : null; };
  function cronograma(cData, cNum, cVal, cPago, cObs) {
    const ps = []; let entrada = null;
    for (let r = 2; r < rs.length; r++) {
      const num = (rs[r][cNum] || '').trim(), v = FC.parseValor(rs[r][cVal]), pago = rs[r][cPago] === 'TRUE';
      if (/entrada/i.test(num) && v) { entrada = { valor: v, pago: pago }; continue; }
      const mm = num.match(/^(\d+)\s*\/\s*(\d+)$/); if (!mm || v == null) continue;
      const venc = iso(rs[r][cData]), obs = iso(rs[r][cObs]);
      const pagoEm = pago ? (obs || venc) : null;
      ps.push({ n: +mm[1], total: +mm[2], valor: v, venc: venc, pago: pago, pagoEm: pagoEm, antecipada: !!(pago && obs && obs.slice(0, 7) < venc.slice(0, 7)) });
    }
    return { ps: ps.sort((a, b) => a.n - b.n), entrada: entrada };
  }
  const carro = cronograma(col('A'), col('B'), col('C'), col('D'), col('E'));
  const empr = cronograma(col('K'), col('L'), col('M'), col('N'), col('O'));
  const aplicar = (re, cr, nomePadrao) => {
    if (!cr.ps.length) return;
    let f = S.financiamentos.find(x => re.test(x.nome));
    if (!f) { f = { id: FC.uid(), nome: nomePadrao, parcela: cr.ps[0].valor, dia: 10, inicio: mesesMensais[0], fim: null }; S.financiamentos.push(f); }
    f.parcelas = cr.ps; f.totalParcelas = cr.ps.length; f.pagasAntes = 0; f.parcela = cr.ps[0].valor;
    if (cr.entrada) f.entrada = cr.entrada;
    let conflitos = 0;
    FC.chavesMeses(S).forEach(k => {
      const mes = S.meses[k];
      mes.contas.filter(c => c.tipo === 'fin' && c.refId === f.id).forEach(ct => {
        const p = FC.finParcelaDoMes(S, f, k);
        if (!p) { mes.contas = mes.contas.filter(x => x !== ct); return; }
        if (!!ct.pago !== !!p.pago) conflitos++;
        const pago = !!(ct.pago || p.pago);
        ct.parcN = p.n; ct.valor = p.valor; ct.venc = p.venc; ct.pago = pago; ct.pagoEm = pago ? (p.pagoEm || ct.pagoEm || p.venc) : null;
        p.pago = pago; p.pagoEm = ct.pagoEm;
      });
    });
    const r = FC.finResumo(S, f);
    log.push(f.nome + ': ' + r.pagas + '/' + r.total + ' pagas, ' + r.antecipadas.length + ' antecipadas, entrada ' + (f.entrada ? 'sim' : 'não') + ', meses com marcação diferente entre as abas: ' + conflitos);
  };
  aplicar(/carro/i, carro, 'CARRO');
  aplicar(/empr/i, empr, 'Emprestimo');
}

// ---------- 4) completa os meses e grava ----------
FC.reconciliar(S);
FC.garantirMes(S, FC.addMes(ultimoMesPlanilha, 1));
if (process.env.WA_FONE && process.env.WA_APIKEY) S.config.wa = { fone: process.env.WA_FONE, apikey: process.env.WA_APIKEY, janela: 3, auto: true };
S.atualizadoEm = Date.now();
S.log = [{ t: S.atualizadoEm, tipo: 'sistema', txt: 'Planilha completa importada: ' + FC.chavesMeses(S).length + ' meses, ' + S.compras.length + ' lançamentos de cartão', k: null }];
fs.writeFileSync(SAIDA, JSON.stringify(S));
log.push('meses no app: ' + FC.chavesMeses(S).length + ' (' + FC.chavesMeses(S)[0] + ' a ' + FC.chavesMeses(S).slice(-1)[0] + ') | lançamentos: ' + S.compras.length);
console.log(log.join('\n'));
