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
```
node testes/teste-core.js "<planilha.csv>"
node testes/e2e.js "<planilha.csv>"     (usa o Edge headless)
```
