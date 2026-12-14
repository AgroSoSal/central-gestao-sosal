# OTB: paridade funcional com Zacarini 2.3.14
- Fonte: planilha original; testar com a mesma fotografia e separar insumos em cache de simulação dinâmica.
- Rateio: OTB!R24 usa 90%/10% apesar do rótulo antigo de 85%. Preservar 85% como cenário histórico explícito, não como padrão.
- Consumo em cadeia: a abertura de cada mês incorpora a compra efetivamente liberada pelo mês anterior. Recalcular necessidade de mercadoria e MP após a trava, não assumir todo pedido desejado liberado.
- Mostrar saldo conforme Painel OTB: verba do comprador menos pedido gravado pela competência, com agenda por vencimento em separado e alerta quando o saldo da linha já tiver abatido o mesmo gravado. Esse indicador não autoriza compra nem substitui reserva financeira.
- Evidência: comparar os três meses com a planilha em teste privado; documentar separadamente estimativas, falta de fonte, prazos, fluxo de caixa, as entradas de negócio e a reserva transacional.

## Validação reproduzível
Com a referência original disponível apenas em ambiente autorizado:
`OTB_REFERENCE_XLSX=/caminho/arquivo.xlsx npm test -- src/domains/compras/domain/otb-workbook-2314-replay.test.ts`

O replay não grava dados nem recalcula as consultas do Excel: injeta as mesmas entradas salvas da projeção financeira/ABC e compara 2.577 valores do cálculo (CMV atual/futuro, subgrupos, matéria-prima, caixa recomposto, parcelas, tetos e verba/saldo). A carteira SISCOM e a confirmação da abertura de caixa não são substituídas pelos valores da planilha.

### Limite de liberação
Não certificar orçamento em produção só com o replay. Primeiro, comparar a mesma competência, posição de estoque, títulos, vendas e carteira nas duas fontes. Em especial, verificar se as parcelas de pedidos em aberto já estão no contas a pagar: o modo conservador do ERP pode reservá-las à parte. Nenhum pedido deve ser enviado no teste de paridade.
