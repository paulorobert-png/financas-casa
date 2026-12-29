# Finanças Casa

Controle das contas da casa que funciona no PC e no celular (site estático para o GitHub Pages, pode ser instalado como app).

## O que tem
- **Mês**: entradas e contas do mês. O ✓ manda a conta para **Pagas**. No mês seguinte as contas voltam com o mesmo valor (dá para mudar em cada mês).
- **Contas**: "todo mês", "só este mês" ou "parcelada" (1/5 → 2/5 → … sozinho).
- **Cartões**: a fatura é a soma dos lançamentos. Categorias prontas (MERCADO, COMIDA, FARMÁCIA…) e personalizadas. Parcelas avançam sozinhas. **📌 Fixa todo mês** (ex.: Loovi Seguros) entra todo mês até ser removida.
- **Carro/Empréstimo**: parcelas pagas, quanto já foi pago, quanto falta e previsão de quitação.
- **Aluguel**: valor fixo menos as taxas (rateio gás, fundo de reserva, ajuda de custo) e botão para lançar na conta do aluguel.
- **Dash**: filtro por ano e mês, gráficos e tabela das contas.
- **Ajustes**: sincronização PC ↔ celular por Gist secreto, backup JSON, importar a planilha em CSV, categorias, contas que repetem.

## Avisos de vencimento
- As contas em aberto esquentam até o vermelho conforme o vencimento chega (7, 5, 3 dias, amanhã, hoje, vencida).
- Sino no topo com o número de contas vencidas ou vencendo em até 3 dias, faixa de alerta na aba Mês e aviso do navegador (1x por dia).
- **WhatsApp:** botão "Enviar no WhatsApp" no painel do sino. Para mensagem automática todo dia às 8h: em Ajustes, cadastre o número e a apikey do [CallMeBot](https://www.callmebot.com/blog/free-api-whatsapp-messages/), ligue a sincronização e crie o secret `GIST_ID` no repositório (Settings → Secrets → Actions). O robô fica em `.github/workflows/lembrete-whatsapp.yml` e não grava nenhum dado no log.

## Histórico de alterações
Tudo que é lançado, pago, alterado ou removido entra na aba **Histórico** (com data e hora) e nunca é apagado. Dá para filtrar por ano, mês e tipo e exportar para o Excel. O histórico vai junto no backup e na sincronização.

## Seus dados
- O histórico da planilha vai em `dados.js` **cifrado** (AES-GCM 256, chave PBKDF2-SHA256 com 600 mil iterações). Sem a senha ninguém lê os valores. Ela é pedida uma vez em cada aparelho; depois tudo fica salvo no navegador.
- Para gerar de novo (outra planilha ou outra senha): `$env:FC_SENHA='nova-senha'; node ferramentas/gerar-dados.js "<planilha.csv>"`.
- Vencimentos: na planilha as contas do mês M vencem no mês M+1 (janeiro → 03/02). O dia vem da linha "Vencimento"; quando falta, usa o dia mais comum daquela conta.
- Sincronização opcional por **Gist secreto**. Não suba CSV/JSON com dados para este repositório (o `.gitignore` bloqueia).

## Publicar no GitHub Pages
1. Crie um repositório (ex.: `financas-casa`) e envie os arquivos desta pasta (sem a pasta `testes/prints`).
2. Em **Settings → Pages**, escolha *Deploy from a branch*, branch `main`, pasta `/ (root)`.
3. Abra `https://<seu-usuario>.github.io/financas-casa/`.
4. No celular: abra o link e use "Adicionar à tela inicial".

## Testes
Só dados sintéticos (`testes/fixtures/estado-sintetico.js`, senhas de teste) e GitHub simulado: nenhum teste lê a planilha,
o `dados.js` real, senha, token ou Gist de verdade, e qualquer pedido para fora do computador faz o teste falhar.
```
node testes/rodar-testes.js todos        (ou: sintaxe | nucleo | seguranca | sync | e2e | explorar)
```
- Usa o Edge (ou Chrome) headless. Termina com `FINAL: OK` (código 0) ou `FINAL: FALHOU` (código 1).
- Confere que o `dados.js` ficou igual (SHA-256 antes e depois).
- Prints e perfis do navegador ficam em `%TEMP%\financas-casa-testes\<execução>\` e são apagados no fim.
  Para conferir os prints: `$env:FC_MANTER_PRINTS='1'` antes de rodar.
- No GitHub, `.github/workflows/testes.yml` roda a suíte completa a cada push e pull request (sem secrets, só leitura).
