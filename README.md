# Controle de Disperdício BBA

Painel para registrar e acompanhar quantidades de perdas de materiais por dia. Os lançamentos são classificados em **Lã de aço**, **Pó de aço** e **Chips de aço**.

## Como usar

1. Extraia os arquivos do projeto para uma pasta fixa e abra `index.html` em um navegador moderno.
2. Em **Registrar perda**, informe data, quantidade, material, setor e motivo. Digite um número inteiro maior que zero e clique em **Salvar registro**.
3. No resumo, abra **Filtrar resultados** para escolher as datas, o setor e o material. **Aplicar filtros** atualiza os indicadores, o gráfico e os lançamentos.
4. Use **Exportar CSV** para baixar o resumo diário filtrado. Cada linha traz a data, uma coluna por material e o total de perdas do dia.

Os atalhos **Registrar**, **Resumo** e **Lançamentos** no cabeçalho levam diretamente a cada seção. Pelo teclado, use `Tab` para percorrer os controles e `Enter` para acionar botões e links.

O painel começa vazio e mostra os últimos sete dias por padrão. Os lançamentos podem ser editados ou excluídos na tabela. O IndexedDB guarda o histórico no perfil do navegador e no endereço usados para abrir o painel. Use o mesmo navegador e o mesmo caminho para voltar aos seus lançamentos.

Para atualizar um painel já usado para contar perdas por material, substitua os arquivos na pasta em que o painel foi instalado e abra `index.html` no mesmo perfil do navegador.

Se o navegador bloquear o armazenamento ao abrir o arquivo diretamente, rode `py -3 -m http.server 8000` dentro da pasta e abra `http://localhost:8000/`. Use `python3` no lugar de `py -3` no macOS e no Linux. Continue acessando pelo mesmo endereço para ver os registros daquele endereço.

## Backup e recuperação

- **Salvar backup** baixa um arquivo JSON com todos os lançamentos, inclusive os que estiverem fora do filtro atual. Guarde uma cópia em uma pasta separada.
- **Restaurar backup** valida o arquivo inteiro e recupera os lançamentos ausentes. Se um lançamento já estiver no painel, a restauração usa a versão que está no painel.

## Como o projeto resolve o problema

- **Consolidação diária.** O total diário é a soma das quantidades registradas. A contagem de registros indica quantos lançamentos entraram nessa soma.
- **Classificação padronizada.** Cada lançamento usa uma das três opções fixas. O painel agrupa as quantidades por material, dia e setor.
- **Uma fonte para o painel e a exportação.** O gráfico, os indicadores e o arquivo CSV usam o mesmo resumo filtrado. Uma correção na quantidade, no material ou na data atualiza os totais.
- **Agrupamento de setores.** Diferenças de maiúsculas e espaços extras são normalizadas. `Estoque` e ` estoque ` entram no mesmo grupo.

## Código e testes

`index.html` e `style.css` definem a tela. `app.js` liga a interface ao IndexedDB. `dados.js` concentra a validação de quantidades, os filtros, a soma diária e a geração do CSV.

Com Node.js disponível, rode os testes na pasta do projeto.

```sh
node --test testes/dados.test.js
```

Para colocar o código no GitHub, envie o conteúdo da pasta extraída para a raiz do repositório. O painel usa HTML, CSS e JavaScript estáticos.
