# Decisão e abatimento no Novo Pedido de Compras

1. Preservar autenticação, filial e gravação idempotente do comprador. Só a ação de enviar é avaliada; salvar rascunho não consome verba.
2. Fazer a decisão no banco, com o mesmo travamento e registro da reserva Master. Usar só o OTB calculado internamente e vigente para decisão financeira; nunca aceitar saldos do navegador ou transformar fonte ausente em zero.
3. Gravar status e reservar caixa/verba atomicamente; reprovação conhecida não consome saldo, falta de fonte volta à fila Master. Preservar estorno e baixa após vínculo, sem alterar SISCOM.
4. Mostrar ao comprador apenas protocolo/status/motivo. Master mantém a consulta do registro e da reserva, sem conceder ao comprador acesso às cifras de OTB.
5. Testar com dados fictícios: aprovação e saldo subsequente, excesso de verba e caixa, dados faltando, reenvio idempotente, outra filial e compatibilidade sem migração. Não ativar sem validar fonte financeira atual e transação sob concorrência.
