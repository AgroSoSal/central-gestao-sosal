import {addPlanMonths,plannedValue,type MonthlyPlan} from "./otb-monthly-plan"
import type {DashboardReferenceRow} from "./dashboard-zacarini-237"
/** Necessidade física exige mês base + 3 compras + 3 meses futuros de CMV.
 * Não exige 12 meses, saldo bancário, nem inventa os meses faltantes. */
export function physicalPlanningHorizon(base:string,references:readonly DashboardReferenceRow[],plans:readonly MonthlyPlan[]|null){
 if(!/^20\d{2}-(0[1-9]|1[0-2])-01$/.test(base)||plans===null)return null
 const months=Array.from({length:7},(_,i)=>addPlanMonths(base,i))
 const cmv:number[][]=[],deliveries:number[][]=[]
 for(const month of months){
  const c:number[]=[],d:number[]=[]
  for(let line=1;line<=4;line++){
   const cost=plannedValue(references,plans,"proj_cmv_base_linha_"+line,month)
   const sale=plannedValue(references,plans,"proj_entrega_noventa_linha_"+line,month)
   if(cost===null||sale===null||!Number.isFinite(cost)||!Number.isFinite(sale)||cost<0||sale<=0)return null
   c.push(cost);d.push(sale)
  }
  cmv.push(c);deliveries.push(d)
 }
 return {months,cmv,deliveries,authorizesPurchases:false as const}
}
