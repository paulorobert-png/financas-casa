// Robô diário (GitHub Actions): lê os dados sincronizados no Gist e manda no WhatsApp (CallMeBot)
// as contas vencidas ou perto de vencer. Telefone e apikey vêm dos secrets do repositório.
// Gist cifrado (formato 2, desde 29/12/2026): abre com o secret FC_CHAVE (chave das notas, base64).
// O repositório é público: este script NUNCA imprime valores, nomes, telefone ou chave.
// FC_SIMULAR=1: confere tudo e conta as contas, mas não manda a mensagem.
const FC = require('../core.js');
const { webcrypto } = require('crypto');
const PREFIXO2 = 'financas-casa cifrado v2\n';
const MARCA_MUDOU = 'financas-casa mudou de lugar\n';

// Texto do arquivo do Gist → estado do app (formato 1 aberto ou formato 2 cifrado)
async function lerConteudo(txt, chaveB64) {
  if (txt.indexOf(MARCA_MUDOU) === 0) { const e = new Error('Este Gist mudou de lugar: atualize o secret GIST_ID'); e.movido = true; throw e; }
  if (txt.indexOf(PREFIXO2) !== 0) return JSON.parse(txt);
  if (!chaveB64) throw new Error('Gist cifrado e sem o secret FC_CHAVE');
  const env = JSON.parse(txt.slice(PREFIXO2.length));
  if (!env || env.v !== 2 || !env.dados || env.dados.v !== 1) throw new Error('Arquivo cifrado em formato desconhecido');
  const k = await webcrypto.subtle.importKey('raw', Buffer.from(chaveB64.trim(), 'base64'), 'AES-GCM', false, ['decrypt']);
  let aberto;
  try { aberto = await webcrypto.subtle.decrypt({ name: 'AES-GCM', iv: Buffer.from(env.dados.iv, 'base64') }, k, Buffer.from(env.dados.ct, 'base64')); }
  catch (e) { throw new Error('O secret FC_CHAVE não abre o Gist'); }
  return JSON.parse(Buffer.from(aberto).toString('utf8'));
}

async function principal() {
  const id = (process.env.GIST_ID || '').trim();
  if (!id) { console.log('Sem GIST_ID configurado. Nada a fazer.'); return; }
  const r = await fetch('https://api.github.com/gists/' + encodeURIComponent(id), { headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'financas-casa' } });
  if (!r.ok) { console.log('Não consegui ler o Gist (HTTP ' + r.status + ').'); process.exitCode = 1; return; }
  const g = await r.json();
  const f = g.files && g.files['financas-casa.json'];
  if (!f) { console.log('Gist sem o arquivo de dados.'); return; }
  const txt = f.truncated ? await (await fetch(f.raw_url)).text() : f.content;
  let S;
  try { S = FC.normalizarEstado(await lerConteudo(txt, process.env.FC_CHAVE)); }
  catch (e) { console.log('Erro ao abrir os dados: ' + e.message); process.exitCode = 1; return; }
  const wa = Object.assign({}, S.config.wa || {});
  // segredos do repositório têm prioridade (telefone e apikey nunca ficam no código nem no Gist)
  if (process.env.WA_FONE) wa.fone = process.env.WA_FONE;
  if (process.env.WA_APIKEY) wa.apikey = process.env.WA_APIKEY;
  if (wa.auto === false) { console.log('Aviso automático desligado no app.'); return; }
  if (!wa.fone || !wa.apikey) { console.log('Telefone ou apikey não configurados.'); return; }
  const hoje = new Date(Date.now() - 3 * 3600e3).toISOString().slice(0, 10); // horário de Brasília
  const janela = Number.isFinite(+wa.janela) ? +wa.janela : 3;
  const n = FC.pendencias(S, hoje, janela).length;
  if (!n) { console.log('Nenhuma conta vencida ou vencendo. Sem mensagem hoje.'); return; }
  if (process.env.FC_SIMULAR === '1') { console.log('Simulação: mandaria a mensagem (' + n + ' conta(s)). Nada enviado.'); return; }
  const texto = FC.textoLembrete(S, hoje, janela);
  const fone = '+' + String(wa.fone).replace(/\D/g, '');
  const url = 'https://api.callmebot.com/whatsapp.php?phone=' + encodeURIComponent(fone) + '&text=' + encodeURIComponent(texto) + '&apikey=' + encodeURIComponent(wa.apikey);
  const resp = await fetch(url);
  const corpo = await resp.text();
  const ok = resp.ok && !/error|invalid|not\s+valid/i.test(corpo);
  console.log((ok ? 'Mensagem enviada' : 'Falha no envio') + ' (' + n + ' conta(s), HTTP ' + resp.status + ').');
  if (!ok) process.exitCode = 1;
}

module.exports = { lerConteudo: lerConteudo, principal: principal, PREFIXO2: PREFIXO2, MARCA_MUDOU: MARCA_MUDOU };
if (require.main === module) principal().catch(function (e) { console.log('Erro: ' + e.message); process.exitCode = 1; });
