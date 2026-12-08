/** Classificação por efeito persistente, não pela existência de campos de filtro.
 * Rotas e permissões existentes são preservadas. Simulações locais são consultas. */
export const purchaseGroups = [
  { label: "Operacional · lançamentos", description: "Gravam pedidos, decisões ou parâmetros.", links: [
    ["Novo pedido de compra","/compras/novo-pedido"],
    ["Despesas de compras","/compras/despesas"],
    ["Gerenciar pedidos","/compras/gerenciar"],
    ["Follow-up de entregas","/compras/follow-up"],
    ["Revisão e vínculo SISCOM","/compras/pedidos-web/gerenciar"],
    ["Ações de liquidação","/compras/liquidacao-acoes"],
    ["Parâmetros de produção própria","/compras/producao-propria"],
    ["Entradas manuais SISCOM","/compras/entradas-manuais"],
    ["Premissas de planejamento","/compras/otb/premissas"],
  ] },
  { label: "Gerencial · consultas", description: "Consultas, filtros e simulações sem gravação operacional.", links: [
    ["Dashboard","/compras/dashboard"],
    ["Consulta de pedidos SISCOM","/compras"],
    ["Consulta de pedidos web","/compras/pedidos-web"],
    ["Recebimentos / NFs","/compras/recebimentos"],
    ["Consulta de produtos e fornecedores","/compras/atendimento"],
    ["OTB / verba comprador / Projeção 12M","/compras/otb"],
    ["Previsão de pagamentos","/compras/previsao"],
    ["Plano de estoque","/compras/plano-estoque"],
    ["Estoque parado","/compras/estoque-parado"],
    ["Liquidação por lojas","/compras/liquidacao-lojas"],
    ["Liquidação por linhas","/compras/liquidacao-linhas"],
    ["Cobertura da referência","/compras/cobertura"],
    ["Conferência de pedidos","/compras/conferencia-zacarini"],
  ] },
] as const
