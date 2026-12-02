import {addPlanMonths,monthlyFields,plannedValue,type MonthlyPlan} from "./otb-monthly-plan"
import type {DashboardReferenceRow} from "./dashboard-zacarini-237"
import {seasonalSales} from "./commercial-scenarios-12m"
import {buildZacariniCashForecast,type CashForecastInput,type CashForecastResult} from "./zacarini-cash-forecast"
import {buildPartialCashSeries,type ContractedWeek} from "./dashboard-cash-contracts"
import type {BankPositionRow,ContractedMonth} from "./otb-bank-readiness"
type Extension={values:Record<string,Record<string,number>>;months:{target:string;source:string;fields:number}[]}
/** Não completa mês com versão manual inválida nem sobrescreve a referência.
 * Sem extra Saúde, todos os cenários do mês ausente usam o mesmo histórico.
 * É uma hipótese expressa, não um valor observado ou aprovação empresarial. */
export function seasonalExtension(input:{start:string;references:readonly DashboardReferenceRow[];plans:readonly MonthlyPlan[]|null;history:unknown;lastClosed:string}):Extension|null{
 if(!/^20\d{2}-(0[1-9]|1[0-2])-01$/.test(input.start)||input.plans===null)return null
 const result:Extension={values:{},months:[]}
 for(let i=0;i<12;i++){
  const target=addPlanMonths(input.start,i)
  const missing=monthlyFields.filter(f=>plannedValue(input.references,input.plans!,f.key,target)===null)
  if(!missing.length)continue
  if(input.plans.some(p=>p.mes===target))return null
  const h=seasonalSales(input.history,input.lastClosed,target)
  if(!h||h.lines.some(l=>l.delivered<=0))return null
  const values:Record<string,number>={fluxo_meta_comercial_mes:h.sold,fluxo_extra_saude_mes:0}
  for(const scenario of ["noventa","plano","historico"]){
    values["proj_faturamento_"+scenario]=h.delivered
    for(const l of h.lines)values["proj_entrega_"+scenario+"_linha_"+l.line]=l.delivered
  }
  for(const l of h.lines)values["proj_cmv_base_linha_"+l.line]=l.cmv
  result.values[target]=Object.fromEntries(missing.map(f=>[f.key,values[f.key]]))
  if(Object.values(result.values[target]).some(v=>!Number.isFinite(v)||v<0))return null
  result.months.push({target,source:h.month,fields:missing.length})
 }
 return result
}
export type IndicativeFinance={forecast:CashForecastResult;opening:number|null;openingBasis:string|null;extensions:Extension["months"];authorizesPurchases:false}
export function buildIndicativeFinance(input:CashForecastInput,source:{banks:readonly BankPositionRow[];weeks:readonly ContractedWeek[];months:readonly ContractedMonth[];inventoryCount:number;history:unknown;lastClosed:string},strict:CashForecastResult):IndicativeFinance{
 if(strict.state==="simulado")return {forecast:strict,opening:input.contracts.openingCash,openingBasis:input.contracts.openingBasis??"corte_comum",extensions:[],authorizesPurchases:false}
 const extension=seasonalExtension({start:input.today.slice(0,7)+"-01",references:input.references,plans:input.monthlyPlans??null,history:source.history,lastClosed:source.lastClosed})
 const contracts=input.contracts.state==="parcial"?input.contracts:buildPartialCashSeries(source.banks,source.weeks,source.months,input.today,{reportedInventoryCount:source.inventoryCount})
 const forecast=extension?buildZacariniCashForecast({...input,contracts,scenarioExtension:extension.values}):strict
 return {forecast,opening:contracts.openingCash,openingBasis:contracts.openingBasis??null,extensions:extension?.months??[],authorizesPurchases:false}
}
