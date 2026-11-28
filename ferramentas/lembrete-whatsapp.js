// Robô diário (GitHub Actions): lê os dados sincronizados no Gist e manda no WhatsApp (CallMeBot)
// as contas vencidas ou perto de vencer. Telefone e apikey vêm do próprio Gist (Ajustes do app).
// O repositório é público: este script NUNCA imprime valores, nomes, telefone ou chave.
const FC = require('../core.js');

(async () => {
  const id = (process.env.GIST_ID || '').trim();
  if (!id) { console.log('Sem GIST_ID configurado. Nada a fazer.'); return; }
  const r = await fetch('https://api.github.com/gists/' + encodeURIComponent(id), { headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'financas-casa' } });
  if (!r.ok) { console.log('Não consegui ler o Gist (HTTP ' + r.status + ').'); process.exitCode = 1; return; }
  const g = await r.json();
  const f = g.files && g.files['financas-casa.json'];
  if (!f) { console.log('Gist sem o arquivo de dados.'); return; }
  const txt = f.truncated ? await (await fetch(f.raw_url)).text() : f.content;
  const S = FC.normalizarEstado(JSON.parse(txt));
  const wa = Object.assign({}, S.config.wa || {});
  // segredos do repositório têm prioridade (telefone e apikey nunca ficam no código)
  if (process.env.WA_FONE) wa.fone = process.env.WA_FONE;
  if (process.env.WA_APIKEY) wa.apikey = process.env.WA_APIKEY;
  if (wa.auto === false) { console.log('Aviso automático desligado no app.'); return; }
  if (!wa.fone || !wa.apikey) { console.log('Telefone ou apikey não configurados no app.'); return; }
  const hoje = new Date(Date.now() - 3 * 3600e3).toISOString().slice(0, 10); // horário de Brasília
  const janela = Number.isFinite(+wa.janela) ? +wa.janela : 3;
  const n = FC.pendencias(S, hoje, janela).length;
  if (!n) { console.log('Nenhuma conta vencida ou vencendo. Sem mensagem hoje.'); return; }
  const texto = FC.textoLembrete(S, hoje, janela);
  const fone = '+' + String(wa.fone).replace(/\D/g, '');
  const url = 'https://api.callmebot.com/whatsapp.php?phone=' + encodeURIComponent(fone) + '&text=' + encodeURIComponent(texto) + '&apikey=' + encodeURIComponent(wa.apikey);
  const resp = await fetch(url);
  const corpo = await resp.text();
  const ok = resp.ok && !/error|invalid|not\s+valid/i.test(corpo);
  console.log((ok ? 'Mensagem enviada' : 'Falha no envio') + ' (' + n + ' conta(s), HTTP ' + resp.status + ').');
  if (!ok) process.exitCode = 1;
})().catch(e => { console.log('Erro: ' + e.message); process.exitCode = 1; });
