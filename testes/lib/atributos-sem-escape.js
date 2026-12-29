// Lista (ou corrige com --corrigir) atributos HTML montados com valor de variável sem App.esc (AIS-FC-09).
// Padrão procurado: algum-atributo="' + EXPR + '"  com EXPR que não é App.esc(...), número fixo ou constante segura.
const fs = require('fs'), path = require('path');
const RAIZ = path.resolve(__dirname, '..', '..');
const ARQS = ['app.js', 'cartoes.js', 'outros.js', 'dash.js', 'avisos.js', 'historico.js', 'notas.js', 'reembolsos.js', 'sync.js', 'extrato.js', 'ocr.js'];
const corrigir = process.argv.includes('--corrigir');
const re = /([a-z][a-z0-9-]*)="' \+ ([^']+?) \+ '"/g;
// expressões que só podem ser seguras (números, enums do próprio código, URLs blob criadas aqui)
const SEGURAS = /^(App\.esc\(|App\.fmt\(|Math\.|i$|n$|ix$|pct\b|w\b|ultUrl$|x\[0\]$|t\.cor$|cor$|t\.id$|COR\[|String\(|\+?\w+\.length$|\d)/;
let total = 0;
for (const f of ARQS) {
  const p = path.join(RAIZ, f); let t = fs.readFileSync(p, 'utf8'); let n = 0;
  t = t.replace(re, function (m, attr, expr) {
    const e = expr.trim();
    if (SEGURAS.test(e) || /^(style|width|height|viewBox)$/.test(attr)) return m;
    n++; total++;
    if (!corrigir) console.log(f + ': ' + attr + '="\' + ' + e + ' + \'"');
    return corrigir ? attr + '="\' + App.esc(' + e + ') + \'"' : m;
  });
  if (corrigir && n) { fs.writeFileSync(p, t); console.log(f + ': ' + n + ' corrigido(s)'); }
}
console.log('total: ' + total);
