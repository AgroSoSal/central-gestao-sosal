# Aprovação interna automática no Novo pedido de compra

Escopo confirmado pelo responsável em 09/12/2026: decisão interna no Novo pedido, sem reserva financeira e sem emissão no SISCOM. A OTB é referência indicativa. O servidor aplica as mesmas regras de giro/prazo, vencimentos, caixa e saldo por linha já documentadas (K22–K26). Se qualquer informação essencial faltar, fica em análise. Não tratar ausência como zero. Uma reprovação se baseia em uma divergência demonstrada, não em erro do sistema.

1. Testar o contrato de decisão: aprovação, saldo insuficiente, caixa insuficiente, fonte ausente e condição inválida.
2. Recalcular do lado do servidor com cadastro, CMV, OTB e compromissos atuais. Assinar a decisão junto com o pedido, usuário, data e chave de idempotência. Nunca aceitar decisão nem saldos do navegador.
3. No banco, verificar assinatura e sessão, registrar uma única decisão por chave; só o aprovado gera pedido interno nesta transação. Enviar análise/reprovação à fila comercial sem gerar compromisso interno. Revalidar compromissos antes de aprovar em concorrência. Preservar caminhos de autorização financeira, revisão e SISCOM.
4. Mostrar resultado e motivo no próprio formulário e na consulta de pedidos web, sem valor/limite de verba para compradores. Teste sem gravação usa cenários fictícios no mesmo motor.
5. Verificar com fixtures e build; aplicar SQL e configuração somente depois de aprovação para produção.

## Publicação e verificação

- A alteração de banco está em `docs/compras/gestao_pedido_decisao_interna.sql`. Aplicar somente após aprovação de produção. Usar chave aleatória exclusiva de 32 bytes em hex, armazenada no Vault com nome `sosal_internal_order_hmac` e no ambiente **Production** da Vercel em `SOSAL_INTERNAL_ORDER_HMAC`, sem expor ou versionar o valor. A preparação não exige chave com privilégio geral.
- Validar `EXECUTE` negado para `anon` e ausência de acesso direto de `authenticated` à tabela de decisões. A RPC de registro exige Master, assinatura, validade de dois minutos e total/classificação conciliados.
- Fazer a checagem em Novo pedido usando os dois botões de teste da gestão; o teste não tem caminho de gravação. Não registrar pedidos fictícios na base real. Testes SQL isolados verificam resultado durável e idempotente; a integração com pedidos anteriores continua independente.
- Pedidos consolidados de rede e casos com Web em aberto sem cobertura semanal continuam em análise. Se fontes essenciais estiverem ausentes, não presumir aprovação ou reprovação. A decisão automática não muda o que aparece como liberado para lançar, que continua dependendo do fluxo oficial.
- Em caso de regressão, reverter a aplicação sem apagar a tabela de auditoria nem compromissos que já tenham sido registrados. Nunca alterar o processo de emissão no SISCOM como parte desta entrega.
