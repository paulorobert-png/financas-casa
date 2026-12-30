# Correção de segurança da v24 (AIS-FC-01 a 14)

Branch local `correcao-seguranca-v24`, criada a partir de `main` @ `f911489`. Nada é publicado, enviado ou mesclado sem o OK do roobertt.

## Fase 0 — inventário (29/12/2026)

- `main` = `origin/main` = `f911489cbb385f99a6841a96256efb208f7dad97`, árvore limpa, sem stash.
- `dados.js` SHA-256 `4E97EBFB3593CBF3542B7F3B67860FA3E93439BC2A3D39B5A0F0192B7291E3FD` (fonte e repo iguais). Deve continuar igual.
- 66 screenshots em `Kiro\Pessoal\Financas da Casa\testes\prints`: não são tocados.
- Backup de código = a própria branch (a `main` fica intacta). Nenhum backup de dados, Gist, senha ou token.
- Todas as edições acontecem no repo (`C:\Users\roobertt\Automacoes\financas-casa`, fora do OneDrive). A pasta-fonte do OneDrive não é alterada. Se aprovado, a cópia de volta é um passo separado.

## Plano por lote

| Lote | Achados | Arquivos | Risco principal |
|---|---|---|---|
| 1 | 13, 14, 10 | `Automacoes\testar-*.ps1`, `testes\*` (fixtures, e2e, explorar, ciclo, núcleo), `.gitignore` | e2e reescrito com dados sintéticos pode perder cobertura; mitigação: manter as mesmas checagens, com valores esperados vindos da fixture |
| 2 | 01, 06 | `vendor\` (Chart.js, PDF.js, Tesseract.js + licenças), `extrato.js`, `ocr.js`, `index.html` (CSP), `sw.js` | quebrar OCR, Dash ou PDF; mitigação: testes de PDF sintético, Dash e OCR no navegador |
| 3 | 02, 03 | `sync.js`, `app.js` | perda de dados na sincronização; mitigação: revisão remota + fila local + tela de conflito, testes de 2 aparelhos e relógio |
| 4 | 04 | `outros.js`, `sync.js`, `notas.js`, `app.js` | apagar algo além do local; mitigação: só `localStorage`/Cache Storage do próprio site, nunca chamada à API |
| 5 | 05, 07, 08, 09 | `sw.js`, `notas.js`, `reembolsos.js`, `app.js`, `core.js`, `avisos.js` + desenho da cifra do Gist (sem migrar) | IDs/escape mudarem o render; mitigação: e2e completo + teste de string maliciosa |
| 6 | 10, 11, 12 | `index.html`, `app.js`, `cartoes.js`, `dash.js`, `styles.css`, `.github\workflows\*` | mudar o visual; mitigação: explorar (visual) + checagem de teclado |

Os testes rodam contra um GitHub simulado dentro do navegador (interceptação por CDP). Qualquer pedido para fora de `127.0.0.1` que não seja o simulador é bloqueado e conta como falha.

## Resultado (29/12/2026) — pronto para reauditoria, sem commit

### Por achado
| Achado | O que mudou | Onde |
|---|---|---|
| AIS-FC-01 | PDF.js 4.10.38 (corrige CVE-2024-4367), `isEvalSupported:false`, `enableXfa:false`, limite de 20 MB | `extrato.js`, `vendor/pdfjs/` |
| AIS-FC-02 | Revisão = versão do próprio GitHub (`history[0].version`), não o relógio. Fila durável (`cfg.pendente`), tela de conflito com as 2 versões, cópia de recuperação. Gravação simultânea detectada depois do PATCH (a API não tem gravação condicional) | `sync.js` |
| AIS-FC-03 | Sem envio no `pagehide`. Ao esconder a aba: envio normal com checagem de revisão. Sem rede: fila + novas tentativas 5 s/15 s/60 s/300 s | `sync.js` |
| AIS-FC-04 | **Recurso removido em V29-01 (ver abaixo).** Antes: "Apagar dados deste aparelho" limpava só `financasCasa.*`, sessionStorage, caches, IndexedDB e chaves da memória. Nenhum pedido ao GitHub. Texto: "remove deste aparelho; não apaga o Gist" | `outros.js`, `app.js` |
| AIS-FC-05 (parcial) | Telefone/apikey do WhatsApp não vão ao Gist. Reembolsos **e o histórico deles** vão cifrados (AES-GCM, chave das notas) no bloco `reembolsosCifrado`. O resto do estado continua em texto no Gist secreto: cifra completa só planejada (abaixo) | `sync.js`, `core.js`, `app.js`, `reembolsos.js` |
| AIS-FC-06 | Chart.js, PDF.js e Tesseract.js vendorizados (sha512 do npm conferido, `vendor/VERSOES.md`). CSP sem `unsafe-eval` e sem script de fora | `index.html`, `vendor/`, `ferramentas/vendorizar.js` |
| AIS-FC-07 | Service worker com lista fechada de arquivos do app; nada de fora, nada com query além de `?v=`; versões antigas do cache apagadas | `sw.js`, `iniciar.js` |
| AIS-FC-08 | Anexos: compensação se o upload falha no meio, órfãos guardados e limpos depois, "remoção pendente" até o DELETE confirmar | `notas.js`, `reembolsos.js` |
| AIS-FC-09 | `FC.sanearEstado` no backup importado e na leitura do Gist (IDs, meses, MIME/URL de anexos, cores, limites). Todos os atributos HTML com `App.esc` (inclui classes de cor e `data-id` do Dash/Aluguel achados pelo teste) | `core.js`, `app.js`, `cartoes.js`, `dash.js`, `outros.js` e demais telas |
| AIS-FC-10 | Workflow `testes.yml` separado: suíte completa em push/PR, `contents: read`, sem secrets, timeout | `.github/workflows/testes.yml` |
| AIS-FC-11 | Itens clicáveis com `role=button`, Tab, Enter/Espaço. Janela `role=dialog` + `aria-modal`, foco preso e devolvido. Cartão do Dash idem. `:focus-visible` | `app.js`, `dash.js`, `index.html`, `styles.css` |
| AIS-FC-12 | Actions fixadas por SHA, `contents: read`, `persist-credentials:false`, `timeout-minutes: 5`; passo com `actions: write` removido | `.github/workflows/lembrete-whatsapp.yml` |
| AIS-FC-13 | Senhas, telefone, apikey e ID do Gist tirados dos lançadores em `Automacoes\` (fora do repo). `montar`/`configurar` pedem cada segredo com Read-Host + "GRAVAR". `teste-dois-aparelhos.js` (criava Gist real) desativado. `testes/teste-core.js` (lia o CSV real) removido e trocado por CSV sintético no `teste-nucleo`. `teste-ciclo.js` (regra da v14) não está no repo; a suíte nova cobre o ciclo; a cópia do OneDrive não foi tocada | `Automacoes\*.ps1`, `testes/` |
| AIS-FC-14 | Fixture sintética, GitHub simulado, prints só em `%TEMP%` (apagados no fim), código de saída 0/1, hash do `dados.js` antes/depois, testes versionados | `testes/` |

### Testes (última execução `todos`)
sintaxe 45 · núcleo 28 · avisos 6 · segurança 34 · sincronização 45 · senhas 34 · e2e 120 · exploração 134 (v26) — **0 falhas**, `FINAL: OK`, `dados.js` igual.

### Limitações
- A API de Gist não tem gravação condicional: uma gravação simultânea só é detectada depois de gravar (as duas versões ficam guardadas e a tela de conflito abre).
- Publicar a v25 muda o formato no Gist na primeira sincronização (tira fone/apikey, cifra reembolsos e o histórico deles). Isso é uma migração parcial e precisa de aprovação.
- Aparelhos v24 e v25 misturados: o v24 não entende `reembolsosCifrado`. Atualizar todos juntos.
- Cada aparelho guarda o próprio fone/apikey; o robô do WhatsApp usa os secrets do repositório.
- `lancar.js` (financas-kiro) grava JSON aberto e não conhece o formato novo.
- O resto do estado ainda está em texto no Gist secreto.
- **As versões antigas do Gist continuam no histórico dele** (30 versões em 29/12), com reembolsos, telefone e apikey em texto. Quem tem o ID ainda lê essas versões. Só some com um Gist novo (ID novo) na migração completa, apagando o antigo depois.

### Antes de publicar (29/12/2026)
- Backup do Gist real: `%USERPROFILE%\Automacoes\financas-backups\gist-2026-12-29184319-015248c5.dpapi` (DPAPI, só este usuário abre), 342.568 bytes, SHA-256 conferido ao abrir; versão `015248c5` no histórico para voltar.
- Saneamento da v25 aplicado ao backup, só em memória: nenhum campo perdido depois de corrigir `parcelas[].total` e `pagasAntes: 0` (`financas-kiro\conferir-campos.js`).
- Formato v25 simulado no backup: 8 dos 189 registros do histórico vão para o bloco cifrado (inclui os antigos, sem `r:1`, reconhecidos pelo texto); 0 de 2 nomes de reembolso e nenhum telefone/apikey sobram no texto aberto (`financas-kiro\conferir-formato-v25.js`).
- Robô do WhatsApp usa os secrets `WA_FONE`/`WA_APIKEY` do repositório: não depende do telefone no Gist. `lancar.js` mantém `reembolsosCifrado` intacto ao gravar.
- PWA não testado em celular real; PDF.js não testado com PDFs reais de banco.

### Gist cifrado (formato 2, v29, 29/12/2026)
Decisões do roobertt: Muse deixa de ler pelo ID (recebe `lancar.ps1 exportar` quando precisar); robô abre com o secret `FC_CHAVE`; Gist antigo apagado no fim.
- **Formato:** 1ª linha `financas-casa cifrado v2`, depois `{ v: 2, notasCfg, dados: AES-GCM(chave das notas, estado do formato 1) }`. Não é JSON puro: app v28 ou anterior falha ao ler e não grava por cima. `notasCfg` vai aberto porque é o que deixa as senhas abrirem a chave (PBKDF2 600 mil).
- **O formato segue o Gist:** Gist antigo continua formato 1; o Gist novo é sempre formato 2.
- **Ajustes → 🔐 Cifrar o Gist** (aparelho principal, senha principal + visualização): sincroniza, cria um Gist NOVO só com o texto cifrado (sem histórico antigo), lê de volta sem token e confere igual, gera o `dados.js` com o ID novo. Cancelar apaga o Gist novo. "Já salvei" passa este aparelho para o novo e troca o conteúdo do antigo pelo aviso `financas-casa mudou de lugar`.
- **Outros aparelhos:** ao ler o aviso (ou 404 depois de apagado) → faixa "Os dados mudaram de lugar" → senha → `dados.js` mais novo → Gist novo; a fila continua (com fila, conflito; sem fila, só baixa). Visualização usa a senha de visualização. Sem a chave guardada → faixa "Os dados estão cifrados: digite a senha".
- **Robô:** `ferramentas/lembrete-whatsapp.js` abre o formato 2 com `FC_CHAVE`; `FC_SIMULAR=1` não manda. Sem a chave ou com o aviso de mudança, falha sem mandar nada.
- **Kiro:** `financas-kiro\configurar-gist-cifrado.ps1` (senha oculta → `sync.dat` + `chave-notas.dat` com DPAPI e cola os secrets `FC_CHAVE`/`GIST_ID`), `lancar.js` lê e grava o formato 2, `apagar-gist-antigo.ps1 [-Apagar]` confere, faz backup da última versão com dados e só então apaga.
- Testes: `teste-migracao.js` (39), `teste-avisos.js` (14).

### Plano de migração reversível — cifrar o Gist inteiro (substituído pela seção acima)
1. Backup verificável: baixar a versão atual do Gist, guardar o arquivo cifrado localmente com SHA-256 e anotar o ID da versão no histórico do Gist (permite voltar).
2. App com leitura dupla: entende o formato atual e o envelope `{ v: 2, iv, ct }` (AES-GCM com a chave das notas). Publicar e esperar todos os aparelhos atualizarem. Ainda grava no formato atual.
3. Robô e `lancar.js` passam a ler/gravar o envelope (chave via secret / DPAPI).
4. Virada: uma flag faz o app gravar o envelope. Testes sintéticos de 2 aparelhos, leitura (visualização) e robô antes.
5. Volta: restaurar a versão anotada no passo 1 e desligar a flag.

### Rotação de senhas e token (ferramenta na v26, `senhas.js`)
Ajustes → **Trocar senhas** (só no modo principal). Tudo no aparelho, as senhas não saem dele:
1. Confere a senha atual no `dados.js`, abre o histórico e a sincronização, e confere o token novo (opcional) lendo o Gist.
2. Reembrulha a chave das notas (mesmo salt, mesma chave, `notasCfg.em` com a data) com as senhas novas e confere abrindo de volta. Notas fiscais e reembolsos cifrados continuam abrindo; nada é recifrado.
3. Gera o `dados.js` novo (mesmo formato do `gerar-dados.js`, PBKDF2 600 mil) e confere: as novas abrem, as antigas não. Não precisa da planilha CSV.
4. "⬇ Baixar dados.js" e, só depois, "Já salvei": troca a chave das notas no estado (vai ao Gist) e este aparelho passa a usar as senhas/token novos.
5. Publicar o `dados.js` novo no repositório. Atualizar o `sync.dat` do Kiro com `financas-kiro\recuperar-chave.ps1` (pede a senha nova oculta).
6. Revogar o token antigo no GitHub. Aparelho com token antigo recebe 401 → faixa "A senha do app mudou" → senha nova → busca o `dados.js` novo, religa e mantém a fila (com conflito se o GitHub mudou). Num conflito, a chave das notas mais nova nunca volta para a antiga.
7. Os secrets do repositório (`GIST_ID`, `WA_FONE`, `WA_APIKEY`) não mudam.
Teste: `teste-senhas.js` (34 verificações, 2 aparelhos + 3 aparelhos novos, token revogado).

### Confirmação
`dados.js` (SHA-256 `4E97EB…E3FD`), o Gist real, a `main` e a publicação não foram alterados. Nada foi commitado.
## V29-01 — limpeza ampla da origem (30/12/2026, branch `correcao-v29-01`, sem commit)
Decisão do roobertt: **remover** o recurso "Apagar dados deste aparelho", sem botão substituto.
- `outros.js`: saiu o card "Apagar deste aparelho", `App.acts.apagarTudo` e `App.apagarLocal` (que apagava todos os caches e IndexedDB da origem `paulorobert-png.github.io`).
- Código morto ligado a ela: `Sync.esquecer` (`sync.js`) e as checagens da flag `App.apagando` (`app.js`, `notas.js`, `sync.js`). Comportamento normal igual.
- `sw.js`: o `activate` apaga só caches com prefixo `financas-casa-` diferentes da versão atual. Caches de outros apps da mesma origem ficam; IndexedDB não é tocado.
- Testes: `teste-seguranca.js` troca o bloco antigo por 8 verificações (Ajustes sem botão/texto; sem `apagarTudo`/`apagarLocal`/`Sync.esquecer`; `data-act="apagarTudo"` injetado não faz nada; `outro-app-cache` sobrevive à atualização do SW com conteúdo; `financas-casa-v1-antigo` removido e `financas-casa-v29` mantido; `outro-app-db` intacto após recarregar). `teste-sintaxe.js`: checagens estáticas do `activate` e de ausência de limpeza ampla no app.
- Para limpar o aparelho, se precisar: configurações do navegador → dados do site.