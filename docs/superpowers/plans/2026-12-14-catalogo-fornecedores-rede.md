# Fornecedores disponíveis em todas as filiais

O Novo Pedido e a validação de gravação passam a usar a mesma fonte de fornecedores da rede, sem mudar o código ou a filial escolhida. O 472 existe no SISCOM sob um único nome e passa a aparecer nas seis filiais. Não há cadastro ou alteração no SISCOM.

Se o mesmo código aparecer sob nomes distintos, não é difundido para outra filial; preserva-se apenas o vínculo local inequívoco. A carteira atual tem prioridade de nome. Códigos sem pedido em aberto também entram pelo histórico RPA do SISCOM, desde que tenham nome inequívoco. A fonte não contém fornecedores que não aparecem em nenhum desses relatórios.

Permissões de filial, revisão manual, compras existentes e verba continuam iguais. Testar num PostgreSQL temporário com `SUPPLIER_TEST_PG_MODULE` e `node tests/compras/fornecedor-catalogo-global-isolado.mjs`. Só aplicar em produção após autorização.
