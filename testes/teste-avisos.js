// Urgência, pendências, texto do lembrete e robô do WhatsApp (GitHub e CallMeBot simulados). Só dados sintéticos.
const FC = require('../core.js');
const FX = require('./fixtures/estado-sintetico.js');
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

// robô: Gist e CallMeBot simulados, data fixa
const chamadas = [];
const estadoTxt = JSON.stringify(S);
global.fetch = async function (url) {
  if (String(url).indexOf('https://api.github.com/gists/') === 0) return { ok: true, status: 200, json: async function () { return { files: { 'financas-casa.json': { content: estadoTxt } } }; } };
  chamadas.push(String(url));
  return { ok: true, status: 200, text: async function () { return 'Message queued'; } };
};
process.env.GIST_ID = 'gistsintetico0001'; process.env.WA_FONE = '5500000000001'; process.env.WA_APIKEY = '111111';
const RealDate = Date;
global.Date = class extends RealDate { constructor() { super(...(arguments.length ? arguments : [RealDate.parse('2026-12-20T12:00:00Z')])); } static now() { return RealDate.parse('2026-12-20T12:00:00Z'); } };
const logs = []; const cl = console.log; console.log = function () { logs.push([].join.call(arguments, ' ')); };
require('../ferramentas/lembrete-whatsapp.js');
setTimeout(function () {
  console.log = cl; global.Date = RealDate;
  ok(chamadas.length === 1 && chamadas[0].indexOf('https://api.callmebot.com/') === 0 && chamadas[0].indexOf('5500000000001') > 0, 'robô chama o CallMeBot com o telefone do secret');
  ok(logs.length === 1 && /^Mensagem enviada \(\d+ conta/.test(logs[0]) && !/R\$|5500|111111|Luz|CARRO/.test(logs[0]), 'robô não imprime valores, nomes, telefone nem apikey (' + logs[0] + ')');
  console.log('RESULTADO teste-avisos: ' + oks + ' OK, ' + falhas + ' FALHOU');
  process.exit(falhas ? 1 : 0);
}, 400);
