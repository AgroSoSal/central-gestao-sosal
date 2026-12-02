import { addPlanMonths } from "./otb-monthly-plan"
import { seasonalSales } from "./commercial-scenarios-12m"
import { buildZacariniCashForecast, type CashForecastInput, type CashForecastLedgerMonth238 } from "./zacarini-cash-forecast"

type HistoricalCashResult = {state:"indisponivel";reasons:string[];authorizesPurchases:false} |
 {state:"simulado";authorizesPurchases:false;warnings:string[];minimum:number;safetyFloor:number;rows:{month:string;sourceMonth:string;sold:number;delivered:number;cmv:number;purchaseNeed:number;ledger:CashForecastLedgerMonth238}[]}
const unavailable=(reason:string):HistoricalCashResult=>({state:"indisponivel",reasons:[reason],authorizesPurchases:false})

/** Único cenário independente, não grava rascunhos nem alimenta o teto oficial.
 * Usa o mesmo motor de recebimentos, despesas, estoques e prazos da referência. */
export function simulateHistoricalCash(input:CashForecastInput,history:unknown,lastClosed:string):HistoricalCashResult{
 if(!/^20\d{2}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(input.today))return unavailable("Data-base inválida.")
 const first=input.today.slice(0,7)+"-01"
 const months=[]
 for(let i=0;i<12;i++){
  const competencia=addPlanMonths(first,i)
  const seasonal=seasonalSales(history,lastClosed,competencia)
  if(!seasonal)return unavailable("Sem histórico completo das quatro linhas para "+competencia+".")
  months.push({competencia,seasonal})
 }
 const forecast=buildZacariniCashForecast({...input,historicalScenario:months})
 if(forecast.state==="indisponivel")return forecast
 if(forecast.monthlyLedger.historico.length!==12||forecast.monthlyNewPurchases.historico.length!==12)return unavailable("Motor financeiro não retornou 12 competências.")
 const rows=months.map(({competencia,seasonal},i)=>({month:competencia,sourceMonth:seasonal.month,sold:seasonal.sold,delivered:seasonal.delivered,cmv:seasonal.cmv,purchaseNeed:forecast.monthlyNewPurchases.historico[i],ledger:forecast.monthlyLedger.historico[i]}))
 if(rows.some(row=>row.ledger.mes!==row.month||!Number.isFinite(row.ledger.saldoFinal)||!Number.isFinite(row.purchaseNeed)))return unavailable("Resultado financeiro inconsistente.")
 return {state:"simulado",authorizesPurchases:false,warnings:forecast.warnings,minimum:Math.min(...rows.map(r=>r.ledger.saldoFinal)),safetyFloor:forecast.safetyFloor,rows}
}
