// Teste rápido das regras: node testes/teste-core.js "<caminho do CSV>"
const FC = require('../core.js'), fs = require('fs');
const arq = process.argv[2];
const txt = fs.readFileSync(arq, 'utf8');
const r = FC.importarPlanilhaCSV(txt); const S = r.estado;
console.log('meses', r.meses.join(' '));
for (const k of r.meses) { const t = FC.totaisMes(S, k); console.log(k, 'E', t.entradas, 'S', t.saidas, 'sobra', t.sobra, 'pago', t.pago); }
console.log('cartoes', S.cartoes.map(c => c.nome + '@' + c.dia).join(', '));
console.log('fins', S.financiamentos.map(f => f.nome + ' ' + f.parcela).join(', '));
console.log('modC', S.modelos.contas.map(m => m.nome + (m.pTotal ? ' [' + m.inicio + ' ' + m.pTotal + ']' : '') + (m.fim ? ' fim ' + m.fim : '')).join(' | '));
console.log('modE', S.modelos.entradas.map(m => m.nome + (m.fim ? ' fim ' + m.fim : '')).join(' | '));
const amz = S.cartoes.find(c => c.nome === 'Amazon');
S.compras.push({ id: 'a', cartaoId: amz.id, desc: 'Loovi', cat: 'SEGURO', valor: 150, fixo: true, inicio: '2027-01', fim: null });
S.compras.push({ id: 'b', cartaoId: amz.id, desc: 'TV', cat: 'CASA', valor: 200, pIni: 1, pTotal: 5, inicio: '2027-01' });
S.compras.push({ id: 'c', cartaoId: amz.id, desc: 'Mercado', cat: 'MERCADO', valor: 300, pIni: 1, pTotal: 1, inicio: '2027-01' });
S.financiamentos.forEach(f => f.totalParcelas = 48);
for (const k of ['2027-01', '2027-02', '2027-06']) {
  FC.garantirMes(S, k); const m = S.meses[k];
  console.log(k, m.contas.map(c => FC.rotuloConta(S, k, c) + '=' + FC.valorConta(S, k, c)).join(' | '));
  console.log('  lanc', FC.lancamentos(S, amz.id, k).map(l => l.c.desc + (l.n ? ' ' + l.n + '/' + l.c.pTotal : ' (fixo)')).join(', '));
}
const fr = FC.finResumo(S, S.financiamentos[0]); delete fr.instancias; console.log(fr);
console.log('aluguel', FC.aluguelLiquido(FC.estadoVazio().aluguel));
