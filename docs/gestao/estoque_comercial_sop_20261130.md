# Estoque, Comercial e S&OP — 30/11/2026
- Ranking vendedor: agregação por filial e código, visão vendido separada de saída. Novembro: 70 grupos, vendido 9.509.545,29 e saída 11.212.470,60, iguais à soma da MV no escopo linhas 1–4.
- Metas por filial/linha: usa versão existente e função dashboardReference; meta de referência 2.3.7 não homologada. Cassilândia excluída do consolidado das seis lojas. Não transforma dados ausentes em zero.
- ABC: classificação analítica proposta por venda positiva 90d, 80/95%; classe do SKU pelo acumulado anterior. Sem histórico ABC separado de venda zero. Escopo rede agrupa SKU, não soma SKU-filial. Em 30/11 ABC data 28/11; estoque de 30/11. 189 SKUs A, 382 B, 2389 C, 1950 sem histórico e 1571 sem venda positiva. Critério ainda não homologado.
- Excesso/sem giro: RPC de liquidação Zacarini existente, limite 60d, 30 itens por lista. Não altera compras. Excesso rede retornou 30 de 2041.
- Ruptura: candidatos com demanda positiva 90d e saldo não positivo ou SKU ausente no estoque. Não infere saldo zero de ausência. Limite 30. Confirmar sortimento e saldo físico.
- Fora de linha: apenas candidatos com estoque positivo e venda anterior conhecida, sem venda positiva nos últimos 9 meses comerciais completos; cobertura mensal é presença de dados, não atestado de completude. AN tem somente 3 meses no período, não entra. Limite 30.
- S&OP: reutiliza fn_otb_abc_previsao_237, 110 subgrupos retornados, 3 com custos de produção pendentes. Previsão indicativa, rede, data ABC 28/11; não aprova OTB.
- Histórico de estoque: nenhum snapshot histórico identificado; não inventar séries. Necessita fonte histórica ou captura diária autorizada.
- Todas as novas RPCs são somente leitura, exigem Master ativo; EXECUTE negado a anon. Testes positivos SQL com contexto Master. Segurança, build, lint e testes browser ainda precisam homologação; branch preservada, sem deploy oficial.
