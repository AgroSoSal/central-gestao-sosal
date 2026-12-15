import { DIRECT_REVIEW_PATH } from "./direct-sales-review"
import { BRANCH_REQUESTS_PATH } from "./branch-requests"

export const PURCHASE_REVIEW_QUEUE = "/compras/pedidos-web/revisao"

export const purchasePortals = {
 comprador:{title:"Portal do Comprador",description:"Planejar reposição, negociar, registrar pedidos e acompanhar entregas.",links:[
  ["Meu painel","/compras/portal/comprador","Atalhos para consultar a reposição, montar pedidos e acompanhar entregas."],
  ["Necessidade de compras","/compras/comprador/necessidades","Estoque, giro e sugestões por produto."],
  ["Sugestões da gerência",BRANCH_REQUESTS_PATH,"Acompanhar os produtos solicitados pelas filiais."],
  ["Revisar vendas casadas",DIRECT_REVIEW_PATH,"Conferir operações sob encomenda, sem alterar a reposição."],
  ["Sugestões de transferências","/compras/comprador/transferencias","Reaproveitar excedentes e priorizar necessidades por filial."],
  ["Novo pedido de compra","/compras/novo-pedido","Montar e gravar pedidos."],
  ["Pedidos web","/compras/comprador/pedidos","Consultar pedidos registrados."],
  ["Follow-up de compras","/compras/comprador/entregas","Atualizar previsões, acompanhar recebimentos e fornecedores."]
 ]},
 operador:{title:"Portal do Operador SISCOM",description:"Conferir e lançar pedidos manualmente.",links:[
  ["Fila para revisão e vínculo","/compras/pedidos-web/gerenciar","Conferir autorização e registrar o vínculo após importação SISCOM."],
  ["Histórico de pedidos web","/compras/pedidos-web","Consultar fichas, situações e vínculos."],
  ["Recebimentos / NFs","/compras/recebimentos","Consultar notas de entrada."]
 ]},
 gerencial:{title:"S&OP e Diretoria",description:"Planejar, analisar e tomar decisões.",links:[
  ["Dashboard gerencial","/compras/dashboard","Indicadores consolidados."],
  ["OTB, verba e projeção 12M","/compras/otb","Planejamento e diagnóstico financeiro."],
  ["Plano de estoque","/compras/plano-estoque","Metas de DDE."],
  ["Estoque parado","/compras/estoque-parado","Análise de giro."],
  ["Liquidação por lojas","/compras/liquidacao-lojas","Análise de estoque por loja."],
  ["Liquidação por linhas","/compras/liquidacao-linhas","Análise de estoque por linha."],
  ["Ações de liquidação","/compras/liquidacao-acoes","Registrar planos de ação."],
  ["Gerenciar pedidos","/compras/gerenciar","Decisões operacionais."],
  ["Follow-up de entregas","/compras/follow-up","Atualizar previsões e posicionamentos."],
  ["Despesas de compras","/compras/despesas","Simulação e registro de despesas."],
  ["Previsão de pagamentos","/compras/previsao","Agenda de obrigações."],
  ["Consulta SISCOM","/compras/consulta-siscom","Carteira e recebimentos."],
  ["Atendimento ao fornecedor","/compras/atendimento","Simulações detalhadas."]
 ]},
 administracao:{title:"Administração de Compras",description:"Parametrizar e auditar o motor de cálculo.",links:[
  ["Entradas manuais SISCOM","/compras/entradas-manuais","Manter fontes complementares."],
  ["Premissas de planejamento","/compras/otb/premissas","Versionar parâmetros."],
  ["Parâmetros de produção própria","/compras/producao-propria","Custos técnicos."],
  ["Cobertura da referência","/compras/cobertura","Diagnóstico de fontes."],
  ["Conferência Zacarini","/compras/conferencia-zacarini","Auditoria de aderência."]
 ]}
} as const
export type PurchasePortal=keyof typeof purchasePortals
export function isPurchasePortal(value:string):value is PurchasePortal{
 return Object.prototype.hasOwnProperty.call(purchasePortals,value)
}
export function isBuyerPreviewPath(path:string){
 return path === BRANCH_REQUESTS_PATH || purchasePortals.comprador.links.some(([,href])=>path===href||(href!==BRANCH_REQUESTS_PATH&&href!==DIRECT_REVIEW_PATH&&path.startsWith(href+"/")))
}

export const PURCHASE_ENTRY="/compras/portal/comprador"
export const PURCHASE_ADMIN="/compras/portal/administracao"

export const PURCHASE_MANAGEMENT="/compras/portal/gerencial"


type PurchaseCommandLink=readonly [label:string,href:string,description:string]

export function getPurchaseCommandLinks({reviewAccess,purchaseOnly}:{reviewAccess:boolean;purchaseOnly:boolean}):readonly PurchaseCommandLink[]{
 const buyerLinks=purchasePortals.comprador.links
 if(!reviewAccess||purchaseOnly)return buyerLinks
 return buyerLinks.flatMap<PurchaseCommandLink>(link=>link[1]==="/compras/comprador/pedidos"
  ?[link,["Revisão de pedidos",PURCHASE_REVIEW_QUEUE,"Abrir os pedidos que aguardam revisão"]]
  :[link])
}
