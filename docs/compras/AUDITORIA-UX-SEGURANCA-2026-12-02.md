# Auditoria de qualidade e usabilidade — Compras (02/12/2026)

Referência: auditorias arquivadas da Gestão Zacarini 2.3.7/2.3.8 e auditoria funcional do repositório de 19/11. O XLSX original 2.3.8 não foi localizado na biblioteca nesta revisão. Não declarar paridade de fórmulas atual sem o original.

## Alterações
- Login obrigatório na raiz do workspace com validação de identidade server-side (Supabase Auth). Formulário imediato, sem menu público. Logout no cabeçalho. Autorização Master existente preservada nas páginas e RPCs.
- Navegação lateral por operação, planejamento, giro/liquidação; conferências técnicas recolhidas. Links operacionais preservados.
- Retirado painel de contas/saldos individuais e saldo bancário explícito da carteira do dashboard; rota antiga de detalhes redireciona para OTB; links removidos. Cálculos de planejamento preservados. Não é uma mudança de grants/RLS: o Master existente pode ter acesso às RPCs financeiras. Antes de disponibilizar para compradores não Master, implementar perfis e RPCs agregadas com autorização específica.
- Sem alteração no Supabase, dados de usuários, RPA ou SISCOM.

## Matriz funcional
| Aba de referência | Cobertura atual / pendência |
|---|---|
| Pedidos de Compra | Consulta, decisões, recebimentos, follow-up e previsão; emissão/cancelamento SISCOM não automatizados. |
| Atendimento Fornecedor | Busca, DDE, sugestão, negociação, rateio e rascunho; alçada financeira e gravação oficial pendentes. |
| Painel OTB / OTB | Prévia, previsão ABC, sazonalidade e teste; homologação da projeção 12M necessária. |
| Verba Comprador | Motor existente, sem verba oficial homologada por linha. Validar percentuais da versão exata da planilha. |
| Plano de Estoque | Metas seis meses e DDE observado; revisar responsáveis e aprovação. |
| Produção Própria | Catálogo e parâmetros de rascunho; homologar custos. |
| Estoque Parado / Liquidação | Análise e ações; validar critérios de equivalência, execução e evolução histórica. |
| Projeção 12M / Premissas | Dependência de planejamento; dados bancários individuais não devem aparecer ao comprador. |

## Critérios de aceite
- Sessão anônima vê somente login, inclusive acesso direto; sessão existente continua funcional; logout volta ao login.
- Dashboard sem identificação de contas nem saldos individuais; rota de detalhe redireciona.
- Navegação acessível por teclado e celular, sem perda de filtros essenciais.
- Erros/ausência de dados não equivalem a zero nem autorização financeira.
- Rodar lint, TypeScript, testes unitários e E2E com sessão real; verificar build/deploy antes de afirmar produção.
