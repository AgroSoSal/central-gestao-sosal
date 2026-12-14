import {calculateBuyerBudget238} from "./otb-buyer-budget-238"
import {PURCHASE_BUYER_SHARE} from "./purchase-budget-policy"
import type {OtbMonth} from "./otb-calculation"
import {validarAtendimento,type AtendimentoInput} from "./purchase-attendance-validation"
export type BuyerCommitment={competencia:string;linha:number;valor:number|string}
export type BuyerDecisionReference={month:string;cashCap:number;lines:{line:number;budget:number;committed:number;available:number}[];coverageComplete:boolean;protectedAboveCashCap:boolean;warnings:string[];authorizesPurchases:false}
const cents=(n:number)=>Math.round(n*100)
export function buyerBudgetForMonth238(month:OtbMonth){
 const [year,mon]=month.month.split("-").map(Number)
 const lines=month.lines.map(l=>({line:l.line,availableAfterExcess:l.freeBalance}))
 const subgroups=month.subgroups.map(s=>({line:s.line,name:s.name,kind:s.kind,need:s.need,openingStock:s.openingStock,forecastCost:s.forecastCost}))
 if(month.materialBuyer){
  const m=month.materialBuyer,matching=lines.find(l=>l.line===m.line)
  if(matching)matching.availableAfterExcess+=m.freeBalance
  else lines.push({line:m.line,availableAfterExcess:m.freeBalance})
  subgroups.push({line:m.line,name:m.name,kind:"S",need:m.need,openingStock:m.openingStock,forecastCost:m.forecastCost})
 }
 return calculateBuyerBudget238({month:month.month,cashCap:month.cashCap,daysInMonth:new Date(Date.UTC(year,mon,0)).getUTCDate(),share:PURCHASE_BUYER_SHARE,subgroups,lines})
}
/** Painel OTB G/H/I. "Gravado" é competência do pedido (V/AE/AN),
 * não a agenda por data de pagamento. A fórmula é espelho do Excel,
 * inclusive quando um limite de linha já considerou parte dos gravados.
 * Não use este saldo de exibição para aprovar ou reservar. */
export function workbookBuyerMonthBalance(month:OtbMonth){
 const allocation=buyerBudgetForMonth238(month)
 const recorded=month.lines.reduce((sum,line)=>sum+line.recorded,0)+month.mpRecorded
 const budgetCents=cents(allocation.buyerTotal),recordedCents=cents(recorded)
 if(!Number.isSafeInteger(budgetCents)||!Number.isSafeInteger(recordedCents)||recordedCents<0)throw new Error("Saldo OTB fora da faixa segura.")
 const repeatsRecorded=allocation.lines.some(line=>{
  const mp=month.materialBuyer?.line===line.line
  const lineRecorded=(month.lines.find(row=>row.line===line.line)?.recorded??0)+(mp?month.mpRecorded:0)
  return lineRecorded>0&&line.buyer+0.005<line.afterCashCut&&line.buyer===Math.max(line.protected,Math.max(0,line.availableAfterExcess))
 })
 return {budgetCents,recordedCents,balanceCents:budgetCents-recordedCents,repeatsRecorded,
  review:allocation.protectedAboveCashCap||(month.mpNeed>0&&!month.materialBuyer)}
}

/** Only indicative: never persist an authorization from this result. */
export function buyerDecisionReference(month:OtbMonth,commitments:BuyerCommitment[]|null,coverageComplete:boolean,warnings:string[]=[]):BuyerDecisionReference|null{
 try{
  if(!commitments||commitments.some(x=>x.competencia!==month.month||!Number.isInteger(x.linha)||x.linha<1||x.linha>4||x.valor===null||String(x.valor).trim()===""||!Number.isFinite(Number(x.valor))||Number(x.valor)<0))return null
  const b=buyerBudgetForMonth238(month)
  const lines=b.lines.map(l=>{
   const line=Number(l.line.replace(/^Linha /,"")),committed=commitments.filter(c=>c.linha===line).reduce((sum,c)=>sum+cents(Number(c.valor)),0)/100
   return {line,budget:cents(l.buyer)/100,committed,available:(cents(l.buyer)-cents(committed))/100}
  })
  if(lines.length!==4||new Set(lines.map(l=>l.line)).size!==4||lines.some(l=>!Number.isInteger(l.line)||l.line<1||l.line>4))return null
  return {month:month.month,cashCap:month.cashCap,lines,coverageComplete:coverageComplete&&(month.mpNeed===0||!!month.materialBuyer),protectedAboveCashCap:b.protectedAboveCashCap,warnings:[...warnings],authorizesPurchases:false}
 }catch{return null}
}
export function simulatePurchaseDecision(input:AtendimentoInput,reference:BuyerDecisionReference|null,extraWarnings:string[]=[]){
 const warnings=[...extraWarnings]
 if(!reference)warnings.push("Verba automática ou compromissos indisponíveis.")
 else{
  if(!reference.coverageComplete)warnings.push("Cobertura OTB parcial: resultado não pode fundamentar liberação.")
  if(reference.protectedAboveCashCap)warnings.push("Proteção DDE supera o teto financeiro.")
  warnings.push(...reference.warnings)
 }
 const proposed=input.verbasPorLinha
 const validLines=!!reference&&!!proposed?.length&&new Set(proposed.map(l=>l.linha)).size===proposed.length&&proposed.every(l=>/^[1-4]$/.test(l.linha)&&Number.isFinite(l.valor)&&l.valor>=0)&&proposed.reduce((sum,l)=>sum+cents(l.valor),0)===cents(input.valor)
 if(!validLines)warnings.push("Distribuição do valor do pedido por linha não conciliada.")
 const checks=validarAtendimento({...input,verbasPorLinha:validLines&&proposed&&reference?proposed.map(l=>({...l,saldo:reference.lines.find(r=>String(r.line)===l.linha)?.available??null})):null})
 const state=checks.validacoes.some(c=>c.estado==="erro")?"bloquearia":!checks.podeGravar||warnings.length>0?"analise_pendente":"passaria"
 return {state,checks,warnings:[...new Set(warnings)],authorizesPurchases:false as const}
}
