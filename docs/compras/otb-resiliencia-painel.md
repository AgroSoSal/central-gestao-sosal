# Continuidade do saldo projetado no painel gerencial

Incidente de 09/12/2026: o cálculo autenticado funcionou às 18:48 UTC, mas às 19:14 UTC a RPC de premissas observadas retornou `57014`. A agenda de vencimentos respondeu; gráfico e cartões perderam somente OTB e saldo. O plano da RPC mostrou uma varredura de despesas de caixa, a maior leitura. O índice parcial cobre os campos lidos; a projeção e a autorização não mudam.

- A página continua exigindo usuário verificado, Master ativo e permissão financeira antes de acessar o resultado. A referência fica segregada por usuário, ambiente e três competências.
- Uma resposta só entra no cache se as três competências e as quatro linhas de cada mês tiverem valores válidos. Erros lançados durante a revalidação não substituem a referência válida. O Next solicita revalidação em segundo plano no primeiro acesso após 60 segundos, enquanto entrega a referência anterior.
- Gráfico, cartões e tabela mostram quando a OTB foi calculada, no fuso de Campo Grande. Com cálculo anterior, o painel identifica a diferença de data entre OTB e vencimentos consultados separadamente.
- Sem referência válida, ou após 48 horas, a OTB fica indisponível (não zero). Nenhum dado antigo vira verba nem autorização. A primeira abertura após a publicação ou virada de horizonte ainda depende de um cálculo bem-sucedido.
- Verificação em produção: medir a RPC após aplicar o índice; abrir o painel com um Master gerencial para confirmar as três competências e a data; conferir `[compras/meu-painel] consulta concluída` e monitorar `projeção indisponível`. Não provocar erros nem mutar pedidos em produção.
