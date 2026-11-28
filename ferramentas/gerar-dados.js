// Gera dados.js com o histórico da planilha CIFRADO (AES-GCM 256, chave PBKDF2-SHA256).
// Uso (PowerShell):  $env:FC_SENHA='sua-senha'; node ferramentas/gerar-dados.js "<planilha.csv>"
// O site é público: só o texto cifrado vai para o GitHub. Sem a senha ninguém lê os valores.
const fs = require('fs'), path = require('path');
const { webcrypto } = require('crypto');
const FC = require('../core.js');

(async () => {
  const csv = process.argv[2], senha = process.env.FC_SENHA;
  if (!csv || !senha) { console.error('Uso: FC_SENHA=<senha> node ferramentas/gerar-dados.js <planilha.csv>'); process.exit(1); }
  // aceita o CSV antigo ou o estado completo gerado por importar-planilha.js (.json)
  const S = /\.json$/i.test(csv) ? JSON.parse(fs.readFileSync(csv, 'utf8')) : FC.importarPlanilhaCSV(fs.readFileSync(csv, 'utf8')).estado;
  if (!S.atualizadoEm) S.atualizadoEm = Date.now();
  const r = { meses: FC.chavesMeses(FC.normalizarEstado(S)) };
  const texto = new TextEncoder().encode(JSON.stringify(S));
  const salt = webcrypto.getRandomValues(new Uint8Array(16)), iv = webcrypto.getRandomValues(new Uint8Array(12));
  const iter = 600000;
  const base = await webcrypto.subtle.importKey('raw', new TextEncoder().encode(senha), 'PBKDF2', false, ['deriveKey']);
  const chave = await webcrypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: iter, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt']);
  const ct = new Uint8Array(await webcrypto.subtle.encrypt({ name: 'AES-GCM', iv }, chave, texto));
  const b64 = u => Buffer.from(u).toString('base64');
  // Opcional: chave da sincronização (token só de Gist + ID do Gist), cifrada com a mesma senha
  let sync = null;
  if (process.env.FC_SYNC_TOKEN && process.env.FC_GIST_ID) {
    const iv2 = webcrypto.getRandomValues(new Uint8Array(12));
    const cfg = new TextEncoder().encode(JSON.stringify({ token: process.env.FC_SYNC_TOKEN.trim(), gistId: process.env.FC_GIST_ID.trim() }));
    sync = { iv: b64(iv2), ct: b64(new Uint8Array(await webcrypto.subtle.encrypt({ name: 'AES-GCM', iv: iv2 }, chave, cfg))) };
  }
  const ks = r.meses;
  const resumo = ks.length + ' meses, ' + FC.nomeMesCurto(ks[0]) + ' a ' + FC.nomeMesCurto(ks[ks.length - 1]);
  const js = '/* Histórico da planilha, cifrado (gerado por ferramentas/gerar-dados.js). Não editar. */\n' +
    'window.DADOS_CRIPT = ' + JSON.stringify(Object.assign({ v: 1, resumo, iter, salt: b64(salt), iv: b64(iv), ct: b64(ct) }, sync ? { sync } : {})) + ';\n';
  fs.writeFileSync(path.join(__dirname, '..', 'dados.js'), js);
  console.log('dados.js gerado:', resumo, '-', js.length, 'bytes', sync ? '(com sincronização)' : '(sem sincronização)');
})().catch(e => { console.error(e); process.exit(1); });
