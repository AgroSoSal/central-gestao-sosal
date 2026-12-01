import { googleMetaHorizon, type GoogleMetaRow } from "./google-sales-goals"
import { addPlanMonths, plannedValue, type MonthlyPlan } from "./otb-monthly-plan"
import type { DashboardReferenceRow } from "./dashboard-zacarini-237"

const validMonth=(v:unknown):v is string=>typeof v==="string"&&/^20\d{2}-(0[1-9]|1[0-2])-01$/.test(v)
const amount=(v:unknown):number|null=>{
 if(typeof v!=="number"&&(typeof v!=="string"||!v.trim()))return null
 const n=Number(v)
 return Number.isFinite(n)&&n>=0?n:null
}
type HistoryRow={mes:string;linha:number;visao:"vendido"|"saida";venda_bruta:number;cmv:number}
export type SeasonalSales={month:string;sold:number;delivered:number;cmv:number;lines:{line:number;sold:number;delivered:number;cmv:number}[]}

/** Sazonalidade sem extrapolar crescimento: último mês fechado do mesmo mês do ano.
 * Exige as quatro linhas nas duas visões; não soma vendido com saída.
 * A fonte histórica não representa metas, previsão financeira ou compra autorizada. */
export function seasonalSales(history:unknown,lastClosed:string,target:string):SeasonalSales|null{
 if(!validMonth(lastClosed)||!validMonth(target)||!Array.isArray(history))return null
 const start=addPlanMonths(lastClosed,-23)
 const candidates=[...new Set(history.flatMap(raw=>raw&&typeof raw==="object"&&validMonth(raw.mes)&&raw.mes>=start&&raw.mes<=lastClosed&&raw.mes<target&&raw.mes.slice(5,7)===target.slice(5,7)?[raw.mes as string]:[]))].sort().reverse()
 for(const month of candidates){
  const rows=history.filter(raw=>raw&&typeof raw==="object"&&raw.mes===month)
  if(rows.some(r=>!Number.isInteger(r.linha)||r.linha< -1||r.linha>4||(r.visao!=="vendido"&&r.visao!=="saida")||r.linha===0))continue
  const classified=rows.filter(r=>r.linha>=1)
  if(classified.length!==8)continue
  const parsed:HistoryRow[]=[]
  for(const r of classified){
   const sale=amount(r.venda_bruta),cost=amount(r.cmv),count=amount(r.registros)
   if(sale===null||cost===null||count===null||!Number.isSafeInteger(count)||count<1)break
   parsed.push({mes:month,linha:r.linha,visao:r.visao,venda_bruta:sale,cmv:cost})
  }
  if(parsed.length!==8)continue
  const lines:SeasonalSales["lines"]=[]
  for(let line=1;line<=4;line++){
   const sold=parsed.filter(r=>r.linha===line&&r.visao==="vendido")
   const delivered=parsed.filter(r=>r.linha===line&&r.visao==="saida")
   if(sold.length!==1||delivered.length!==1)break
   lines.push({line,sold:sold[0].venda_bruta,delivered:delivered[0].venda_bruta,cmv:delivered[0].cmv})
  }
  if(lines.length!==4)continue
  return {month,lines,sold:lines.reduce((s,l)=>s+l.sold,0),delivered:lines.reduce((s,l)=>s+l.delivered,0),cmv:lines.reduce((s,l)=>s+l.cmv,0)}
 }
 return null
}
export function buildCommercialScenarios(input:{goals:readonly GoogleMetaRow[];history:unknown;lastClosed:string;start:string;references:readonly DashboardReferenceRow[];plans:readonly MonthlyPlan[]|null}){
 return googleMetaHorizon(input.goals,input.start).map(row=>{
  const seasonal=seasonalSales(input.history,input.lastClosed,row.competencia)
  const planned=input.plans===null?null:amount(plannedValue(input.references,input.plans,"proj_faturamento_plano",row.competencia))
  return {...row,seasonal,planned,authorizesPurchases:false as const}
 })
}
