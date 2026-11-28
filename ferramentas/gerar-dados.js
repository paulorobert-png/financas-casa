// Gera dados.js com o histórico da planilha CIFRADO (AES-GCM 256, chave PBKDF2-SHA256).
// Uso (PowerShell):  $env:FC_SENHA='sua-senha'; node ferramentas/gerar-dados.js "<planilha.csv>"
// O site é público: só o texto cifrado vai para o GitHub. Sem a senha ninguém lê os valores.
const fs = require('fs'), path = require('path');
const { webcrypto } = require('crypto');
const FC = require('../core.js');

(async () => {
  const csv = process.argv[2], senha = process.env.FC_SENHA;
  if (!csv || !senha) { console.error('Uso: FC_SENHA=<senha> node ferramentas/gerar-dados.js <planilha.csv>'); process.exit(1); }
  const r = FC.importarPlanilhaCSV(fs.readFileSync(csv, 'utf8'));
  const S = r.estado; S.atualizadoEm = Date.now();
  const texto = new TextEncoder().encode(JSON.stringify(S));
  const salt = webcrypto.getRandomValues(new Uint8Array(16)), iv = webcrypto.getRandomValues(new Uint8Array(12));
  const iter = 600000;
  const base = await webcrypto.subtle.importKey('raw', new TextEncoder().encode(senha), 'PBKDF2', false, ['deriveKey']);
  const chave = await webcrypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: iter, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt']);
  const ct = new Uint8Array(await webcrypto.subtle.encrypt({ name: 'AES-GCM', iv }, chave, texto));
  const b64 = u => Buffer.from(u).toString('base64');
  const ks = r.meses;
  const resumo = ks.length + ' meses, ' + FC.nomeMesCurto(ks[0]) + ' a ' + FC.nomeMesCurto(ks[ks.length - 1]);
  const js = '/* Histórico da planilha, cifrado (gerado por ferramentas/gerar-dados.js). Não editar. */\n' +
    'window.DADOS_CRIPT = ' + JSON.stringify({ v: 1, resumo, iter, salt: b64(salt), iv: b64(iv), ct: b64(ct) }) + ';\n';
  fs.writeFileSync(path.join(__dirname, '..', 'dados.js'), js);
  console.log('dados.js gerado:', resumo, '-', js.length, 'bytes');
})().catch(e => { console.error(e); process.exit(1); });
