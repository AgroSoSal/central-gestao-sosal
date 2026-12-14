import {simulatePurchaseDecision,type BuyerDecisionReference} from "./automatic-purchase-preview"
import {selectedDailyCost2314,type AttendanceCashPreview,type AttendanceProjectedCost} from "./attendance-finance-2314"
import {forecastPurchasePayments} from "./purchase-payment-forecast"
import type {AtendimentoCheck} from "./purchase-attendance-validation"

export const internalOrderLabels={APROVADO_INTERNO:"Aprovado internamente",REPROVADO:"Reprovado",EM_ANALISE:"Em análise"} as const
export const internalReasonLabels={
  DADOS_INCOMPLETOS:"Não há dados suficientes para decidir automaticamente.",
  OTB_INDISPONIVEL:"A verba vigente não está disponível para aprovação automática.",
  CAIXA_OU_VERBA_INSUFICIENTE:"O pedido ultrapassa a verba da linha ou o limite de caixa.",
  PRAZO_MENOR_QUE_GIRO:"O prazo de pagamento é menor que o giro previsto.",
  VENCIMENTO_NAO_LIBERADO:"O primeiro vencimento é anterior à data liberada.",
  CAIXA_INSUFICIENTE:"As parcelas superam a projeção de caixa.",
  VERBA_INSUFICIENTE:"O pedido supera o saldo indicativo da linha.",
  COMPROMISSOS_ALTERADOS:"Os compromissos foram atualizados. O pedido exige nova conferência.",
} as const
export type InternalStatus=keyof typeof internalOrderLabels
export type InternalReason=keyof typeof internalReasonLabels
export type InternalItem={produto_codigo:string;quantidade:number;custo_unitario:number;desconto_percentual:number;condicao_pagamento:string;chegada_prevista:string|null}
type DecisionOrder={branch:string;base:string;month:string;items:readonly InternalItem[]}
export type DecisionSources={budget:BuyerDecisionReference|null;cash:AttendanceCashPreview|null;costs:readonly AttendanceProjectedCost[]}
const reasonsByRule:Partial<Record<AtendimentoCheck["celula"],InternalReason>>={
 K22:"PRAZO_MENOR_QUE_GIRO",K23:"VENCIMENTO_NAO_LIBERADO",K24:"CAIXA_INSUFICIENTE",K25:"VERBA_INSUFICIENTE",
}

// Postgres rounds each negotiated item before adding it to the order.
function moneyCents(item:InternalItem){
 const decimal=(n:number)=>{
  const m=String(n).match(/^(\d+)(?:\.(\d+))?$/)
  if(!m)return null
  return [BigInt(m[1]+(m[2]??"")),BigInt(10)**BigInt(m[2]?.length??0)] as const
 }
 const cost=decimal(item.custo_unitario),discount=decimal(item.desconto_percentual)
 if(!cost||!discount)return NaN
 const numerator=BigInt(item.quantidade)*cost[0]*(BigInt(100)*discount[1]-discount[0]),denominator=cost[1]*discount[1]
 return Number((BigInt(2)*numerator+denominator)/(BigInt(2)*denominator))
}

export function evaluateInternalOrder(order:DecisionOrder,{budget,cash,costs}:DecisionSources):{status:InternalStatus;reasons:InternalReason[];total:number|null}{
 const valid=order.items.length>0&&new Set(order.items.map(i=>i.produto_codigo)).size===order.items.length&&order.items.every(i=>
   typeof i.produto_codigo==="string"&&i.produto_codigo.length>0&&Number.isSafeInteger(i.quantidade)&&i.quantidade>0&&
   Number.isFinite(i.custo_unitario)&&i.custo_unitario>0&&Number.isFinite(i.desconto_percentual)&&i.desconto_percentual>=0&&i.desconto_percentual<100)
 const cents=valid?order.items.map(moneyCents):[]
 const totalCents=cents.reduce((a,b)=>a+b,0)
 const total=valid&&Number.isSafeInteger(totalCents)&&totalCents>0?totalCents/100:null
 const review={status:"EM_ANALISE" as const,reasons:["DADOS_INCOMPLETOS" as const],total}
 if(!valid||total===null||!budget?.coverageComplete||budget.month!==order.month||
  budget.lines.some(l=>l.committed>0)||!cash?.firstDueMonth||order.branch==="REDE")return review
 const selected=order.items.map(i=>{
  const match=costs.filter(c=>c.code===i.produto_codigo)
  return {code:i.produto_codigo,group:match.length===1?match[0].group:null}
 })
 const daily=selectedDailyCost2314(selected,costs)
 if(daily===null||selected.some(i=>!i.group||!/^[1-4]\./.test(i.group)))return review
 const terms=order.items[0].condicao_pagamento,arrival=order.items[0].chegada_prevista
 if(typeof terms!=="string"||!arrival||arrival<order.base||!order.items.every(i=>i.condicao_pagamento===terms&&i.chegada_prevista===arrival))return review
 const forecast=forecastPurchasePayments({orderDate:order.base,paymentTerms:terms,pendingQuantity:order.items.reduce((n,i)=>n+i.quantidade,0),
   pendingValue:total,decision:"Aprovado",followUpArrival:arrival,baseDate:order.base})
 if(forecast.status!=="projetado"||forecast.conditionSource!=="fornecida"||!forecast.installments.length||
  forecast.installments.some(p=>p.dueDate>cash.endDate)||!cash.limits.some(l=>l.data<=forecast.installments[0].dueDate))return review
 const byLine=new Map<string,number>()
 selected.forEach((i,idx)=>{const key=i.group![0];byLine.set(key,(byLine.get(key)??0)+cents[idx])})
 const evaluation=simulatePurchaseDecision({tipo:"Mercadoria",valor:total,
  diasPMP:forecast.paymentDays.reduce((a,b)=>a+b,0)/forecast.paymentDays.length,custoDiarioPrevisto:daily,
  primeiroVencimento:forecast.installments.map(p=>p.dueDate).sort()[0],primeiraDataLiberada:cash.firstDueMonth,
  parcelas:forecast.installments.map(p=>({vencimento:p.dueDate,valor:p.amount})),limitesAcumulados:cash.limits,
  verbasPorLinha:[...byLine].map(([linha,valor])=>({linha,valor:valor/100,saldo:null})),quantidadeOrfa:false,itensInvalidos:false,
 },budget)
 if(evaluation.checks.validacoes.some(c=>c.estado==="pendente"))return review
 const reasons=evaluation.checks.validacoes.flatMap(c=>c.estado==="erro"&&reasonsByRule[c.celula]?[reasonsByRule[c.celula]!]:[])
 if(reasons.length)return {status:"REPROVADO",reasons,total}
 return evaluation.state==="passaria"?{status:"APROVADO_INTERNO",reasons:[],total}:review
}
