# Acesso ao módulo de Compras

## Entrada e atribuição

O login corporativo identifica o funcionário. A autorização vincula o identificador de Auth ao perfil, às filiais e ao estado ativo. A administração escolhe esses valores no convite. Confirmar a conta ativa somente a atribuição previamente autorizada. Revogar o vínculo deve impedir a próxima consulta ou gravação, inclusive com sessão aberta.

O comprador entra em `/compras/portal/comprador`. Para Felipe, a atribuição prevista é **comprador** nas filiais BDS, CG, RIO, CX, PG e AN. Novos convites da equipe usam o mesmo perfil e as filiais escolhidas pela administração. O e-mail identifica o convite. O usuário autenticado e o vínculo ativo determinam a permissão em cada operação.

## Perfis e responsabilidades

| Perfil | Operações |
| --- | --- |
| Consulta | Consultar necessidades, transferências sugeridas, carteira e recebimentos nas filiais atribuídas. |
| Comprador | Consultar a operação, negociar com fornecedores, montar e salvar rascunhos, enviar pedido para análise e atualizar a previsão de entrega. |
| Operador SISCOM | Consultar a operação e vincular ao SISCOM um pedido já aprovado. |
| Gestor de Compras | Operar Compras e aprovar ou devolver pedidos de outro solicitante. |
| Financeiro de Compras | Consultar OTB, caixa, despesas e previsão de pagamentos, e gerir verbas. |
| Administrador de acessos | Convidar, atribuir perfis e filiais e revogar vínculos dentro do escopo delegado. |

Financeiro, operação SISCOM e administração têm atribuições independentes. O custo negociado, a quantidade, o frete e a condição de pagamento fazem parte do pedido e ficam visíveis ao comprador. Saldo de verba, compromissos de caixa e projeções ficam com o Financeiro.

## Telas do comprador

| Tela atual | Permissão aplicada |
| --- | --- |
| `/compras/portal/comprador` | Entrada operacional após o login. |
| `/compras/comprador/necessidades` e `/compras/comprador/transferencias` | Consulta física das filiais autorizadas. |
| `/compras/novo-pedido` | Catálogo, fornecedores, preço negociado, frete, condição, rateio, rascunho e envio. |
| `/compras/comprador/pedidos` | Consulta de pedidos e situação da análise. |
| `/compras/comprador/entregas` | Consulta de recebimentos e atualização da previsão. |

## Integração necessária para ativação

1. Persistir atribuições por usuário, perfil e filial em uma fonte administrada. Preservar os vínculos existentes e a possibilidade de revogação. Vincular os cadastros já ativados no mesmo processo usado para novos compradores.
2. Usar a mesma matriz no menu, na autorização do servidor e no banco. O banco valida a identidade da sessão em cada operação. O navegador nunca escolhe os próprios privilégios.
3. Separar consultas operacionais e projeções financeiras hoje carregadas pela mesma tela. Uma consulta da rede agrega apenas as filiais do usuário. No envio rateado, validar cada filial de destino.
4. Salvar o autor do rascunho, limitar sua edição ao responsável autorizado e enviar uma única vez mesmo em caso de repetição. Registrar autor, data e filial. A decisão de aprovação verifica o estado do pedido e a segregação entre solicitante e aprovador.
5. Validar o fluxo com comprador ativo, pendente e revogado. Conferir também acesso direto por URL, consulta por filial e chamada direta de gravação. O aceite operacional exige que um pedido enviado apareça na fila de análise com seu identificador.

## Estado desta proposta

A matriz em `src/domains/compras/domain/purchase-permissions.ts` representa as permissões propostas. A ativação em produção depende da integração com as atribuições persistidas e com as funções de Compras que hoje exigem Master.
