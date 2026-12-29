// Urgência, pendências, texto do lembrete e robô do WhatsApp (GitHub e CallMeBot simulados). Só dados sintéticos.
const FC = require('../core.js');
const FX = require('./fixtures/estado-sintetico.js');
const { webcrypto } = require('crypto');
let oks = 0, falhas = 0;
const ok = function (c, m) { if (c) oks++; else falhas++; console.log((c ? '  OK  ' : '  FALHOU ') + m); };

ok([-1, 0, 1, 2, 3, 4, 5, 6, 7, 8].map(FC.urgencia).join() === 'atraso,u5,u4,u3,u3,u2,u2,u1,u1,', 'urgência por dias até o vencimento');
const S = FX.estadoSintetico();
// em 08/12/2026: vencem as contas de nov/2026 (venc. dez) que não foram pagas
const p = FC.pendencias(S, '2026-12-08', 3);
ok(p.length > 0 && p.every(function (x) { return x.dias <= 3 && !x.ct.pago; }), 'pendências: só contas em aberto até 3 dias (' + p.length + ')');
ok(FC.pendencias(S, '2026-12-20', 0).some(function (x) { return x.dias < 0; }), 'pendências: contas vencidas aparecem');
const txt = FC.textoLembrete(S, '2026-12-20', 3);
ok(/Vencidas/.test(txt) && /Total:/.test(txt), 'texto do lembrete tem vencidas e total');

// Gist cifrado (formato 2) com uma chave sintética, igual ao que o app grava
async function cifrado(estado, chave) {
  const k = await webcrypto.subtle.importKey('raw', chave, 'AES-GCM', false, ['encrypt']);
  const iv = webcrypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await webcrypto.subtle.encrypt({ name: 'AES-GCM', iv: iv }, k, new TextEncoder().encode(JSON.stringify(estado))));
  return 'financas-casa cifrado v2\n' + JSON.stringify({ v: 2, notasCfg: { v: 1, salt: 'c2FsdA==', p: { iv: 'AA==', ct: 'AA==' } }, dados: { v: 1, alg: 'AES-GCM', chave: 'c2FsdA==', iv: Buffer.from(iv).toString('base64'), ct: Buffer.from(ct).toString('base64') } });
}

// robô: Gist e CallMeBot simulados, data fixa
const R = require('../ferramentas/lembrete-whatsapp.js');
let conteudoGist = JSON.stringify(S);
const chamadas = [];
global.fetch = async function (url) {
  if (String(url).indexOf('https://api.github.com/gists/') === 0) return { ok: true, status: 200, json: async function () { return { files: { 'financas-casa.json': { content: conteudoGist } } }; } };
  chamadas.push(String(url));
  return { ok: true, status: 200, text: async function () { return 'Message queued'; } };
};
process.env.GIST_ID = 'gistsintetico0001'; process.env.WA_FONE = '5500000000001'; process.env.WA_APIKEY = '111111';
const RealDate = Date;
const cl = console.log;
async function rodar() {
  const logs = [];
  global.Date = class extends RealDate { constructor() { super(...(arguments.length ? arguments : [RealDate.parse('2026-12-20T12:00:00Z')])); } static now() { return RealDate.parse('2026-12-20T12:00:00Z'); } };
  console.log = function () { logs.push([].join.call(arguments, ' ')); };
  process.exitCode = 0;
  try { await R.principal(); } finally { console.log = cl; global.Date = RealDate; }
  const codigo = process.exitCode; process.exitCode = 0;
  return { logs: logs, codigo: codigo };
}
(async function () {
  // formato 1 (aberto)
  let r = await rodar();
  ok(chamadas.length === 1 && chamadas[0].indexOf('https://api.callmebot.com/') === 0 && chamadas[0].indexOf('5500000000001') > 0, 'robô chama o CallMeBot com o telefone do secret');
  ok(r.logs.length === 1 && /^Mensagem enviada \(\d+ conta/.test(r.logs[0]) && !/R\$|5500|111111|Luz|CARRO/.test(r.logs[0]), 'robô não imprime valores, nomes, telefone nem apikey (' + r.logs[0] + ')');
  // formato 2 (cifrado) com o secret FC_CHAVE
  const chave = webcrypto.getRandomValues(new Uint8Array(32));
  conteudoGist = await cifrado(S, chave);
  ok(conteudoGist.indexOf('cartaoamz01') < 0 && conteudoGist.indexOf(FX.MARCA) < 0, 'formato 2: nada do estado aparece aberto');
  let falhouParse = false; try { JSON.parse(conteudoGist); } catch (e) { falhouParse = true; }
  ok(falhouParse, 'formato 2 não é JSON puro: versões antigas do app falham ao ler e não gravam por cima');
  ok(JSON.stringify(await R.lerConteudo(conteudoGist, Buffer.from(chave).toString('base64'))) === JSON.stringify(S), 'robô abre o formato 2 com a chave e recupera o estado igual');
  delete process.env.FC_CHAVE;
  r = await rodar();
  ok(chamadas.length === 1 && r.codigo === 1 && /sem o secret FC_CHAVE/.test(r.logs.join(' ')), 'sem FC_CHAVE: não manda nada e falha com aviso claro');
  process.env.FC_CHAVE = Buffer.from(webcrypto.getRandomValues(new Uint8Array(32))).toString('base64');
  r = await rodar();
  ok(chamadas.length === 1 && r.codigo === 1 && /não abre o Gist/.test(r.logs.join(' ')), 'FC_CHAVE errada: não manda nada e falha com aviso claro');
  process.env.FC_CHAVE = Buffer.from(chave).toString('base64');
  process.env.FC_SIMULAR = '1';
  r = await rodar();
  ok(chamadas.length === 1 && /^Simulação: mandaria a mensagem \(\d+ conta/.test(r.logs[0]), 'FC_SIMULAR=1: confere tudo e não manda');
  delete process.env.FC_SIMULAR;
  r = await rodar();
  ok(chamadas.length === 2 && /^Mensagem enviada/.test(r.logs[0]) && !/R\$|5500|111111|Luz|CARRO/.test(r.logs.join(' ')), 'formato 2 com a chave certa: manda a mensagem sem imprimir dados');
  // Gist antigo com o aviso de mudança
  conteudoGist = 'financas-casa mudou de lugar\nOs dados foram para um Gist novo.\n';
  r = await rodar();
  ok(chamadas.length === 2 && r.codigo === 1 && /GIST_ID/.test(r.logs.join(' ')), 'Gist antigo "mudou de lugar": pede para atualizar o GIST_ID e não manda nada');
  console.log('RESULTADO teste-avisos: ' + oks + ' OK, ' + falhas + ' FALHOU');
  process.exit(falhas ? 1 : 0);
})().catch(function (e) { console.log = cl; console.log('  FALHOU erro inesperado: ' + e.message); process.exit(1); });
