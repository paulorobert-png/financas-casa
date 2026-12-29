// Teste ponta a ponta no navegador com o estado SINTÉTICO (testes/fixtures), relógio fixo em 08/12/2026
// e GitHub simulado. Não usa dados reais, senha real nem rede externa. Prints só no TEMP da execução.
const { iniciar } = require('./lib/harness.js');
const FC = require('../core.js');

function pdfSintetico(linhas, fonte) {
  let st = 'BT /F1 ' + (fonte || 8) + ' Tf\n';
  linhas.forEach(function (l) { l[1].forEach(function (c) { st += '1 0 0 1 ' + c[0] + ' ' + l[0] + ' Tm (' + c[1].replace(/[\\()]/g, function (m) { return '\\' + m; }) + ') Tj\n'; }); });
  st += 'ET';
  const objs = ['<< /Type /Catalog /Pages 2 0 R >>', '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
    '<< /Length ' + Buffer.byteLength(st, 'latin1') + ' >>\nstream\n' + st + '\nendstream', '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>'];
  let pdf = '%PDF-1.4\n'; const offs = [];
  objs.forEach(function (o, i) { offs.push(Buffer.byteLength(pdf, 'latin1')); pdf += (i + 1) + ' 0 obj\n' + o + '\nendobj\n'; });
  const xr = Buffer.byteLength(pdf, 'latin1');
  pdf += 'xref\n0 ' + (objs.length + 1) + '\n0000000000 65535 f \n' + offs.map(function (o) { return String(o).padStart(10, '0') + ' 00000 n \n'; }).join('') +
    'trailer\n<< /Size ' + (objs.length + 1) + ' /Root 1 0 R >>\nstartxref\n' + xr + '\n%%EOF';
  return Buffer.from(pdf, 'latin1').toString('base64');
}
const digitos = function (s) { return String(s).replace(/\D/g, ''); };

(async function () {
  const H = await iniciar('e2e');
  H.rodar(async function () {
    const { FX, ok, dormir } = H;
    const F0 = FX.estadoSintetico();
    H.github.criarComo(FX.SYNC.gistId, JSON.stringify(F0));
    const P = await H.novaPagina({ hoje: '2026-12-08T12:00:00' });
    const ev = P.ev, print = P.print;
    await P.ir();
    ok(await P.esperar("!!document.getElementById('formCofre')", 15000), 'tela de senha do histórico');
    ok(await ev("window.DADOS_CRIPT && window.DADOS_CRIPT.resumo") === FX.MARCA, 'o app recebeu o dados.js sintético, não o real');
    await ev("(function(){ const f=document.getElementById('formCofre'); f.senha.value='errada'; f.requestSubmit(); })()"); await dormir(1500);
    ok(await ev("App.S === null"), 'senha errada não abre');
    ok(await P.entrar(FX.SENHAS.principal), 'senha sintética abre o histórico');
    await P.esperar("/sincronizado|Conectado|baixados/i.test(Sync.msg)", 10000);

    ok(await ev("App.cur") === '2026-12', 'abre no mês atual (' + await ev("App.cur") + ')');
    const v = await ev("(function(){ const g=(k,n)=>App.S.meses[k].contas.find(c=>FC.rotuloConta(App.S,k,c).startsWith(n)); return [g('2026-01','Cartão PDA').venc, g('2026-11','Nubank').venc, g('2026-08','Luz').venc, g('2026-01','Conta Celular').venc]; })()");
    ok(v.join() === '2026-02-03,2026-12-13,2026-09-10,2026-02-10', 'vencimentos: ' + v.join());
    ok(await ev("App.S.meses['2026-03'].notas[0]") === 'Lembrete de teste', 'lembrete de março');
    const pagasNov = await ev("App.S.meses['2026-11'].contas.filter(c=>c.pago).map(c=>FC.rotuloConta(App.S,'2026-11',c)).join()");
    ok(/Amazon/.test(pagasNov) && /Emprestimo/.test(pagasNov) && /CARRO 26\/48/.test(pagasNov), 'nov/2026 pagas: ' + pagasNov);
    ok(await ev("Object.keys(App.S.meses).length") === 25, 'histórico: 25 meses');
    ok(await ev("App.S.compras.filter(c=>c.soMes).length") > 300, 'gastos anotados na planilha importados');
    ok(await ev("!!document.querySelector('#syncBadge.ok')"), 'senha ligou a sincronização (GitHub simulado)');
    await print('00-mes-pc');
    const pendTxt = await ev("FC.pendencias(App.S, App.hojeISO(), 3).map(x=>x.nivel+':'+x.nome).join()");
    ok(!!pendTxt && await ev("document.getElementById('sinoN').hidden") === false, 'sino mostra pendências (' + pendTxt + ')');
    ok(await ev("!!document.querySelector('.faixa-alerta')"), 'faixa de alerta no topo do Mês');
    await ev("(function(){ const p=FC.pendencias(App.S, App.hojeISO(), 3)[0]; App.cur=p.k; App.render(); })()"); await dormir(150);
    ok(await ev("!!document.querySelector('.col-meio .item.u1, .col-meio .item.u2, .col-meio .item.u3, .col-meio .item.u4, .col-meio .item.u5, .col-meio .item.atraso')"), 'conta perto do vencimento fica avermelhada');
    await ev("App.acts.avisos()"); await dormir(300);
    ok(await ev("document.getElementById('btnWa').href.startsWith('https://wa.me/') && document.getElementById('btnWa').href.includes('?text=')"), 'painel de avisos com botão do WhatsApp');
    await ev("App.fecharModal()");
    await ev("(function(){ const m=App.S.meses['2026-12']; const base=new Date(App.hojeISO()+'T12:00'); const cs=m.contas.filter(c=>FC.valorConta(App.S,'2026-12',c)>0); [-2,0,1,3,5,7].forEach((d,i)=>{ const x=new Date(base); x.setDate(x.getDate()+d); cs[i].venc=x.toISOString().slice(0,10); }); App.cur='2026-12'; App.render(); })()");
    ok(await ev("['atraso','u5','u4','u3','u2','u1'].every(c=>document.querySelector('.col-meio .item.'+c))"), 'escala de cor: vencida, hoje, amanhã, 3, 5 e 7 dias');
    // cartões
    await ev("App.tab='cartoes'; App.ui.cartao='cartaobra01'; App.render()");
    ok(await ev("[...document.querySelectorAll('.item')].some(e=>e.innerText.includes('CURSO TESTE') && e.innerText.includes('5/12'))"), 'gastos da planilha aparecem como lançamentos (CURSO TESTE 5/12)');
    ok(await ev("!document.querySelector('#app tr[data-fat]') && !!document.querySelector('[data-act=histFaturas]')"), 'histórico de faturas atrás de um botão');
    await ev("document.querySelector('[data-act=histFaturas]').click()"); await dormir(300);
    ok(await ev("document.querySelectorAll('#modal tr[data-fat]').length") >= 24, 'janela com todas as faturas (' + await ev("document.querySelectorAll('#modal tr[data-fat]').length") + ')');
    await ev("App.fecharModal(); App.ui.cartao='cartaoamz01'; App.render(); document.querySelector('[data-act=histFaturas]').click()"); await dormir(300);
    await ev("document.querySelector('#modal tr[data-fat=\"2026-10\"]').click()"); await dormir(300);
    ok(await ev("document.querySelector('#modal h2').textContent.includes('Outubro 2026') && document.querySelector('#modal').textContent.includes('SEGURO TESTE')"), 'tocar na fatura abre os gastos do mês');
    await ev("App.fecharModal()");
    ok(await ev("[...document.querySelectorAll('.card h3')].some(h=>h.textContent.startsWith('Próxima fatura'))"), 'card da próxima fatura');
    // atalhos Gastando × Pagando (v24: o mês escolhido vale em todas as abas)
    ok(await ev("[...document.querySelectorAll('.ciclo-cartao [data-act=irMes]')].map(b=>b.dataset.k).join()") === '2026-12,2026-11', 'atalhos Gastando (dez) e Pagando (nov)');
    await ev("document.querySelector('.ciclo-cartao [data-k=\"2026-11\"]').click()"); await dormir(200);
    await ev("document.querySelector('#abas [data-tab=\"mes\"]').click()"); await dormir(200);
    ok(await ev("App.cur") === '2026-11', 'Pagando leva a nov/26 e o Mês continua em nov/26');
    await ev("App.tab='mes'; App.cur='2026-12'; App.render()");
    const sobraDez = FC.totaisMes(F0, '2026-12').sobra;
    ok(digitos(await ev("document.querySelector('.kpi.sob b').textContent")) === digitos(FC.brl(sobraDez)), 'sobra de dez/2026 igual ao núcleo (' + FC.brl(sobraDez) + ')');
    await print('01-mes-dez-pc');

    // jan/2027: parcelas avançaram
    await ev("App.cur='2027-01'; App.render()");
    ok(await ev("document.getElementById('mesTitulo').textContent") === 'Janeiro 2027', 'navegou para Janeiro 2027');
    const nomes = await ev("[...document.querySelectorAll('.item .nome')].map(e=>e.textContent)");
    ok(nomes.includes('Tablet 3/3'), 'parcela Tablet avançou para 3/3');
    ok(nomes.includes('CARRO 28/48'), 'CARRO em 28/48 (cronograma)');
    ok(nomes.includes('Emprestimo 13/24'), 'Emprestimo em 13/24');
    await ev("document.querySelector('.item[data-act=abrirConta] .btn-pagar').click()"); await dormir(200);
    ok(await ev("App.mes().contas.filter(c=>c.pago).length") === 1, 'conta paga foi para Pagas');
    ok(await ev("document.querySelector('.col-dir .cont').textContent") === '1', 'card Pagas mostra 1');

    // lançamentos no cartão
    await ev("App.tab='cartoes'; App.ui.cartao='cartaoamz01'; App.render()");
    async function lancar(desc, valor, parc, fixa, cat) {
      await ev('(function(){ App.ui.cat=' + JSON.stringify(cat) + '; App.render(); const f=document.getElementById("formCompra"); f.desc.value=' + JSON.stringify(desc) + '; f.valor.value=' + JSON.stringify(valor) + '; f.parc.value=' + JSON.stringify(parc) + '; f.fixa.checked=' + fixa + '; f.querySelector("button.pri").click(); })()');
      await dormir(150);
    }
    await lancar('Loovi Seguros', '189,90', '', true, 'SEGURO');
    await lancar('TV Sala', '250,00', '1/5', false, 'CASA');
    await lancar('Mercado Extra', '432,15', '', false, 'MERCADO');
    await lancar('Drogasil', '58,30', '', false, 'FARMÁCIA');
    await lancar('', '25,00', '', false, 'COMIDA');
    ok(await ev("App.S.compras.some(c=>c.desc==='COMIDA' && c.valor===25 && c.inicio==='2027-01')"), 'lançamento sem descrição usa a categoria (COMIDA)');
    await ev("(function(){ App.S.compras=App.S.compras.filter(c=>!(c.desc==='COMIDA' && c.valor===25 && c.inicio==='2027-01')); App.salvar(); App.render(); })()");
    ok(digitos(await ev("document.querySelector('.fatura-total').textContent")) === '103035', 'fatura Amazon jan = 1.030,35 (COMPRA ONLINE 4/4 + 4 novos)');
    await print('02-cartoes-jan-pc');
    await ev("(function(){ const c=App.S.compras.find(x=>x.desc==='TV Sala'); document.querySelector('[data-act=editarCompra][data-id=\"'+c.id+'\"]').click(); })()"); await dormir(300);
    await ev("(function(){ const f=document.getElementById('modal'); f.querySelector('input[name=cor][value=verde]').checked=true; f.querySelector('button[type=submit]').click(); })()"); await dormir(300);
    ok(await ev("App.S.compras.find(x=>x.desc==='TV Sala').cor==='verde' && !!document.querySelector('.item.cor-verde') && App.S.compras.find(x=>x.desc==='TV Sala').valor===250"), 'compra ganha cor sem mudar o resto');
    await ev("(function(){ const c=App.S.compras.find(x=>x.desc==='TV Sala'); document.querySelector('[data-act=editarCompra][data-id=\"'+c.id+'\"]').click(); })()"); await dormir(300);
    await ev("(function(){ const f=document.getElementById('modal'); f.data.value='2027-01-10'; f.querySelector('button[type=submit]').click(); })()"); await dormir(300);
    ok(await ev("(function(){ const c=App.S.compras.find(x=>x.desc==='TV Sala'); const q=document.querySelector('[data-act=editarCompra][data-id=\"'+c.id+'\"] .valor .quando'); return c.data==='2027-01-10' && q && q.textContent==='10/01/27'; })()"), 'compra guarda a data e mostra embaixo do valor');
    const nComp = await ev("App.S.compras.length");
    await ev("(function(){ App.ui.cat='MERCADO'; App.render(); for (let i=0;i<2;i++){ const f=document.getElementById('formCompra'); f.desc.value='Padaria Teste'; f.valor.value='12,34'; f.data.value='2027-01-15'; f.querySelector('button.pri').click(); } })()"); await dormir(300);
    ok(await ev("App.S.compras.length") === nComp + 1 && await ev("App.S.compras.some(c=>c.desc==='Padaria Teste' && c.data==='2027-01-15')"), 'toque duplo no Adicionar grava só 1 vez');
    await ev("App.S.compras=App.S.compras.filter(c=>c.desc!=='Padaria Teste'); App.salvar(); App.render()");
    ok(await ev("(function(){ const f=document.getElementById('formCompra'), r=f.closest('.card').getBoundingClientRect(); return [...f.querySelectorAll('.campo')].every(c=>c.getBoundingClientRect().right <= r.right - 4); })()"), 'campos do Novo lançamento dentro do card');
    await ev("(function(){ App.ui.cat='OUTROS'; App.render(); const f=document.getElementById('formCompra'); f.desc.value='Compra 3x Teste'; f.valor.value='214,58'; f.parc.value='1/3'; f.dividir.checked=true; f.querySelector('button.pri').click(); })()"); await dormir(300);
    const c3 = JSON.parse(await ev("(function(){ const c=App.S.compras.find(x=>x.desc==='Compra 3x Teste'); const el=document.querySelector('[data-act=editarCompra][data-id=\"'+c.id+'\"] .valor'); return JSON.stringify({ total:c.total, p:[1,2,3].map(n=>FC.valorParcela(c,n)), tela: el ? el.firstChild.textContent : '' }); })()"));
    ok(c3.total === 214.58 && c3.p.join('|') === '71.52|71.53|71.53' && /71,52/.test(c3.tela), 'parcelas fecham nos centavos: ' + c3.p.join(' + '));
    await ev("App.S.compras=App.S.compras.filter(c=>c.desc!=='Compra 3x Teste'); App.salvar(); App.render()");
    const nD = await ev("App.S.compras.length");
    await ev("(function(){ App.ui.cat='MERCADO'; App.render(); const f=document.getElementById('formCompra'); f.desc.value='Mercado Repetido'; f.valor.value='432,15'; f.querySelector('button.pri').click(); })()"); await dormir(400);
    const avisoD = await ev("!document.getElementById('modalFundo').hidden ? document.getElementById('modal').textContent : ''");
    ok(/Já tem "Mercado Extra"/.test(avisoD) && /Lançar mesmo assim/.test(avisoD) && await ev("App.S.compras.length") === nD, 'valor repetido pergunta antes de lançar');
    await ev("[...document.querySelectorAll('#modal [data-mi]')].find(b=>b.textContent==='Cancelar').click()"); await dormir(200);
    ok(await ev("App.S.compras.length") === nD, 'Cancelar no aviso não grava');
    await ev("(function(){ const f=document.getElementById('formCompra'); f.desc.value='Mercado Repetido 2'; f.valor.value='432,15'; f.querySelector('button.pri').click(); })()"); await dormir(400);
    await ev("document.querySelector('#modal button[type=submit]').click()"); await dormir(300);
    ok(await ev("App.S.compras.length") === nD + 1, '"Lançar mesmo assim" grava');
    await ev("App.S.compras=App.S.compras.filter(c=>!/^Mercado Repetido/.test(c.desc)); App.salvar(); App.render()");

    // conferir com o extrato (itens sintéticos)
    ok(await ev("!!document.querySelector('[data-act=conferirPdf]')"), 'botão "Conferir com o PDF do banco"');
    await ev("App.extrato.mostrar({ itens: [ {data:'2026-10-06',desc:'COMPRA ONLINE LOJA',valor:100,n:4,t:4}, {data:'2027-01-03',desc:'TV SALA LOJA',valor:250,n:1,t:5}, {data:'2027-01-04',desc:'MERCADO LOJA',valor:432.15}, {data:'2027-01-02',desc:'SEGURO LOJA',valor:189.9}, {data:'2027-01-09',desc:'PADARIA NOVA',valor:10} ], pagamentos: [{desc:'PAGAMENTO RECEBIDO',valor:-500}], total: 982.05 }, 'cartaoamz01', '2027-01')"); await dormir(300);
    const cx = JSON.parse(await ev("(function(){ const m=document.getElementById('modal'); return JSON.stringify({ t:[...m.querySelectorAll('.secao-tit')].map(e=>e.textContent), igual: m.querySelector('.conf-batem summary').textContent, sobra: [...m.querySelectorAll('[data-apagar]')].map(b=>b.closest('.item').querySelector('.nome').textContent) }); })()"));
    ok(/Faltam no app \(1\)/.test(cx.t[0]) && /Sobram no app \(1\)/.test(cx.t[1]) && /\(4\)/.test(cx.igual) && cx.sobra[0] === 'Drogasil', 'conferir: 4 iguais, 1 falta, 1 sobra');
    await print('02c-conferir-pc');
    await ev("document.querySelector('#modal [data-lancar]').click()"); await dormir(300);
    ok(await ev("App.S.compras.some(c=>c.desc==='PADARIA NOVA' && c.valor===10 && c.data==='2027-01-09' && c.inicio==='2027-01') && /Faltam no app \\(0\\)/.test(document.querySelector('#modal .secao-tit').textContent)"), 'conferir: "+ Lançar" grava a compra que faltava');
    await ev("App.fecharModal(); App.S.compras=App.S.compras.filter(c=>c.desc!=='PADARIA NOVA'); App.salvar(); App.render()");
    // PDF sintético no layout do extrato, lido pelo pdf.js no navegador
    const b64 = pdfSintetico([[800, [[100, 'Aplicativo Bradesco Cartões']]], [788, [[100, 'Data: 17/12/2026 - 09:25']]], [770, [[20, 'TESTE - AMAZON MASTERCARD PLATINUM'], [420, 'XXXX.0000']]],
      [750, [[20, 'Data'], [60, 'Histórico'], [250, 'Moeda de'], [320, 'US$'], [370, 'Cotação'], [470, 'R$']]], [740, [[250, 'origem'], [370, 'US$']]],
      [725, [[20, '11/12'], [60, 'LOJA TESTE A'], [250, '000 0,00'], [320, '0,00'], [370, 'R$ 0,00'], [480, '5,00']]],
      [700, [[20, '18/11'], [60, 'PAGAMENTO RECEBIDO -'], [250, '000 0,00'], [320, '0,00'], [370, 'R$ 0,00'], [470, '-500,00']]], [690, [[60, 'OBRI']]],
      [675, [[20, '06/10'], [60, 'LOJA TESTE B 3'], [250, '000 0,00'], [320, '0,00'], [370, 'R$ 0,00'], [475, '100,00']]], [665, [[60, '/4']]],
      [650, [[20, '21/08'], [60, 'LOJA TESTE C'], [250, '000 0,00'], [320, '0,00'], [370, 'R$ 0,00'], [475, '150,00']]], [640, [[60, 'SA 4/4']]],
      [620, [[20, '.'], [60, 'Total da Fatura em Real'], [250, '.'], [460, 'R$ 255,00']]]]);
    const lido = JSON.parse(await ev('(async function(){ const bin=atob(' + JSON.stringify(b64) + '); const u=new Uint8Array(bin.length); for(let i=0;i<bin.length;i++) u[i]=bin.charCodeAt(i);' +
      ' const L = await App.extrato.lerLinhas(new File([u], "f.pdf", {type:"application/pdf"})); const r = FC.lerExtrato(L, App.hojeISO());' +
      ' return JSON.stringify({ n: r.itens.length, soma: FC.r2(r.itens.reduce((s,x)=>s+x.valor,0)), total: r.total, pag: r.pagamentos.length, itens: r.itens.map(x=>x.data+" "+x.desc+" "+x.valor+(x.t?" "+x.n+"/"+x.t:"")), amazon: /AMAZON MASTERCARD/i.test(r.cabecalho) }); })()'));
    console.log('    pdf sintético: ' + JSON.stringify(lido));
    ok(lido.n === 3 && lido.soma === 255 && lido.total === 255 && lido.pag === 1 && lido.amazon &&
      lido.itens.join('|') === '2026-12-11 LOJA TESTE A 5|2026-10-06 LOJA TESTE B 100 3/4|2026-08-21 LOJA TESTE C SA 150 4/4', 'PDF lido no app com pdf.js: datas, parcelas, total e pagamento fora');

    // ---------- notas fiscais (rede do anexo simulada na página) ----------
    await ev("(function(){ window.__mem={}; window.__envios=[]; let n=0; const R=App.notas.rede;" +
      " const arqs=id=>Object.fromEntries(Object.keys(__mem[id]).map(k=>[k,{raw_url:'mem://'+id+'/'+k}]));" +
      " R.criar=async(d,f)=>{ const id='g'+(++n); __mem[id]={}; for(const k in f){ __mem[id][k]=f[k].content; __envios.push(f[k].content.length); } return {id, files:arqs(id)}; };" +
      " R.editar=async(id,f)=>{ for(const k in f){ __mem[id][k]=f[k].content; __envios.push(f[k].content.length); } return {id, files:arqs(id)}; };" +
      " R.apagar=async id=>{ if(window.__falharApagar) throw new Error('rede'); delete __mem[id]; };" +
      " R.baixar=async u=>{ const p=u.slice(6).split('/'); if(!__mem[p[0]]) throw new Error('404'); return __mem[p[0]][p[1]]; };" +
      " App.notas.esquecerChave(); App.notasSenha=null; delete App.S.notasCfg; App.tab='mes'; App.cur='2027-01'; App.render(); })()");
    const idConta = await ev("App.mes().contas.find(c=>c.tipo==='conta').id");
    await ev('document.querySelector(".item[data-act=abrirConta][data-id=\\"' + idConta + '\\"]").click()'); await dormir(300);
    ok(await ev("!!document.querySelector('#modal [data-act=notasItem]')"), 'janela da conta tem "📎 Notas fiscais"');
    await ev("document.querySelector('#modal [data-act=notasItem]').click()"); await dormir(300);
    await ev("document.getElementById('notaAnexar').click()"); await dormir(300);
    ok(/Ativar notas fiscais/.test(await ev("document.querySelector('#modal h2').textContent")), '1º anexo pede as duas senhas');
    await ev('(function(){ const f=document.getElementById("modal"); f.sp.value=' + JSON.stringify(FX.SENHAS.principal) + '; f.sl.value="senha errada"; f.querySelector("button[type=submit]").click(); })()');
    await P.esperar("/incorreta/.test((document.getElementById('atvSt')||{}).textContent||'')", 30000);
    ok(/visualização incorreta/.test(await ev("document.getElementById('atvSt').textContent")) && !(await ev("!!App.S.notasCfg")), 'senha de visualização errada não ativa');
    await ev('(function(){ const f=document.getElementById("modal"); f.sl.value=' + JSON.stringify(FX.SENHAS.leitura) + '; f.querySelector("button[type=submit]").click(); })()');
    await P.esperar("!!(App.S.notasCfg && document.getElementById('notaAnexar'))", 45000);
    ok(await ev("!!(App.S.notasCfg && App.S.notasCfg.p && App.S.notasCfg.l)"), 'ativação embrulha a chave com as 2 senhas');
    const env = JSON.parse(await ev('(async function(){ const u=new Uint8Array(12*1024*1024); for(let i=0;i<u.length;i+=65536) crypto.getRandomValues(u.subarray(i,i+65536)); u.set(new TextEncoder().encode("%PDF-1.4 NOTA TESTE"),0);' +
      ' window.__orig=u; const dt=new DataTransfer(); dt.items.add(new File([u],"nota-teste.pdf",{type:"application/pdf"}));' +
      ' const inp=document.getElementById("notaArq"); inp.files=dt.files; inp.dispatchEvent(new Event("change"));' +
      ' for(let i=0;i<160 && !document.querySelector("#modal .nota-linha"); i++) await new Promise(r=>setTimeout(r,250));' +
      ' const c=App.mes().contas.find(x=>x.id===' + JSON.stringify(idConta) + '); const m=(c.notas||[])[0]||{};' +
      ' const t=Object.values(__mem)[0]||{}; const primeira=atob((t["nota-1.txt"]||"").slice(0,64));' +
      ' return JSON.stringify({ n:(c.notas||[]).length, nome:m.nome, partes:(m.partes||[]).length, maior:Math.max(...__envios), claro:primeira.includes("%PDF"), lista:!!document.querySelector("#modal .nota-linha") }); })()'));
    ok(env.n === 1 && env.nome === 'nota-teste.pdf' && env.partes === 4 && env.maior <= 5000000 && !env.claro && env.lista, 'nota de 12 MB cifrada, enviada em 4 partes e listada');
    await ev("App.fecharModal(); App.render()"); await dormir(200);
    ok(await ev('!!document.querySelector(".item[data-id=\\"' + idConta + '\\"] .tag.nota")'), 'conta mostra 📎 1');
    ok(await ev('(async function(){ const c=App.mes().contas.find(x=>x.id===' + JSON.stringify(idConta) + '); const b=await App.notas.baixarBytes(c.notas[0]); if(b.length!==__orig.length) return false; for(let i=0;i<b.length;i+=4099) if(b[i]!==__orig[i]) return false; return true; })()'), 'baixar devolve o arquivo idêntico');
    await ev('document.querySelector(".item[data-id=\\"' + idConta + '\\"] .tag.nota").click()'); await dormir(300);
    await ev("document.querySelector('#modal [data-act=notaBaixar]').click()");
    await P.esperar("!!document.querySelector('#modal a[download]')", 15000);
    ok(await ev("document.querySelector('#modal a[download]').getAttribute('download')") === 'nota-teste.pdf', 'Abrir mostra Baixar com o nome do arquivo');
    await ev("App.fecharModal()");
    ok(await ev('(async function(){ App.notas.esquecerChave(); App.notasSenha=null; if(await App.notas.desembrulhar("errada")) return false; if(!(await App.notas.desembrulhar(' + JSON.stringify(FX.SENHAS.leitura) + '))) return false;' +
      ' const c=App.mes().contas.find(x=>x.id===' + JSON.stringify(idConta) + '); const b=await App.notas.baixarBytes(c.notas[0]); return b.length===__orig.length && b[3]===__orig[3]; })()'), 'senha de visualização abre a nota; senha errada não');
    ok(/máximo 15 MB/.test(await ev('App.notas.enviarArquivo({tipo:"conta",id:' + JSON.stringify(idConta) + ',k:"2027-01"}, new File([new Uint8Array(16*1024*1024)],"grande.pdf",{type:"application/pdf"})).then(()=>"enviou").catch(e=>e.message)')), 'arquivo acima de 15 MB é recusado');
    const idCompra = await ev("App.S.compras.find(c=>c.desc==='TV Sala').id");
    await ev('App.notas.enviarArquivo({tipo:"compra",id:' + JSON.stringify(idCompra) + '}, new File([new TextEncoder().encode("%PDF nota tv")],"nf-tv.pdf",{type:"application/pdf"}))'); await dormir(200);
    await ev("App.tab='cartoes'; App.ui.cartao='cartaoamz01'; App.render()"); await dormir(200);
    ok(await ev('!!document.querySelector("[data-act=editarCompra][data-id=\\"' + idCompra + '\\"] .tag.nota")'), 'compra do cartão mostra 📎');
    // remover com falha de rede: a referência fica, marcada como remoção pendente (AIS-FC-08)
    const gTv = await ev('App.S.compras.find(c=>c.id===' + JSON.stringify(idCompra) + ').notas[0].g');
    await ev('window.__falharApagar=true; document.querySelector("[data-act=editarCompra][data-id=\\"' + idCompra + '\\"] .tag.nota").click()'); await dormir(300);
    await ev("document.querySelector('#modal [data-act=notaRemover]').click()"); await dormir(200);
    await ev("document.querySelector('#modal button[type=submit]').click()"); await dormir(500);
    ok(await ev('(function(){ const n=(App.S.compras.find(c=>c.id===' + JSON.stringify(idCompra) + ').notas||[]); return n.length===1 && !!n[0].removerPendente && !!__mem[' + JSON.stringify(gTv) + ']; })()'), 'remoção com falha de rede mantém a nota como "remoção pendente"');
    await ev("App.fecharModal(); window.__falharApagar=false; App.render()"); await dormir(200);
    await ev('document.querySelector("[data-act=editarCompra][data-id=\\"' + idCompra + '\\"] .tag.nota").click()'); await dormir(300);
    ok(/remoção pendente/i.test(await ev("document.getElementById('modal').textContent")), 'a lista mostra "remoção pendente"');
    await ev("document.querySelector('#modal [data-act=notaRemover]').click()"); await dormir(200);
    await ev("document.querySelector('#modal button[type=submit]').click()"); await dormir(500);
    ok(await ev('!(App.S.compras.find(c=>c.id===' + JSON.stringify(idCompra) + ').notas||[]).length && !__mem[' + JSON.stringify(gTv) + ']'), 'com a rede de volta, remover apaga o Gist e só então tira a nota');
    // upload parcial: se uma parte falhar, o Gist recém-criado é apagado
    ok(await ev('(async function(){ const R=App.notas.rede, ed=R.editar; R.editar=async()=>{ throw new Error("rede"); }; const antes=Object.keys(__mem).length;' +
      ' const u=new Uint8Array(6*1024*1024); const r=await App.notas.enviarArquivo({tipo:"conta",id:' + JSON.stringify(idConta) + ',k:"2027-01"}, new File([u],"parcial.pdf",{type:"application/pdf"})).then(()=>"enviou").catch(e=>e.message);' +
      ' R.editar=ed; const c=App.S.meses["2027-01"].contas.find(x=>x.id===' + JSON.stringify(idConta) + '); return r!=="enviou" && Object.keys(__mem).length===antes && c.notas.length===1; })()'), 'upload parcial que falha apaga o Gist criado e não referencia a nota');
    await ev("App.fecharModal()");

    // ---------- reembolsos ----------
    await ev("App.fecharModal(); App.S.reembolsos=[]; App.tab='reembolsos'; App.cur='2027-01'; App.render()"); await dormir(200);
    ok(await ev("!!document.querySelector('[data-act=novoReemb]') && /Nenhum reembolso/.test(document.getElementById('app').textContent)"), 'aba Reembolsos vazia com + Reembolso');
    const nfs = JSON.parse(await ev("JSON.stringify([" +
      "FC.lerNotaFiscal('NOTA FISCAL DE SERVIÇOS ELETRÔNICA - NFS-e\\nNúmero da Nota Data e Hora de Emissão\\n00000123 05/12/2026 14:32:10\\nNome/Razão Social: CLINICA TESTE LTDA\\nValor Total das Deduções (R$) 0,00 Base de Cálculo (R$) 380,00\\nVALOR TOTAL DO SERVIÇO = R$ 380,00\\nValor Aproximado dos Tributos R$ 51,30', '2026-12-31')," +
      "FC.lerNotaFiscal('RECIBO\\nRecebi de Fulano Teste a quantia de R$ 250,00\\nreferente a consulta\\nCidade Teste, 12/12/2026', '2026-12-31')," +
      "FC.lerNotaFiscal('FARMACIA TESTE\\nSUBTOTAL 120,00\\nDESCONTO 20,00\\nTOTAL R$ 100,00\\nData: 03/12/2026 10:11', '2026-12-31')].map(r => r.valor + ' ' + r.data))"));
    ok(nfs.join('|') === '380 2026-12-05|250 2026-12-12|100 2026-12-03', 'lê valor e data de NFS-e, recibo e cupom');
    const b64n = pdfSintetico([[800, [[60, 'NOTA FISCAL DE SERVIÇOS ELETRÔNICA - NFS-e']]], [780, [[60, 'Número da Nota'], [200, 'Data e Hora de Emissão']]], [768, [[60, '00000123'], [200, '05/12/2026 14:32:10']]],
      [740, [[60, 'Nome/Razão Social: CLINICA TESTE LTDA']]], [720, [[60, 'Valor Total das Deduções (R$)'], [300, '0,00']]], [700, [[60, 'VALOR TOTAL DO SERVIÇO = R$ 380,00']]]], 9);
    await ev("document.querySelector('[data-act=novoReemb]').click()"); await dormir(300);
    await ev('(function(){ const bin=atob(' + JSON.stringify(b64n) + '); const u=new Uint8Array(bin.length); for(let i=0;i<bin.length;i++) u[i]=bin.charCodeAt(i);' +
      ' const dt=new DataTransfer(); dt.items.add(new File([u],"nf.pdf",{type:"application/pdf"})); const inp=document.querySelector("#modal [name=arqNf]"); inp.files=dt.files; inp.dispatchEvent(new Event("change")); })()');
    await P.esperar("/Lido|Não/.test(document.getElementById('nfSt').textContent)", 20000);
    const lidoPdf = JSON.parse(await ev("JSON.stringify({ v: document.getElementById('modal').valor.value, d: document.getElementById('modal').pagoEm.value })"));
    ok(lidoPdf.v === '380,00' && lidoPdf.d === '2026-12-05', 'PDF da nota preenche valor e data');
    await ev("(function(){ window.__ocrOrig=App.ocr.lerTexto; App.ocr.lerTexto=async()=> 'FARMACIA TESTE\\nTOTAL R$ 100,00\\nData: 03/12/2026';" +
      " const f=document.getElementById('modal'); f.valor.value='99,99'; f.valor.dispatchEvent(new Event('input'));" +
      " const dt=new DataTransfer(); dt.items.add(new File([new Uint8Array([137,80,78,71])],'foto.png',{type:'image/png'})); const inp=f.querySelector('[name=arqNf]'); inp.files=dt.files; inp.dispatchEvent(new Event('change')); })()"); await dormir(400);
    ok(await ev("document.getElementById('modal').valor.value==='99,99' && document.getElementById('modal').pagoEm.value==='2026-12-03'"), 'foto da nota: lê a data e não troca o valor digitado');
    await ev("App.ocr.lerTexto=window.__ocrOrig; [...document.querySelectorAll('#modal [data-mi]')].find(b=>b.textContent==='Cancelar').click()"); await dormir(200);
    const anexar = function (sel, nome) { return '(function(){ const dt=new DataTransfer(); dt.items.add(new File([new TextEncoder().encode("%PDF teste ' + nome + '")],"' + nome + '",{type:"application/pdf"})); document.querySelector("#modal ' + sel + '").files=dt.files; })()'; };
    await ev("document.querySelector('[data-act=novoReemb]').click()"); await dormir(300);
    await ev("(function(){ const f=document.getElementById('modal'); f.nome.value='Consulta Teste A'; f.valor.value='400,00'; f.pagoEm.value='2027-01-08'; })()");
    await ev(anexar('[name=arqNf]', 'nf-consulta.pdf'));
    await ev("document.querySelector('#modal button[type=submit]').click()");
    await P.esperar("((App.S.reembolsos[0]||{}).notas||[]).length === 1", 10000);
    const r1 = JSON.parse(await ev("(function(){ const r=App.S.reembolsos[0]; const it=document.querySelector('[data-act=abrirReemb][data-id=\"'+r.id+'\"]'); return JSON.stringify({ k:r.k, valor:r.valor, nf:(r.notas[0]||{}).nome, grupo: it ? it.closest('.lista').previousElementSibling.textContent : '', quando: it ? it.querySelector('.quando').textContent : '' }); })()"));
    ok(r1.k === '2027-01' && r1.valor === 400 && r1.nf === 'nf-consulta.pdf' && /Pago · a solicitar/.test(r1.grupo) && r1.quando === 'pago 08/01/27', 'novo reembolso com nota em "Pago · a solicitar"');
    await ev("document.querySelector('[data-act=abrirReemb]').click()"); await dormir(300);
    ok(await ev("document.querySelectorAll('#modal .reemb-passo').length === 3 && !!document.querySelector('#modal [name=solEm]')"), 'janela do reembolso com 3 etapas');
    await ev("document.getElementById('modal').solEm.value='2027-01-10'");
    await ev(anexar('[name=arqPrint]', 'print-reembolso.pdf'));
    await ev("document.querySelector('#modal button[type=submit]').click()");
    await P.esperar("(App.S.reembolsos[0].comprov||[]).length === 1", 10000);
    ok(await ev("(function(){ const r=App.S.reembolsos[0]; const it=document.querySelector('[data-act=abrirReemb]'); return r.solicitadoEm==='2027-01-10' && /Solicitado · aguardando/.test(it.closest('.lista').previousElementSibling.textContent); })()"), 'solicitar guarda data e print');
    await ev("document.querySelector('[data-act=abrirReemb]').click()"); await dormir(300);
    await ev("(function(){ const f=document.getElementById('modal'); f.querySelector('#segRec [data-t=parcial]').click(); f.valorRec.value='300'; f.recEm.value='2027-01-20'; f.querySelector('button[type=submit]').click(); })()"); await dormir(300);
    const r3 = JSON.parse(await ev("(function(){ const r=App.S.reembolsos[0]; const it=document.querySelector('[data-act=abrirReemb]'); return JSON.stringify({ v:r.valorRecebido, grupo:it.closest('.lista').previousElementSibling.textContent, txt:it.textContent.replace(/\\s+/g,' '), log: App.S.log.slice(-6).map(e=>e.txt).join(' | ') }); })()"));
    ok(r3.v === 300 && /Não reembolsado/.test(r3.grupo) && /faltou R\$\s*100,00/.test(r3.txt), 'parcial: caiu 300 de 400, faltou 100');
    ok(/Reembolso recebido: Consulta Teste A R\$ 300,00 de R\$ 400,00/.test(r3.log), 'histórico registra o recebimento');
    await print('02e-reembolsos-pc');
    await ev("App.leitura=true; App.render(); document.querySelector('[data-act=abrirReemb]').click()"); await dormir(300);
    ok(await ev("!document.querySelector('#modal [name=solEm], #modal [name=recEm]') && !!document.querySelector('#modal [data-act=notasItem]') && ![...document.querySelectorAll('#modal [data-mi]')].some(b=>/Desfazer|Editar/.test(b.textContent))"), 'modo visualização: vê, não edita');
    await ev("App.fecharModal(); App.leitura=false; App.render()");
    // excluir com falha de rede: nada some; depois, com rede, apaga tudo
    await ev("window.__falharApagar=true; [...document.querySelectorAll('[data-act=abrirReemb]')][0].click()"); await dormir(300);
    await ev("[...document.querySelectorAll('#modal [data-mi]')].find(b=>/Editar/.test(b.textContent)).click()"); await dormir(300);
    await ev("[...document.querySelectorAll('#modal [data-mi]')].find(b=>b.textContent==='Excluir').click()"); await dormir(300);
    await ev("document.querySelector('#modal button[type=submit]').click()"); await dormir(600);
    ok(await ev("App.S.reembolsos.length===1 && App.S.reembolsos[0].notas.length===1"), 'excluir reembolso com falha de rede não perde nada');
    await ev("App.fecharModal(); window.__falharApagar=false; [...document.querySelectorAll('[data-act=abrirReemb]')][0].click()"); await dormir(300);
    await ev("[...document.querySelectorAll('#modal [data-mi]')].find(b=>/Editar/.test(b.textContent)).click()"); await dormir(300);
    await ev("[...document.querySelectorAll('#modal [data-mi]')].find(b=>b.textContent==='Excluir').click()"); await dormir(300);
    await ev("document.querySelector('#modal button[type=submit]').click()"); await dormir(600);
    ok(await ev("App.S.reembolsos.length===0 && Object.keys(__mem).length===1"), 'excluir reembolso apaga ele e os anexos (só sobra a nota da conta)');
    ok(await ev("App.S.log.slice(-12).some(e=>/Reembolso excluído: Consulta Teste A/.test(e.txt))"), 'histórico registra a exclusão');
    await ev("App.fecharModal(); App.tab='cartoes'; App.cur='2027-02'; App.ui.cartao='cartaoamz01'; App.render()");
    const fev = await ev("[...document.querySelectorAll('.item')].map(e=>e.innerText.replace(/\\s+/g,' '))");
    ok(fev.some(function (t) { return t.includes('Loovi') && t.includes('fixa'); }), 'Loovi (fixa) aparece em fev');
    ok(fev.some(function (t) { return t.includes('TV Sala') && t.includes('2/5'); }), 'TV Sala virou 2/5 em fev');
    ok(!fev.some(function (t) { return t.includes('Mercado Extra'); }), 'compra à vista não repete em fev');
    await ev("App.cur='2027-06'; App.render()");
    const jun = await ev("[...document.querySelectorAll('.item')].map(e=>e.innerText.replace(/\\s+/g,' '))");
    ok(!jun.some(function (t) { return t.includes('TV Sala'); }) && jun.some(function (t) { return t.includes('Loovi'); }), 'TV Sala some depois da 5/5 e Loovi continua');

    // carro e empréstimo
    await ev("App.tab='fin'; App.render()");
    ok(await ev("document.querySelectorAll('[data-act=pagarParc]').length") === 72, 'carro (48) e empréstimo (24): todas as parcelas');
    ok((await ev("document.getElementById('app').innerText")).includes('3 parcelas antecipadas'), 'carro mostra as 3 antecipadas');
    await ev("document.querySelector('[data-act=pagarParc][data-n=\"27\"]').click()"); await dormir(300);
    ok(await ev("document.querySelector('#modal .conf-pergunta').textContent.includes('pagou')"), 'parcela pede confirmação');
    await ev("document.querySelector('#modal button[type=submit]').click()"); await dormir(300);
    ok(await ev("(function(){ const f=App.S.financiamentos.find(x=>x.id==='fincarro001'); const p=f.parcelas.find(x=>x.n===27); const ct=App.S.meses['2026-12'].contas.find(c=>c.tipo==='fin'&&c.refId===f.id); return p.pago && ct && ct.pago; })()"), 'pagar a 27ª marca também a conta de dez/2026');
    await ev("document.querySelector('[data-act=pagarParc][data-n=\"27\"]').click()"); await dormir(300);
    await ev("document.querySelector('#modal button[type=submit]').click()"); await dormir(300);
    // entradas
    await ev("App.tab='mes'; App.cur='2027-01'; App.render()");
    const ent0 = await ev("App.mes().entradas[0].valor");
    await ev("App.acts.editarEntrada(document.querySelector('[data-act=abrirEntrada]'))"); await dormir(300);
    await ev("(function(){ const f=document.getElementById('modal'); f.valor.value='+ 1000,00'; f.valor.dispatchEvent(new Event('input')); })()"); await dormir(100);
    await ev("(function(){ const f=document.getElementById('modal'); f.propagar.checked=false; f.querySelector('button[type=submit]').click(); })()"); await dormir(300);
    ok(await ev("App.mes().entradas[0].valor") === ent0 + 1000 && await ev("!!App.mes().entradas[0].formula"), 'entrada: "+ 1000,00" soma e guarda a conta');
    await ev("App.acts.editarEntrada(document.querySelector('[data-act=abrirEntrada]'))"); await dormir(300);
    await ev("(function(){ const f=document.getElementById('modal'); f.valor.value=f.valor.value.replace(/\\s*\\+\\s*1000,00\\s*$/, ''); f.propagar.checked=false; f.querySelector('button[type=submit]').click(); })()"); await dormir(300);
    ok(await ev("App.mes().entradas[0].valor") === ent0, 'apagar o "+ 1000,00" volta ao valor inicial');
    await ev("document.querySelector('[data-act=abrirEntrada]').click()"); await dormir(300);
    await ev("document.querySelector('#modal button[type=submit]').click()"); await dormir(300);
    ok(await ev("App.mes().entradas.filter(e=>e.recebido).length===1 && !!document.querySelector('.item.recebido')"), 'entrada marcada como recebida');
    await ev("document.querySelector('.item.recebido [data-act=receber]').click()"); await dormir(300);
    ok(await ev("App.mes().entradas.filter(e=>e.recebido).length===0"), '✓ desfaz o recebimento');

    // gasto por foto (OCR no aparelho, com o leitor vendorizado)
    await ev("App.tab='cartoes'; App.cur='2027-01'; App.ui.cartao='cartaoamz01'; App.ui.cat='COMIDA'; App.render(); App.acts.novoLancamento()"); await dormir(300);
    const ocrRes = await ev('(async function(){ const c=document.createElement("canvas"); c.width=900; c.height=260; const x=c.getContext("2d");' +
      ' x.fillStyle="#fff"; x.fillRect(0,0,900,260); x.fillStyle="#111"; x.font="bold 34px Arial"; x.fillText("Nubank", 30, 60); x.font="30px Arial";' +
      ' x.fillText("Compra no crédito aprovada", 30, 120); x.fillText("Sua compra de R$ 45,90 em DROGASIL foi aprovada.", 30, 180);' +
      ' const blob = await new Promise(r=>c.toBlob(r,"image/png")); const f=document.getElementById("modal");' +
      ' const r = await App.ocr.processar(new File([blob],"print.png",{type:"image/png"}), f);' +
      ' return JSON.stringify({ valor: f.valor.value, desc: f.desc.value, cat: App.ui.cat, cartao: (App.S.cartoes.find(c=>c.id===App.ui.cartao)||{}).nome, st: document.getElementById("lcOcr").textContent }); })()');
    console.log('    leitura: ' + ocrRes);
    const oc = JSON.parse(ocrRes);
    ok(oc.valor === '45,90' && /DROGASIL/.test(oc.desc) && oc.cat === 'FARMÁCIA' && oc.cartao === 'Nubank', 'foto preenche valor, lugar, categoria e cartão');
    await ev("App.fecharModal()");
    await ev("App.tab='aluguel'; App.render()");
    ok(digitos(await ev("document.querySelector('.aluguel-res').textContent")).indexOf('308788') >= 0, 'aluguel sem taxas = 3.087,88');

    // Dash
    await ev("App.tab='dash'; App.ui.dashAno='2026'; App.ui.dashMes=''; App.render()"); await dormir(1200);
    ok(await ev("!!window.Chart"), 'Chart.js (local) carregou');
    ok(await ev("document.querySelectorAll('.flip').length") >= 9, 'dash em cartões');
    ok(await ev("document.querySelectorAll('.flip[data-id^=cat-]').length") >= 6, 'gastos por cartão + o geral');
    await ev("document.querySelector('.flip[data-id=es]').click()"); await dormir(1500);
    ok(await ev("(function(){ const c=document.querySelector('.zoom-card'); return !!document.querySelector('.zoom-fundo.aberto') && c.offsetWidth >= innerWidth - 40 && !!Chart.getChart(document.getElementById('gz')); })()"), 'cartão gira e abre o gráfico em tela cheia');
    ok(await ev("document.querySelectorAll('#zoomLado tbody tr').length") >= 10, 'tabela dos valores ao lado');
    await print('05-dash-zoom-pc');
    await ev("document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape'}))"); await dormir(1000);
    ok(await ev("!document.querySelector('.zoom-fundo')"), 'Esc fecha o cartão');
    await ev("document.querySelector('.flip[data-id=cat-geral]').click()"); await dormir(1500);
    const catAlvo = await ev("document.querySelector('#zoomLado tbody tr td').textContent.trim()");
    await ev("document.querySelector('#zoomLado tbody tr').click()"); await dormir(400);
    const ci = JSON.parse(await ev("(function(){ const m=document.getElementById('modal'), fundo=document.getElementById('modalFundo'); return JSON.stringify({ aberto: !fundo.hidden, frente: +getComputedStyle(fundo).zIndex > +getComputedStyle(document.querySelector('.zoom-fundo')).zIndex, titulo: m.querySelector('h2').textContent, itens: m.querySelectorAll('.cat-lista .item').length }); })()"));
    ok(ci.aberto && ci.frente && ci.titulo.startsWith(catAlvo) && ci.itens > 0, 'tocar na categoria abre os nomes na frente');
    const alvoInfo = JSON.parse(await ev("(function(){ const its=[...document.querySelectorAll('#modal .cat-lista .item')], it=its[its.length-1]; let s=it.previousElementSibling; while(s && !s.classList.contains('secao-tit')) s=s.previousElementSibling; return JSON.stringify({ nome: it.querySelector('.nome').textContent, mes: s.firstChild.textContent.trim(), cartao: (it.querySelector('.tag.blue')||{textContent:''}).textContent.replace('💳','').trim() }); })()"));
    await ev("(function(){ const its=document.querySelectorAll('#modal .cat-lista .item'); its[its.length-1].click(); })()"); await dormir(700);
    const chegou = JSON.parse(await ev("JSON.stringify({ tab: App.tab, mes: FC.nomeMes(App.cur), cartao: (document.querySelector('.cartao-tab.ativo b')||{}).textContent, achado: (document.querySelector('.item.achado .nome')||{}).textContent, modal: !document.getElementById('modalFundo').hidden })"));
    ok(chegou.tab === 'cartoes' && chegou.mes === alvoInfo.mes && chegou.cartao === alvoInfo.cartao && chegou.achado === alvoInfo.nome && !chegou.modal, 'tocar no nome abre o cartão e o mês da compra');
    await ev("App.trocarAba('mes'); App.cur='2026-08'; App.render()"); await dormir(200);
    const meses = [];
    for (const t of ['cartoes', 'reembolsos', 'fin', 'aluguel', 'mes', 'cartoes']) { await ev('document.querySelector("#abas [data-tab=\\"' + t + '\\"]").click()'); await dormir(150); meses.push(await ev('App.cur')); }
    ok(meses.every(function (m) { return m === '2026-08'; }), 'trocar de aba mantém o mês escolhido');
    await ev("App.trocarAba('dash'); App.ui.dashMes='10'; App.render()"); await dormir(800);
    ok(digitos(await ev("document.querySelector('.flip[data-id=sobra] .t-val').textContent")) === digitos(FC.brl(FC.totaisMes(F0, '2026-10').sobra)), 'dash out/2026: sobra igual ao núcleo');
    const log = await ev("App.S.log.map(e=>e.tipo+':'+e.txt)");
    ok(log.some(function (x) { return /^sistema:Histórico da planilha aberto/.test(x); }) && log.some(function (x) { return /^pago:Pagou /.test(x); }), 'histórico: abertura e pagamento');
    ok(log.some(function (x) { return /^cartao:Lançamento em Amazon: Loovi Seguros R\$ 189,90 \(fixa\)/.test(x); }) && log.some(function (x) { return /^cartao:Lançamento em Amazon: TV Sala R\$ 250,00 \(1\/5\)/.test(x); }), 'histórico: fixa e parcelada');
    await ev("App.tab='historico'; App.ui.hAno='2026'; App.render()");
    ok(await ev("document.querySelectorAll('.log-item').length") >= 5, 'aba Histórico lista os registros');
    await ev("App.tab='mes'; App.cur='2027-01'; App.render(); App.acts.novaConta()");
    await ev("(function(){ const f=document.getElementById('modal'); f.querySelector('[data-t=parc]').click(); f.nome.value='Dentista'; f.valor.value='300'; f.dia.value='15'; f.parc.value='1/3'; f.querySelector('button[type=submit]').click(); })()");
    await ev("App.cur='2027-03'; App.render()");
    ok((await ev("[...document.querySelectorAll('.item .nome')].map(e=>e.textContent)")).includes('Dentista 3/3'), 'conta parcelada 3/3 em mar');

    // celular
    await P.tela(390, 844, true);
    await ev("App.tab='mes'; App.cur='2027-01'; App.render()"); await dormir(300);
    const vaza = "[...document.querySelectorAll('.blocos .item')].filter(it=>it.offsetParent).reduce((n,it)=>{ const r=it.getBoundingClientRect(); return n + [...it.querySelectorAll('.tag,.nome,.valor')].filter(e=>e.getBoundingClientRect().right > r.right - 2).length; },0)";
    ok(await ev(vaza) === 0, 'celular 390px: nada vaza dos blocos');
    await P.tela(360, 780, true); await ev("App.render()"); await dormir(300);
    ok(await ev(vaza) === 0, 'celular 360px: nada vaza dos blocos');
    await P.tela(390, 844, true); await ev("App.render()"); await dormir(300);
    ok(await ev("getComputedStyle(document.querySelector('.col-meio .item .btn-pagar')).display === 'none' && getComputedStyle(document.getElementById('fab')).display !== 'none'"), 'celular: sem ✓ na linha e com +');
    await ev("document.querySelector('.col-meio .item[data-act=abrirConta]').click()"); await dormir(400);
    ok(await ev("document.querySelector('#modal').classList.contains('folha-conta') && document.querySelector('#modal .conf-pergunta').textContent.includes('pagou')"), 'celular: tocar na conta pergunta se pagou');
    const antesPagas = await ev("App.mes().contas.filter(c=>c.pago).length");
    const idPaga = await ev("document.querySelector('.col-meio .item[data-act=abrirConta]').dataset.id");
    await ev("(function(){ const f=document.getElementById('modal'); f.pagoEm.value='2027-01-04'; f.querySelector('.pag-bancos [data-banco=Santander]').click(); f.querySelector('button[type=submit]').click(); })()"); await dormir(300);
    const pg = JSON.parse(await ev('(function(){ const c=App.mes().contas.find(x=>x.id===' + JSON.stringify(idPaga) + '); const q=document.querySelector(".col-dir .item[data-id=\\""+c.id+"\\"] .valor .quando"); return JSON.stringify({ n: App.mes().contas.filter(c=>c.pago).length, em: c.pagoEm, banco: c.pagoBanco, txt: q ? q.textContent : "" }); })()'));
    ok(pg.n === antesPagas + 1 && pg.em === '2027-01-04' && pg.banco === 'Santander' && pg.txt === 'pago 04/01 · Santander', 'pagamento guarda data e banco');
    await ev('document.querySelector(".col-dir .item[data-id=\\"' + idPaga + '\\"]").click()'); await dormir(300);
    await ev("[...document.querySelectorAll('#modal [data-mi]')].find(b=>/Desfazer pagamento/.test(b.textContent)).click()"); await dormir(300);
    ok(await ev("App.mes().contas.filter(c=>c.pago).length") === antesPagas, 'celular: desfazer pagamento');
    await ev("document.querySelector('#abas [data-act=mais]').click()"); await dormir(300);
    ok(await ev("document.querySelectorAll('#modal [data-ir]').length") === 4, 'celular: Mais com Reembolsos, Aluguel, Histórico e Ajustes');
    await ev("document.querySelector('#modal [data-ir=historico]').click()"); await dormir(300);
    ok(await ev("App.tab") === 'historico', 'celular: Mais → Histórico');
    await ev("App.tab='cartoes'; App.ui.cartao='cartaonub01'; App.render()"); await dormir(200);
    await ev("document.getElementById('fab').click()"); await dormir(400);
    await ev("(function(){ const f=document.getElementById('modal'); f.valor.value='19,90'; f.querySelector('#lcCats [data-cat=FARMÁCIA]').click(); f.querySelector('button[type=submit]').click(); })()"); await dormir(300);
    ok(await ev("App.S.compras.some(c=>c.desc==='FARMÁCIA' && c.valor===19.9 && c.inicio==='2027-01')"), 'celular: + no cartão lança com valor e categoria');
    for (const t of ['mes', 'cartoes', 'dash', 'fin', 'historico', 'reembolsos', 'ajustes']) {
      await ev("App.tab='" + t + "'; App.render()"); await dormir(250);
      ok(await ev("document.documentElement.scrollWidth <= window.innerWidth + 1"), 'celular sem rolagem horizontal (' + t + ')');
    }
    await print('06-celular');
    // persistência
    await P.cdp('Page.reload'); await P.esperar("!!(window.App && App.S)", 20000);
    ok(await ev("App.S.compras.some(c=>c.desc==='Drogasil') && App.S.compras.some(c=>c.desc==='Loovi Seguros')"), 'dados continuam depois de recarregar');
    ok(H.github.log.some(function (l) { return /^PATCH api\.github\.com\/gists\/gistsintetico0001/.test(l); }), 'alterações foram para o GitHub simulado');
  });
})();
