// Baixa as bibliotecas de terceiros do registro do npm, confere a integridade (sha512 do próprio registro)
// e copia só os arquivos usados para vendor/, com licença e versões documentadas (AIS-FC-01/06).
// Uso: node ferramentas/vendorizar.js [--so-conferir]
const fs = require('fs'), path = require('path'), os = require('os'), crypto = require('crypto'), { execFileSync } = require('child_process');
const RAIZ = path.resolve(__dirname, '..');
const VENDOR = path.join(RAIZ, 'vendor');
const PACOTES = [
  { nome: 'pdfjs-dist', versao: '4.10.38', destino: 'pdfjs', licenca: 'Apache-2.0', arquivos: ['legacy/build/pdf.min.mjs', 'legacy/build/pdf.worker.min.mjs', 'LICENSE'] },
  { nome: 'chart.js', versao: '4.4.1', destino: 'chartjs', licenca: 'MIT', arquivos: ['dist/chart.umd.js', 'LICENSE.md'] },
  { nome: 'tesseract.js', versao: '5.1.1', destino: 'tesseract', licenca: 'Apache-2.0', arquivos: ['dist/tesseract.min.js', 'dist/worker.min.js', 'LICENSE.md'] },
  { nome: 'tesseract.js-core', versao: '5.1.1', destino: 'tesseract-core', licenca: 'Apache-2.0', arquivos: ['tesseract-core-simd-lstm.wasm.js', 'tesseract-core-lstm.wasm.js', 'LICENSE'] },
  { nome: '@tesseract.js-data/por', versao: '1.0.0', destino: 'tessdata', licenca: 'MIT (pacote) / Apache-2.0 (tessdata)', arquivos: ['4.0.0_best_int/por.traineddata.gz', 'LICENSE'] }
];
const soConferir = process.argv.includes('--so-conferir');
const sha256 = function (b) { return crypto.createHash('sha256').update(b).digest('hex'); };

(async function () {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'fc-vendor-'));
  const linhas = [];
  try {
    for (const p of PACOTES) {
      const meta = await (await fetch('https://registry.npmjs.org/' + p.nome.replace('/', '%2F') + '/' + p.versao)).json();
      if (!meta.dist) throw new Error('versão não encontrada: ' + p.nome + '@' + p.versao);
      console.log(p.nome + '@' + p.versao + ' · ' + meta.dist.integrity + ' · licença ' + meta.license);
      if (soConferir) { console.log('  arquivos no pacote: ' + (meta.dist.fileCount || '?')); continue; }
      const tgz = Buffer.from(await (await fetch(meta.dist.tarball)).arrayBuffer());
      const [alg, esperado] = meta.dist.integrity.split('-');
      const obtido = crypto.createHash(alg).update(tgz).digest('base64');
      if (obtido !== esperado) throw new Error('integridade não confere: ' + p.nome);
      const arq = path.join(tmp, p.destino + '.tgz'); fs.writeFileSync(arq, tgz);
      const ext = path.join(tmp, p.destino); fs.mkdirSync(ext);
      execFileSync('tar', ['-xzf', arq, '-C', ext]);
      const dest = path.join(VENDOR, p.destino); fs.mkdirSync(dest, { recursive: true });
      for (const a of p.arquivos) {
        let origem = path.join(ext, 'package', a);
        if (!fs.existsSync(origem) && /^LICENSE/.test(a)) {
          const alt = fs.readdirSync(path.join(ext, 'package')).find(function (f) { return /^licen[cs]e/i.test(f); });
          if (alt) origem = path.join(ext, 'package', alt);
        }
        if (!fs.existsSync(origem) && /^LICENSE/.test(a)) {
          const nota = Buffer.from(p.nome + '@' + p.versao + ': o pacote não traz arquivo de licença.\nLicença declarada no registro do npm: ' + meta.license +
            '.\nOs dados de treino (traineddata) vêm do projeto tesseract-ocr/tessdata, licença Apache-2.0: https://github.com/tesseract-ocr/tessdata\n');
          fs.writeFileSync(path.join(dest, 'LICENCA.txt'), nota);
          linhas.push('| ' + p.nome + ' | ' + p.versao + ' | ' + p.licenca + ' | `vendor/' + p.destino + '/LICENCA.txt` | `' + sha256(nota) + '` |');
          continue;
        }
        if (!fs.existsSync(origem)) throw new Error('arquivo não está no pacote: ' + p.nome + '/' + a);
        const b = fs.readFileSync(origem);
        const nomeFinal = path.basename(a);
        fs.writeFileSync(path.join(dest, nomeFinal), b);
        linhas.push('| ' + p.nome + ' | ' + p.versao + ' | ' + p.licenca + ' | `vendor/' + p.destino + '/' + nomeFinal + '` | `' + sha256(b) + '` |');
      }
      linhas.push('| ' + p.nome + ' | ' + p.versao + ' | integridade npm | `' + meta.dist.tarball + '` | `' + meta.dist.integrity + '` |');
    }
    if (!soConferir) {
      fs.writeFileSync(path.join(VENDOR, 'VERSOES.md'), '# Bibliotecas vendorizadas\n\n' +
        'Baixadas do registro do npm por `ferramentas/vendorizar.js`, com a integridade (sha512) conferida contra o registro.\n' +
        'O app não carrega nenhuma biblioteca de CDN: tudo sai desta pasta, do mesmo endereço do site (AIS-FC-06).\n\n' +
        '| Pacote | Versão | Licença | Arquivo | SHA-256 / integridade |\n|---|---|---|---|---|\n' + linhas.join('\n') + '\n\n' +
        'PDF.js 4.10.38 inclui a correção do CVE-2024-4367 (GHSA-wgrm-67xf-hhpq, corrigido em 4.2.67) e é chamado com `isEvalSupported: false` (AIS-FC-01).\n' +
        'Usa-se o build `legacy` do PDF.js para manter compatibilidade com Safari/iOS mais antigos.\n');
      console.log('vendor/VERSOES.md gravado');
    }
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
})().catch(function (e) { console.error('ERRO ' + e.message); process.exit(1); });
