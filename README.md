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
Nenhum dado fica no código. Tudo é salvo no navegador de cada aparelho e, se você ligar a sincronização, num **Gist secreto** da sua conta GitHub. Não suba CSV/JSON com dados para este repositório (o `.gitignore` já bloqueia).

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
