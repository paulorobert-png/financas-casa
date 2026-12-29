// Estado SINTÉTICO para os testes (AIS-FC-14). Nada aqui vem dos dados reais: nomes, valores, datas
// e identificadores são inventados e determinísticos. Também gera um dados.js de teste cifrado com senhas de teste.
const { webcrypto } = require('crypto');
const FC = require('../../core.js');

const SENHAS = { principal: 'senha-sintetica-principal', leitura: 'senha-sintetica-leitura' };
const SYNC = { token: 'token-sintetico-teste', gistId: 'gistsintetico0001' };
const MARCA = 'FIXTURE SINTÉTICA';
const MES_INI = '2025-01', MES_FIM = '2027-01';

// gerador pseudoaleatório com semente (o estado sai igual em toda execução)
function prng(semente) {
  let a = semente >>> 0;
  return function () { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

function estadoSintetico() {
  const rnd = prng(20261229);
  let seq = 0;
  const id = function (p) { seq++; return p + String(seq).padStart(5, '0'); };
  const S = FC.estadoVazio();
  S.vencOffset = 1;
  S.atualizadoEm = Date.UTC(2026, 11, 1);
  S.log = [];
  S.config = { wa: { fone: '5500000000000', apikey: '000000', janela: 3, auto: true } };
  S.cartoes = [
    { id: 'cartaoamz01', nome: 'Amazon', dia: 5, inicio: MES_INI, fim: null },
    { id: 'cartaobra01', nome: 'Bradesco', dia: 3, inicio: MES_INI, fim: null },
    { id: 'cartaonub01', nome: 'Nubank', dia: 13, inicio: MES_INI, fim: null },
    { id: 'cartaopda01', nome: 'Cartão PDA', dia: 3, inicio: MES_INI, fim: null },
    { id: 'cartaomel01', nome: 'Mercado Livre', dia: 6, inicio: MES_INI, fim: null }
  ];
  S.modelos.contas = [
    { id: 'modluz00001', nome: 'Luz', valor: 180, dia: 10, inicio: MES_INI, fim: null },
    { id: 'modnet00001', nome: 'Internet', valor: 120, dia: 6, inicio: MES_INI, fim: null },
    { id: 'modalu00001', nome: 'Aluguel', valor: 3087.88, dia: 5, inicio: MES_INI, fim: null },
    { id: 'modcel00001', nome: 'Conta Celular', valor: 60, dia: 10, inicio: MES_INI, fim: null },
    { id: 'modesc00001', nome: 'Escola Teste', valor: 400, dia: 15, inicio: MES_INI, fim: null },
    { id: 'modtab00001', nome: 'Tablet', valor: 500, dia: 10, inicio: '2026-11', fim: null, pIni: 1, pTotal: 3 }
  ];
  S.modelos.entradas = [
    { id: 'entsalA0001', nome: 'Salário A', valor: 6000, inicio: MES_INI, fim: null },
    { id: 'entsalB0001', nome: 'Salário B', valor: 3500, inicio: MES_INI, fim: null }
  ];
  // Carro: parcela 1 vence em 10/11/2024 (jan/2027 → 28/48). 46 a 48 antecipadas.
  const carro = { id: 'fincarro001', nome: 'CARRO', inicio: MES_INI, fim: null, dia: 10, parcela: 1800, parcelas: [] };
  for (let n = 1; n <= 48; n++) {
    const venc = FC.addMes('2024-11', n - 1) + '-10';
    const ant = n >= 46;
    carro.parcelas.push({ n: n, venc: venc, valor: 1800, pago: ant || venc < '2027-01-01', pagoEm: ant ? '2026-06-01' : (venc < '2027-01-01' ? venc : null), antecipada: ant });
  }
  // Empréstimo: parcela 1 vence em 15/02/2026 (jan/2027 → 13/24)
  const emp = { id: 'finempr0001', nome: 'Emprestimo', inicio: MES_INI, fim: null, dia: 15, parcela: 650, parcelas: [] };
  for (let n = 1; n <= 24; n++) {
    const venc = FC.addMes('2026-02', n - 1) + '-15';
    emp.parcelas.push({ n: n, venc: venc, valor: 650, pago: venc < '2027-01-01', pagoEm: venc < '2027-01-01' ? venc : null, antecipada: false });
  }
  // a parcela de dezembro (venc. jan/2027) fica em aberto
  carro.parcelas[26].pago = false; carro.parcelas[26].pagoEm = null;
  S.financiamentos = [carro, emp];

  // compras anotadas na "planilha" (soMes): 3 por cartão por mês, valores e categorias variados
  const cats = ['MERCADO', 'COMIDA', 'FARMÁCIA', 'COMBUSTÍVEL', 'LAZER', 'CASA', 'ROUPAS', 'OUTROS'];
  const descs = { MERCADO: 'MERCADO TESTE', COMIDA: 'LANCHE TESTE', 'FARMÁCIA': 'FARMACIA TESTE', 'COMBUSTÍVEL': 'POSTO TESTE', LAZER: 'CINEMA TESTE', CASA: 'LOJA CASA TESTE', ROUPAS: 'LOJA ROUPA TESTE', OUTROS: 'DIVERSOS TESTE' };
  for (let k = MES_INI; k <= '2026-12'; k = FC.addMes(k, 1)) {
    S.cartoes.forEach(function (c) {
      for (let i = 0; i < 3; i++) {
        const cat = cats[Math.floor(rnd() * cats.length)];
        S.compras.push({ id: id('cp'), cartaoId: c.id, desc: descs[cat], cat: cat, valor: FC.r2(10 + Math.floor(rnd() * 30000) / 100), inicio: k, pIni: 1, pTotal: 1, soMes: true });
      }
    });
  }
  // casos usados pelos testes
  S.compras.push({ id: 'cpcurso0001', cartaoId: 'cartaobra01', desc: 'CURSO TESTE', cat: 'EDUCAÇÃO', valor: 80, inicio: '2026-12', pIni: 5, pTotal: 12, soMes: true });
  S.compras.push({ id: 'cpsegur0001', cartaoId: 'cartaoamz01', desc: 'SEGURO TESTE', cat: 'SEGURO', valor: 90, inicio: '2026-10', pIni: 1, pTotal: 1, soMes: true });
  S.compras.push({ id: 'cponlin0001', cartaoId: 'cartaoamz01', desc: 'COMPRA ONLINE', cat: 'COMPRAS ONLINE', valor: 100, inicio: '2026-10', pIni: 1, pTotal: 4 });
  if (S.categorias.indexOf('COMPRAS ONLINE') < 0) S.categorias.push('COMPRAS ONLINE');

  for (let k = MES_INI; k <= MES_FIM; k = FC.addMes(k, 1)) FC.garantirMes(S, k);
  FC.reconciliar(S, MES_INI);
  // meses passados pagos (até out/2026) e algumas contas de nov/2026
  FC.chavesMeses(S).forEach(function (k) {
    const m = S.meses[k];
    m.entradas.forEach(function (e) { if (k <= '2026-11') { e.recebido = true; e.recebidoEm = k + '-05'; } });
    m.contas.forEach(function (ct) {
      if (ct.tipo === 'fin') return; // segue o cronograma
      if (k <= '2026-10' || (k === '2026-11' && ct.tipo === 'cartao' && ct.refId === 'cartaoamz01')) { ct.pago = true; ct.pagoEm = ct.venc; }
    });
  });
  S.meses['2026-03'].notas = ['Lembrete de teste'];
  return S;
}

const b64 = function (u) { return Buffer.from(u).toString('base64'); };
async function cifrar(senha, salt, iter, texto) {
  const base = await webcrypto.subtle.importKey('raw', new TextEncoder().encode(senha), 'PBKDF2', false, ['deriveKey']);
  const chave = await webcrypto.subtle.deriveKey({ name: 'PBKDF2', salt: salt, iterations: iter, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt']);
  const iv = webcrypto.getRandomValues(new Uint8Array(12));
  return { iv: b64(iv), ct: b64(new Uint8Array(await webcrypto.subtle.encrypt({ name: 'AES-GCM', iv: iv }, chave, new TextEncoder().encode(texto)))) };
}
// Mesmo formato do ferramentas/gerar-dados.js, com iterações baixas (só para o teste ser rápido)
async function dadosJsSintetico(S, opcoes) {
  opcoes = opcoes || {};
  const iter = opcoes.iter || 2000;
  const salt = webcrypto.getRandomValues(new Uint8Array(16));
  const principal = await cifrar(SENHAS.principal, salt, iter, JSON.stringify(S || estadoSintetico()));
  const env = { v: 1, resumo: MARCA, iter: iter, salt: b64(salt), iv: principal.iv, ct: principal.ct };
  if (opcoes.sync !== false) env.sync = await cifrar(SENHAS.principal, salt, iter, JSON.stringify(SYNC));
  if (opcoes.leitura !== false) {
    const salt3 = webcrypto.getRandomValues(new Uint8Array(16));
    env.leitura = Object.assign({ salt: b64(salt3) }, await cifrar(SENHAS.leitura, salt3, iter, JSON.stringify({ gistId: SYNC.gistId, leitura: true })));
  }
  return '/* ' + MARCA + ' para testes. Não contém dados reais. */\nwindow.DADOS_CRIPT = ' + JSON.stringify(env) + ';\n';
}

module.exports = { estadoSintetico, dadosJsSintetico, SENHAS, SYNC, MARCA, MES_INI, MES_FIM };
