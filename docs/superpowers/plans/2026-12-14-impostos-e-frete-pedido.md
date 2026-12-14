# Impostos e custo da transportadora no Novo Pedido

- IPI, ICMS, ICMS-ST e custo de transporte são valores em reais, opcionais, no total do pedido. Vazio é diferente de zero e valores são armazenados como centavos inteiros.
- Preservar os dados no rascunho, no envio e na revisão. A ficha para consulta do SISCOM distingue valores informados do pedido e campos fiscais por item. Não presumir alíquotas, rateio, vencimento ou custo fiscal.
- Não alterar total comercial, previsão de pagamento, reserva, OTB, aprovação manual ou emissão SISCOM. Conferência fiscal e regras de inclusão no total são decisões separadas.
- A migração só estende a validação do cabeçalho nos fluxos de comprador e Master, sem alterar pedidos existentes. Aplicar a migração antes de publicar o formulário.
