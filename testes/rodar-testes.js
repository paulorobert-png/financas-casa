// Roda as suítes de teste (todas com dados sintéticos) e devolve um código de saída confiável.
// Uso: node testes/rodar-testes.js [todos|nucleo|e2e|explorar|sync|seguranca|sintaxe] [...]
//   FC_MANTER_PRINTS=1 mantém a pasta temporária da execução (prints) para conferência.
const fs = require('fs'), path = require('path'), crypto = require('crypto'), { spawn } = require('child_process');
const { BASE_TMP, RAIZ } = require('./lib/harness.js');

const SUITES = {
  sintaxe: ['teste-sintaxe.js'],
  nucleo: ['teste-nucleo.js', 'teste-avisos.js'],
  e2e: ['e2e.js'],
  explorar: ['explorar.js'],
  sync: ['teste-sync.js'],
  seguranca: ['teste-seguranca.js'],
  senhas: ['teste-senhas.js'],
  migracao: ['teste-migracao.js']
};
SUITES.todos = [].concat(SUITES.sintaxe, SUITES.nucleo, SUITES.seguranca, SUITES.sync, SUITES.senhas, SUITES.migracao, SUITES.e2e, SUITES.explorar);

const pedidas = process.argv.slice(2).length ? process.argv.slice(2) : ['todos'];
const arquivos = [];
for (const s of pedidas) {
  if (!SUITES[s]) { console.log('Suíte desconhecida: ' + s + ' (use ' + Object.keys(SUITES).join(', ') + ')'); process.exit(2); }
  SUITES[s].forEach(function (a) { if (arquivos.indexOf(a) < 0) arquivos.push(a); });
}
const hash = function (f) { try { return crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex'); } catch (e) { return 'ausente'; } };
const dados = path.join(RAIZ, 'dados.js'), hashAntes = hash(dados);
const runId = new Date().toISOString().replace(/[-:T]/g, '').slice(0, 14) + '-' + process.pid;
const dirRun = path.join(BASE_TMP, runId);
fs.mkdirSync(dirRun, { recursive: true });
console.log('execução ' + runId + ' · saída temporária em ' + dirRun);

function rodar(arq) {
  return new Promise(function (ok) {
    const nome = arq.replace(/\.js$/, '');
    const env = Object.assign({}, process.env, { FC_RUN_DIR: path.join(dirRun, nome) });
    const t0 = Date.now();
    const p = spawn(process.execPath, [path.join(__dirname, arq)], { cwd: RAIZ, env: env, stdio: ['ignore', 'pipe', 'pipe'] });
    let ultima = '';
    const saida = function (d) { const t = d.toString(); process.stdout.write(t); const ls = t.trim().split(/\r?\n/); ultima = ls[ls.length - 1] || ultima; };
    p.stdout.on('data', saida); p.stderr.on('data', saida);
    const limite = setTimeout(function () { console.log('TEMPO ESGOTADO: ' + arq); p.kill(); }, 25 * 60 * 1000);
    p.on('close', function (codigo) { clearTimeout(limite); ok({ arq: arq, codigo: codigo == null ? 9 : codigo, s: Math.round((Date.now() - t0) / 1000) }); });
  });
}

(async function () {
  const res = [];
  for (const a of arquivos) { console.log('\n=== ' + a); res.push(await rodar(a)); }
  const hashDepois = hash(dados);
  console.log('\n=== RESUMO');
  res.forEach(function (r) { console.log((r.codigo === 0 ? '  OK      ' : '  FALHOU  ') + r.arq + ' (código ' + r.codigo + ', ' + r.s + ' s)'); });
  const dadosIgual = hashAntes === hashDepois;
  console.log((dadosIgual ? '  OK      ' : '  FALHOU  ') + 'dados.js igual antes e depois (' + hashDepois.slice(0, 12) + '…)');
  const falhou = res.some(function (r) { return r.codigo !== 0; }) || !dadosIgual;
  if (process.env.FC_MANTER_PRINTS === '1') console.log('pasta mantida: ' + dirRun);
  else {
    // apaga SÓ a pasta desta execução, conferindo que ela está dentro do TEMP dos testes
    const alvo = path.resolve(dirRun);
    if (alvo.startsWith(path.resolve(BASE_TMP) + path.sep)) {
      try { fs.rmSync(alvo, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 }); console.log('pasta temporária da execução apagada'); }
      catch (e) { console.log('não consegui apagar a pasta temporária: ' + e.message); }
    }
  }
  console.log(falhou ? 'FINAL: FALHOU' : 'FINAL: OK');
  process.exit(falhou ? 1 : 0);
})();
