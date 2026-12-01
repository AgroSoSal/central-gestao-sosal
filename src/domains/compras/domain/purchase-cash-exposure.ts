import type {ContractedMonth} from "./otb-bank-readiness"
import type {OtbDeliveryCalendar238} from "./otb-manual-calendar-238"
import {addPlanMonths} from "./otb-monthly-plan"
const amount=(v:unknown):number|null=>{
 if(typeof v!=="number"&&(typeof v!=="string"||!v.trim()))return null
 const n=Number(v);return Number.isFinite(n)&&n>=0&&n<=1e12?Math.round(n*100):null
}
const count=(v:unknown):number|null=>{
 if(typeof v!=="number"&&(typeof v!=="string"||!v.trim()))return null
 const n=Number(v);return Number.isSafeInteger(n)&&n>=0?n:null
}
export function purchaseQuality(raw:unknown){
 if(!Array.isArray(raw)||raw.length!==1||!raw[0]||typeof raw[0]!=="object")return null
 const r=raw[0],items=count(r.itens_pendentes),orders=count(r.pedidos_pendentes),pending=amount(r.valor_pendente),missingGroup=count(r.itens_sem_grupo),missingGroupValue=amount(r.valor_sem_grupo),missingArrival=count(r.itens_sem_previsao),missingTerms=count(r.itens_sem_condicao)
 if(items===null||orders===null||pending===null||missingGroup===null||missingGroupValue===null||missingArrival===null||missingTerms===null||[orders,missingGroup,missingArrival,missingTerms].some(n=>n>items)||missingGroupValue>pending)return null
 if(items>0&&(typeof r.ultima_conciliacao!=="string"||!Number.isFinite(Date.parse(r.ultima_conciliacao))))return null
 return {items,orders,pending:pending/100,missingGroup,missingGroupValue:missingGroupValue/100,missingArrival,missingTerms,updated:r.ultima_conciliacao as string|null}
}
type ExposureRow={month:string;receivable:number;payable:number;orderDue:number;identifiedNet:number;stressNet:number;accumulatedStress:number}
export type PurchaseCashExposure={state:"indisponivel";reason:string;authorizesPurchases:false}|{state:"informativo";rows:ExposureRow[];payableTotal:number;orderDueTotal:number;stressNetTotal:number;authorizesPurchases:false}
const fail=(reason:string):PurchaseCashExposure=>({state:"indisponivel",reason,authorizesPurchases:false})
/** Cenário de pressão: títulos + todas as parcelas previstas, sem dedução de
 * candidatos. Não é saldo bancário, nem teto; pode contar a mesma obrigação
 * duas vezes. A agenda contratada permanece independente e inalterada. */
export function purchaseCashExposure(contracts:readonly ContractedMonth[],calendar:OtbDeliveryCalendar238,base:string):PurchaseCashExposure{
 if(!/^20\d{2}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(base)||!Number.isFinite(Date.parse(base))||new Date(base).toISOString().slice(0,10)!==base)return fail("Data-base inválida.")
 if(calendar.state!=="conectado"||calendar.base!==base||calendar.months.length!==12||contracts.length!==12)return fail("Calendários de títulos e pedidos incompletos.")
 const start=base.slice(0,7)+"-01",load=contracts[0]?.ultima_importacao_pagar
 if(!load||!Number.isFinite(Date.parse(load)))return fail("Carga de fornecedores sem data identificada.")
 let payableTotal=0,orderDueTotal=0,stressTotal=0
 const rows:ExposureRow[]=[]
 for(let i=0;i<12;i++){
  const month=addPlanMonths(start,i),c=contracts[i],d=calendar.months[i]
  if(c.mes!==month||d.month!==month||c.ultima_importacao_pagar!==load)return fail("Competências ou cargas não coincidem.")
  const rec=amount(c.receber_identificado),pay=amount(c.pagar_identificado),due=amount(d.amount)
  if(rec===null||pay===null||due===null)return fail("Valor de parcela ou título inválido.")
  const reported=c.saldo_contratado_identificado
  if((typeof reported!=="number"&&(typeof reported!=="string"||!reported.trim()))||!Number.isFinite(Number(reported))||Math.abs(Math.round(Number(reported)*100)-(rec-pay))>1)return fail("Saldo identificado não confere.")
  payableTotal+=pay;orderDueTotal+=due;stressTotal+=rec-pay-due
  if(![payableTotal,orderDueTotal,stressTotal].every(Number.isSafeInteger))return fail("Total fora do intervalo seguro.")
  rows.push({month,receivable:rec/100,payable:pay/100,orderDue:due/100,identifiedNet:(rec-pay)/100,stressNet:(rec-pay-due)/100,accumulatedStress:stressTotal/100})
 }
 return {state:"informativo",rows,payableTotal:payableTotal/100,orderDueTotal:orderDueTotal/100,stressNetTotal:stressTotal/100,authorizesPurchases:false}
}
