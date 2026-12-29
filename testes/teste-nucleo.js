// Regras do núcleo (core.js) com valores calculados à mão. Só dados sintéticos; não abre rede nem arquivo real.
const FC = require('../core.js');
const FX = require('./fixtures/estado-sintetico.js');
let oks = 0, falhas = 0;
const ok = function (c, m) { if (c) oks++; else falhas++; console.log((c ? '  OK  ' : '  FALHOU ') + m); };
const igual = function (a, b) { return JSON.stringify(a) === JSON.stringify(b); };

// calculadora e valores
ok(FC.calcular('2000 + 1000') === 3000, 'calcular: 2000 + 1000 = 3000');
ok(FC.calcular('2+3*4') === 14 && FC.calcular('(2+3)*4') === 20, 'calcular: precedência e parênteses');
ok(FC.calcular('1.234,56 - 234,56') === 1000, 'calcular: formato brasileiro');
ok(FC.calcular('10/0') === null && FC.calcular('abc') === null && FC.calcular('2+') === null, 'calcular: divisão por zero e lixo dão null');
ok(FC.calcular('+ 1000', 2000) === 3000, 'calcular: "+ 1000" soma no valor atual');
ok(FC.parseValor('R$ 1.234,56') === 1234.56 && FC.parseValor('-R$ 10,50') === -10.5 && FC.parseValor('') === null, 'parseValor');
ok(igual(FC.parseParcela('2/5'), { ini: 2, total: 5 }) && FC.parseParcela('3/2') === null && FC.parseParcela('0/3') === null, 'parseParcela recusa 3/2 e 0/3');

// parcelas com centavos exatos
const c3 = { id: 'x', cartaoId: 'c', desc: 'T', valor: 71.53, total: 214.58, pIni: 1, pTotal: 3, inicio: '2027-01' };
ok(igual([1, 2, 3].map(function (n) { return FC.valorParcela(c3, n); }), [71.52, 71.53, 71.53]), 'centavos: 214,58 em 3x = 71,52 + 71,53 + 71,53');
ok(FC.restoCompra(c3, 1) === 143.06 && FC.totalCompra(c3) === 214.58, 'centavos: resto depois da 1ª e total');
const c7 = { valor: 14.29, total: 100, pIni: 1, pTotal: 7 };
ok(FC.r2([1, 2, 3, 4, 5, 6, 7].reduce(function (s, n) { return s + FC.valorParcela(c7, n); }, 0)) === 100, 'centavos: 100,00 em 7x fecha em 100,00');

// avanço de parcelas entre meses e compras da planilha (só no mês anotado)
const cp = { valor: 50, pIni: 2, pTotal: 4, inicio: '2026-10' };
ok(FC.compraEm(cp, '2026-09') === null && FC.compraEm(cp, '2026-10') === 2 && FC.compraEm(cp, '2027-01') === null && FC.compraEm(cp, '2026-12') === 4, 'parcela 2/4 em out avança até 4/4 em dez');
ok(FC.compraEm({ valor: 9, pIni: 5, pTotal: 12, inicio: '2026-12', soMes: true }, '2026-12') === 5 && FC.compraEm({ valor: 9, pIni: 5, pTotal: 12, inicio: '2026-12', soMes: true }, '2027-01') === null, 'compra da planilha vale só no mês anotado');
ok(FC.compraEm({ valor: 9, fixo: true, inicio: '2026-01', fim: '2026-03', pular: { '2026-02': true } }, '2026-02') === null && FC.compraEm({ valor: 9, fixo: true, inicio: '2026-01', fim: '2026-03' }, '2026-03') === 0, 'fixa respeita fim e "tirar só deste mês"');

// totais de um mês montado à mão
const S = FC.estadoVazio();
S.cartoes.push({ id: 'cA', nome: 'Cartão A', dia: 5, inicio: '2026-01', fim: null });
S.modelos.contas.push({ id: 'm1', nome: 'Luz', valor: 100, dia: 10, inicio: '2026-01', fim: null });
S.modelos.entradas.push({ id: 'e1', nome: 'Salário', valor: 1000, inicio: '2026-01', fim: null });
S.compras.push({ id: 'k1', cartaoId: 'cA', desc: 'Mercado', cat: 'MERCADO', valor: 250.5, inicio: '2026-01', pIni: 1, pTotal: 1 });
S.compras.push({ id: 'k2', cartaoId: 'cA', desc: 'TV', cat: 'CASA', valor: 100, inicio: '2026-01', pIni: 1, pTotal: 2 });
FC.garantirMes(S, '2026-01'); FC.garantirMes(S, '2026-02');
const t1 = FC.totaisMes(S, '2026-01'), t2 = FC.totaisMes(S, '2026-02');
ok(t1.entradas === 1000 && t1.saidas === 450.5 && t1.cartoes === 350.5 && t1.sobra === 549.5, 'totais jan: entradas 1000, saídas 450,50, sobra 549,50');
ok(t2.saidas === 200 && t2.sobra === 800, 'totais fev: TV 2/2 (100) + Luz (100), sobra 800');
S.meses['2026-01'].contas.find(function (c) { return c.modeloId === 'm1'; }).pago = true;
ok(FC.totaisMes(S, '2026-01').pago === 100 && FC.totaisMes(S, '2026-01').aPagar === 350.5, 'pago e a pagar');
ok(FC.vencDe({ vencOffset: 1 }, '2026-01', 31) === '2026-02-28' && FC.vencDe({ vencOffset: 0 }, '2026-02', 30) === '2026-02-28', 'vencimento no fim do mês curto');

// duplicado
ok(!!FC.duplicadoDe(S, { id: 'n', cartaoId: 'cA', valor: 250.5, inicio: '2026-01', pIni: 1, pTotal: 1 }, '2026-01') && !FC.duplicadoDe(S, { id: 'n', cartaoId: 'cA', valor: 250.51, inicio: '2026-01', pIni: 1, pTotal: 1 }, '2026-01'), 'duplicado: mesmo valor no mesmo cartão e mês');

// histórico (diff)
const A = JSON.parse(JSON.stringify(S));
S.compras.push({ id: 'k3', cartaoId: 'cA', desc: 'Seguro', cat: 'SEGURO', valor: 150, fixo: true, inicio: '2026-01', fim: null });
const d = FC.diffEstado(A, S).map(function (x) { return x.tipo + ':' + x.txt; });
ok(d.some(function (x) { return /^cartao:Lançamento em Cartão A: Seguro R\$ 150,00 \(fixa\)/.test(x); }), 'diff registra lançamento fixo');

// leitura de nota fiscal e de gasto por foto
ok(igual([FC.lerNotaFiscal('VALOR TOTAL DO SERVIÇO = R$ 380,00\nValor Aproximado dos Tributos R$ 51,30\nData e Hora de Emissão 05/12/2026', '2026-12-31')].map(function (r) { return [r.valor, r.data]; })[0], [380, '2026-12-05']), 'nota fiscal: valor total e data, ignora tributos');
ok(FC.lerNotaFiscal('SUBTOTAL 120,00\nDESCONTO 20,00\nTOTAL R$ 100,00', '2026-12-31').valor === 100, 'nota fiscal: ignora subtotal e desconto');
const g = FC.lerGasto('Compra aprovada 12/12/2026 R$ 45,90 em DROGARIA TESTE', [], FC.estadoVazio().categorias);
ok(g.valor === 45.9 && g.data === '2026-12-12' && g.cat === 'FARMÁCIA', 'gasto por foto: valor, data e categoria');

// extrato do banco (linhas como o pdf.js entrega)
const L = function (cels) { return { cels: cels.map(function (p) { return { x: p[0], t: p[1] }; }) }; };
const ext = FC.lerExtrato([L([[100, 'Data: 17/12/2026 - 09:25']]), L([[20, 'Data'], [60, 'Histórico'], [250, 'Moeda de'], [460, 'R$']]),
  L([[20, '11/12'], [60, 'LOJA TESTE A'], [460, '5,89']]), L([[20, '18/11'], [60, 'PAGAMENTO RECEBIDO -'], [460, '-500,00']]),
  L([[20, '06/10'], [60, 'LOJA TESTE B 3'], [460, '100,00']]), L([[60, '/4']]), L([[60, 'Total da Fatura em Real'], [460, 'R$ 105,89']])], '2026-12-17');
ok(ext.itens.length === 2 && ext.pagamentos.length === 1 && ext.total === 105.89 && ext.itens[1].n === 3 && ext.itens[1].t === 4 && ext.itens[1].data === '2026-10-06', 'extrato: compras, parcela 3/4 em 2 linhas, pagamento fora e total');

// estado sintético (fixture) coerente
const F = FX.estadoSintetico();
ok(Object.keys(F.meses).length === 25 && F.cartoes.length === 5 && F.compras.length > 300, 'fixture: 25 meses, 5 cartões, compras de histórico');
const rot = FC.chavesMeses(F).length && F.meses['2027-01'].contas.map(function (c) { return FC.rotuloConta(F, '2027-01', c); });
ok(rot.indexOf('CARRO 28/48') >= 0 && rot.indexOf('Emprestimo 13/24') >= 0 && rot.indexOf('Tablet 3/3') >= 0, 'fixture: jan/2027 com CARRO 28/48, Emprestimo 13/24 e Tablet 3/3');
ok(FC.normalizarEstado({ meses: { '2026-01': {} } }).meses['2026-01'].contas.length === 0, 'normalizarEstado completa um estado mínimo');
// saneamento não perde campos simples a mais em parcelas/entrada de financiamento nem pagasAntes = 0
const fz = FC.sanearEstado({ meses: {}, financiamentos: [{ id: 'finteste01', nome: 'X', inicio: '2026-01', parcela: 10, pagasAntes: 0,
  parcelas: [{ n: 1, venc: '2026-01-10', valor: 10, total: 480, pago: true, pagoEm: '2026-01-09' }], entrada: { valor: 5, pago: true, em: '2026-01-01' } }] }).S.financiamentos[0];
ok(fz.pagasAntes === 0 && fz.parcelas[0].total === 480 && fz.entrada.em === '2026-01-01', 'saneamento mantém parcelas[].total, entrada.em e pagasAntes 0');
// importação da planilha (substitui o antigo teste-core.js, que lia o CSV real): CSV sintético pequeno
const csv = ['janeiro 2027', ',SALARIO SINTETICO,BICO', ' Entrada,5000,500', ',LUZ,AGUA', 'Saida,200,100', ',FALSE,TRUE',
  'fevereiro 2027', ',SALARIO SINTETICO', ' Entrada,5100', ',LUZ', 'Saida,210', ',TRUE'].join('\n');
const imp = FC.importarPlanilhaCSV(csv), tj = FC.totaisMes(imp.estado, '2027-01'), tf = FC.totaisMes(imp.estado, '2027-02');
ok(igual(imp.meses, ['2027-01', '2027-02']) && tj.entradas === 5500 && tj.saidas === 300 && tj.pago === 100 && tf.sobra === 4890 && tf.pago === 210, 'importar planilha CSV sintética: meses, entradas, saídas e pagos');

console.log('RESULTADO teste-nucleo: ' + oks + ' OK, ' + falhas + ' FALHOU');
process.exit(falhas ? 1 : 0);
