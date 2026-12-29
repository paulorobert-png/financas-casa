// Teste "como usuário": passa por todas as telas no PC e no celular procurando o que é ruim de ver ou de usar.
// Estado SINTÉTICO, relógio fixo, GitHub simulado; prints só no TEMP da execução (AIS-FC-14).
const { iniciar } = require('./lib/harness.js');

const INSPECAO = `(function(){
  const out=[]; const W=innerWidth;
  if (document.documentElement.scrollWidth > W + 1) out.push('página rola para o lado (' + document.documentElement.scrollWidth + 'px)');
  const vis = el => { const r = el.getBoundingClientRect(); const cs = getComputedStyle(el); return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none'; };
  const nome = el => (el.className && el.className.baseVal === undefined ? String(el.className).split(' ')[0] : el.tagName) + ' "' + (el.innerText || '').trim().replace(/\\s+/g,' ').slice(0, 40) + '"';
  document.querySelectorAll('#app .valor, #app .nome, #app .kpi b, #app .t-val, #app .t-par b, #app .fatura-total, #app .conf-valor, #app .cartao-tab b, #app .cartao-tab small, #app .data b, #modal .conf-valor, #app .tab td.num').forEach(el => {
    if (vis(el) && el.scrollWidth > el.clientWidth + 2) out.push('texto cortado: ' + nome(el));
  });
  document.querySelectorAll('#app .card, #app .item, #app .kpi, #app .flip, .modal').forEach(el => {
    if (!vis(el)) return; const r = el.getBoundingClientRect();
    if (r.right > W + 1 || r.left < -1) out.push('fora da tela: ' + nome(el));
  });
  if (W <= 720) document.querySelectorAll('#app button, #abas button, .modal button, #fab').forEach(el => {
    if (!vis(el)) return; const r = el.getBoundingClientRect();
    if (r.height < 38 || r.width < 38) out.push('botão pequeno (' + Math.round(r.width) + 'x' + Math.round(r.height) + '): ' + nome(el));
  });
  document.querySelectorAll('#app .valor, #app .kpi b, #app .t-val, #app .tab td.num').forEach(el => {
    if (!vis(el)) return; const c = getComputedStyle(el).color.match(/\\d+/g).map(Number);
    if (c.length >= 3 && (0.299*c[0] + 0.587*c[1] + 0.114*c[2]) > 170) out.push('número claro demais: ' + nome(el));
  });
  if (W <= 720) { const nav = document.getElementById('abas').getBoundingClientRect(); const m = document.getElementById('app'); const pb = parseFloat(getComputedStyle(m).paddingBottom); if (pb < (innerHeight - nav.top) + 40) out.push('fim da página fica atrás da barra (padding ' + pb + ')'); }
  return Array.from(new Set(out)).slice(0, 12);
})()`;

(async function () {
  const H = await iniciar('explorar');
  H.rodar(async function () {
    const { FX, dormir } = H;
    const achados = [];
    const ok = function (c, onde, msg) { if (c) H.oks++; else achados.push(onde + ': ' + msg); };
    const achou = function (onde, o) { achados.push(onde + ': ' + o); };
    H.github.criarComo(FX.SYNC.gistId, JSON.stringify(FX.estadoSintetico()));
    const P = await H.novaPagina({ hoje: '2026-12-08T12:00:00' });
    const ev = P.ev;
    H.ok(await P.entrar(FX.SENHAS.principal), 'entrou com a senha sintética');
    for (const [nomeTela, w, h, mob] of [['PC', 1366, 900, false], ['Celular', 390, 844, true]]) {
      await P.tela(w, h, mob); await dormir(300);
      for (const k of ['2025-03', '2025-12', '2026-11', '2027-06', '2028-10']) {
        for (const tab of ['mes', 'cartoes', 'fin', 'reembolsos', 'aluguel', 'dash', 'historico', 'ajustes']) {
          const t0 = await ev("(function(){ App.cur='" + k + "'; App.tab='" + tab + "'; const t=performance.now(); App.render(); return performance.now()-t; })()");
          await dormir(60);
          const onde = nomeTela + ' · ' + tab + ' · ' + k;
          ok(t0 < 400, onde, 'lento para abrir (' + Math.round(t0) + ' ms)');
          (await ev(INSPECAO)).forEach(function (p) { achou(onde, p); });
        }
      }
      // pagar uma conta no meio da página: a tela fica no mesmo lugar
      await ev("App.cur='2026-12'; App.tab='mes'; App.render(); window.scrollTo(0, 0)"); await dormir(100);
      const alvo = await ev("(function(){ const it=[...document.querySelectorAll('.col-meio .item[data-act=abrirConta]')][4]; window.scrollTo(0, it.getBoundingClientRect().top + scrollY - 300); return Math.round(scrollY); })()"); await dormir(150);
      await ev("[...document.querySelectorAll('.col-meio .item[data-act=abrirConta]')][4].click()"); await dormir(300);
      await ev("document.querySelector('#modal button[type=submit]').click()"); await dormir(400);
      ok(Math.abs((await ev('Math.round(scrollY)')) - alvo) < 30, nomeTela + ' · Mês', 'pagar conta mudou a rolagem');
      await ev("[...document.querySelectorAll('.col-dir .item[data-act=abrirConta]')][0].click()"); await dormir(300);
      await ev("[...document.querySelectorAll('#modal [data-mi]')].find(b=>/Desfazer pagamento/.test(b.textContent)).click()"); await dormir(400);
      ok(Math.abs((await ev('Math.round(scrollY)')) - alvo) < 30, nomeTela + ' · Mês', 'desfazer pagamento mudou a rolagem');
      // parcela do carro com a lista rolada
      await ev("App.tab='fin'; App.render(); window.scrollTo(0, 0)"); await dormir(150);
      const tb = await ev("(function(){ const w=document.querySelector('#app .tabela-wrap'); w.scrollIntoView(); w.scrollTop=900; return [Math.round(w.scrollTop), Math.round(scrollY)]; })()"); await dormir(150);
      const tocarParcela = "(function(){ const w=document.querySelector('#app .tabela-wrap'); const r=w.getBoundingClientRect(); const b=[...w.querySelectorAll('[data-act=pagarParc]')].find(x=>{ const q=x.getBoundingClientRect(); return q.top>r.top && q.bottom<r.bottom; }); b.click(); })()";
      await ev(tocarParcela); await dormir(300);
      await ev("document.querySelector('#modal button[type=submit]').click()"); await dormir(400);
      const tb2 = await ev("[Math.round(document.querySelector('#app .tabela-wrap').scrollTop), Math.round(scrollY)]");
      ok(Math.abs(tb2[0] - tb[0]) < 30 && Math.abs(tb2[1] - tb[1]) < 30, nomeTela + ' · Carro', 'confirmar parcela mudou a rolagem (' + tb + ' → ' + tb2 + ')');
      await ev(tocarParcela); await dormir(300);
      await ev("document.querySelector('#modal button[type=submit]').click()"); await dormir(400);
      // cartões: histórico de faturas → fatura → voltar mantém a lista rolada
      await ev("App.cur='2026-12'; App.tab='cartoes'; App.ui.cartao='cartaobra01'; App.ui.proxAberta=null; App.render(); window.scrollTo(0,0)"); await dormir(150);
      const pos = await ev("(function(){ const p=document.getElementById('proxFatura'); const prev=p.previousElementSibling; return [!!p, p.open, prev && prev.querySelector('h3') ? prev.querySelector('h3').textContent : '']; })()");
      ok(pos[0] && /Por categoria/.test(pos[2]), nomeTela + ' · Cartões', 'Próxima fatura fora do lugar (' + pos[2] + ')');
      ok(mob ? pos[1] === false : pos[1] === true, nomeTela + ' · Cartões', 'Próxima fatura deveria vir ' + (mob ? 'minimizada' : 'aberta'));
      await ev("document.querySelector('[data-act=histFaturas]').click()"); await dormir(300);
      await ev("document.querySelector('#modal .tabela-wrap').scrollTop = 400"); await dormir(100);
      const r1 = await ev("Math.round(document.querySelector('#modal .tabela-wrap').scrollTop)");
      await ev("[...document.querySelectorAll('#modal tr[data-fat]')][12].click()"); await dormir(300);
      await ev("[...document.querySelectorAll('#modal button')].find(b=>/Voltar/.test(b.textContent)).click()"); await dormir(300);
      const r2 = await ev("Math.round(document.querySelector('#modal .tabela-wrap').scrollTop)");
      ok(Math.abs(r1 - r2) < 30, nomeTela + ' · Cartões', 'voltar da fatura perdeu a rolagem (' + r1 + ' → ' + r2 + ')');
      (await ev(INSPECAO)).forEach(function (p) { achou(nomeTela + ' · Histórico de faturas (janela)', p); });
      await ev("App.fecharModal()");
      // lançar no cartão sem perder o lugar
      await ev("window.scrollTo(0, 500)"); await dormir(100);
      const yc = await ev('Math.round(scrollY)');
      if (mob) {
        await ev("document.getElementById('fab').click()"); await dormir(400);
        (await ev(INSPECAO)).forEach(function (p) { achou(nomeTela + ' · Novo gasto (janela)', p); });
        ok(await ev("document.querySelector('#modal').getBoundingClientRect().bottom <= innerHeight + 1"), nomeTela + ' · Novo gasto', 'janela passa da tela');
        await ev("(function(){ const f=document.getElementById('modal'); f.valor.value='7,77'; f.querySelector('button[type=submit]').click(); })()"); await dormir(400);
      } else {
        await ev("(function(){ const f=document.getElementById('formCompra'); f.valor.value='7,77'; f.querySelector('button.pri').click(); })()"); await dormir(400);
      }
      ok(Math.abs((await ev('Math.round(scrollY)')) - yc) < 40, nomeTela + ' · Cartões', 'lançar gasto mudou a rolagem');
      await ev("App.S.compras=App.S.compras.filter(c=>c.valor!==7.77); App.salvar(); App.render()");
      // janelas de confirmação
      await ev("App.cur='2026-12'; App.tab='mes'; App.render()");
      await ev("document.querySelector('.col-meio .item[data-act=abrirConta]').click()"); await dormir(300);
      ok(await ev("(function(){ const m=document.querySelector('#modal').getBoundingClientRect(); return m.bottom <= innerHeight + 1 && m.top >= 0; })()"), nomeTela + ' · Confirmar', 'janela de confirmação sai da tela');
      (await ev(INSPECAO)).forEach(function (p) { achou(nomeTela + ' · Confirmar (janela)', p); });
      await P.print('explorar-confirmar-' + nomeTela.toLowerCase());
      await ev("App.fecharModal()");
      // erros de digitação comuns
      await ev("App.acts.novaConta()"); await dormir(200);
      await ev("(function(){ const f=document.getElementById('modal'); f.nome.value='Teste'; f.valor.value='abc'; f.querySelector('button[type=submit]').click(); })()"); await dormir(200);
      ok(await ev("!document.getElementById('modalFundo').hidden && /inválido/i.test(document.getElementById('toast').textContent)"), nomeTela + ' · Nova conta', 'valor inválido não foi avisado');
      await ev("(function(){ const f=document.getElementById('modal'); f.querySelector('[data-t=parc]').click(); f.valor.value='10'; f.parc.value='3/2'; f.querySelector('button[type=submit]').click(); })()"); await dormir(200);
      ok(await ev("!document.getElementById('modalFundo').hidden"), nomeTela + ' · Nova conta', 'parcela 3/2 foi aceita');
      await ev("App.fecharModal()");
      // Dash: abrir e fechar cada cartão
      await ev("App.tab='dash'; App.cur='2026-11'; App.ui.dashAno='2026'; App.ui.dashMes=''; App.render()"); await dormir(300);
      const ids = await ev("[...document.querySelectorAll('.flip')].map(f=>f.dataset.id)");
      for (const id of ids) {
        await ev('document.querySelector(".flip[data-id=\\"' + id + '\\"]").click()'); await dormir(1100);
        for (let i = 0; i < 15 && !(await ev("(function(){ const c=document.querySelector('.zoom-card'); return !c || c.getBoundingClientRect().width >= innerWidth-40; })()")); i++) await dormir(200);
        const z = await ev("(function(){ const c=document.querySelector('.zoom-card'); if(!c) return 'nao abriu'; const r=c.getBoundingClientRect(); const f=c.querySelector('.face'); const tem=f.querySelector('canvas,table,.vazio'); return (r.width < innerWidth-40 ? 'pequeno ' : '') + (tem ? '' : 'sem gráfico ') + (f.scrollWidth > f.clientWidth+2 ? 'conteúdo maior que a tela' : ''); })()");
        ok(!z.trim(), nomeTela + ' · Dash ' + id, z);
        await ev("App.fecharZoom()"); await dormir(900);
      }
      ok(await ev("!document.querySelector('.zoom-fundo') && getComputedStyle(document.body).overflow !== 'hidden'"), nomeTela + ' · Dash', 'tela travada depois de fechar o cartão');
      await P.print('explorar-dash-' + nomeTela.toLowerCase());
    }
    console.log('verificações OK: ' + H.oks);
    console.log('problemas encontrados: ' + achados.length);
    const agrup = {};
    achados.forEach(function (a) { const p = a.split(': ').slice(1).join(': ').replace(/"[^"]*"/, '"…"'); agrup[p] = (agrup[p] || []).concat(a.split(': ')[0]); });
    Object.keys(agrup).forEach(function (p) { console.log('- ' + p + '  [' + agrup[p].length + 'x: ' + agrup[p].slice(0, 4).join('; ') + (agrup[p].length > 4 ? '; …' : '') + ']'); });
    H.falhas += achados.length;
  });
})();
