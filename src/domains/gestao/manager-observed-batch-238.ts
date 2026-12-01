import {evaluateManager,weightedMargin,type Reading} from "./manager-remuneration-238"
export type ManagerObservedInput={
 filial:string;annualRevenue:Reading;sales:Reading;margins:Reading[];overrideMargin:Reading;dde:Reading;expenses:Reading;delinquency:Reading;customers:Reading;
 observed?:{sales:Reading[];margin:Reading;dde:Reading;delinquency:Reading;days:Reading;periodDays:Reading;cutoff:string;position:string|null}
}
const finite=(n:Reading|undefined):n is number=>typeof n==="number"&&Number.isFinite(n)
const nonnegative=(n:Reading|undefined):Reading=>finite(n)&&n>=0?n:null
const fraction=(n:Reading|undefined):Reading=>finite(n)&&n>=0&&n<=1?n:null
/** Apuração observada em lote, sem projeção de ritmo e sem fechamento de folha.
 * A ausência de despesas/clientes e posições históricas permanece explícita. */
export function managerObservedBatch(targets:readonly ManagerObservedInput[]){
 return targets.map(t=>{
  const o=t.observed
  const duplicate=targets.filter(x=>x.filial===t.filial).length!==1
  const sales=o?.sales.length===4&&o.sales.every(n=>finite(n)&&n>=0)?o.sales.reduce<number>((a,b)=>a+b!,0):null
  const margin= sales!==null&&sales>0&&o?weightedMargin(o.sales,t.margins,t.overrideMargin):null
  const actuals:Reading[]=duplicate?[null,null,null,null,null,null]:[sales,finite(o?.margin)?o.margin:null,nonnegative(o?.dde),null,fraction(o?.delinquency),null]
  const targetsKpi:Reading[]=[t.sales,margin,t.dde,t.expenses,t.delinquency,t.customers]
  const result=evaluateManager(duplicate?null:nonnegative(t.annualRevenue),targetsKpi,actuals)
  const blockers:string[]=[]
  if(duplicate)blockers.push("Meta duplicada para a filial")
  if(!result.size)blockers.push("Receita anual fechada ausente")
  if(!o||!finite(o.days)||!finite(o.periodDays)||o.periodDays<=0||o.days!==o.periodDays)blockers.push("Período comercial incompleto")
  if(!o?.position)blockers.push("Posição de estoque/carteira da competência indisponível")
  for(const row of result.rows){
   if(row.meta===null||!Number.isFinite(row.meta)||row.meta<=0)blockers.push("Meta: "+row.label)
   if(row.actual===null)blockers.push("Realizado: "+row.label)
  }
  const calculated=result.rows.filter(r=>r.prize!==null).length
  return {filial:t.filial,porte:result.size?.name??null,fixo_ref:result.size?.fixed??null,venda_observada:actuals[0],margem_meta:margin,margem_observada:actuals[1],dde_observado:actuals[2],inadimplencia_observada:actuals[4],kpis_calculaveis:calculated,premio_parcial:calculated>0?result.partial:null,premio_total:null,pendencias:[...new Set(blockers)].join("; "),situacao:duplicate?"Fonte inconsistente":calculated===0?"Sem apuração":"Prévia não homologada",authorizesPayment:false as const,detail:result.rows}
 })
}
