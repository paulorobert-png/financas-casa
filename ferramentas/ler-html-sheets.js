// Lê uma aba exportada do Google Sheets em HTML e devolve as linhas (sem a coluna do número da linha).
// Caixinhas marcadas viram "TRUE" e desmarcadas "FALSE".
function ent(s) {
  return s.replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'")
    .replace(/&#(\d+);/g, (m, n) => String.fromCodePoint(+n)).replace(/&#x([0-9a-f]+);/gi, (m, n) => String.fromCodePoint(parseInt(n, 16)));
}
module.exports = function linhasHtml(html) {
  const out = [];
  const trs = html.match(/<tr[^>]*>[\s\S]*?<\/tr>/g) || [];
  for (const tr of trs) {
    const cels = [];
    const re = /<t([dh])([^>]*)>([\s\S]*?)<\/t\1>/g; let m;
    while ((m = re.exec(tr))) {
      const attr = m[2], inner = m[3];
      let txt;
      if (/#unchecked-checkbox-id/.test(inner)) txt = 'FALSE';
      else if (/#checked-checkbox-id/.test(inner)) txt = 'TRUE';
      else txt = ent(inner.replace(/<br\s*\/?>/gi, ' ').replace(/<[^>]+>/g, '')).replace(/\s+/g, ' ').trim();
      cels.push(txt);
      const cs = (attr.match(/colspan="(\d+)"/) || [])[1];
      if (cs) for (let i = 1; i < +cs; i++) cels.push('');
    }
    out.push(cels.slice(1)); // 1ª célula = número da linha
  }
  return out;
};
