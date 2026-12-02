import type {OtbDeliveryCalendar238} from "./otb-manual-calendar-238"
import {addPlanMonths} from "./otb-monthly-plan"
export type OrderReserve2314={state:"indisponivel";reason:string;authorizesPurchases:false}|{state:"calculado";base:string;months:string[];monthly:number[];cumulative:number[];total:number;authorizesPurchases:false}
const fail=(reason:string):OrderReserve2314=>({state:"indisponivel",reason,authorizesPurchases:false})
/** Cenário conservador: reservar TODAS as parcelas de pedidos já abertos.
 * Pode duplicar obrigações em AP; não implica vínculo confirmado.
 * Nunca subtrai candidatos de conciliação, nunca altera títulos. */
export function existingOrderReserve2314(calendar:OtbDeliveryCalendar238,base:string,months:readonly string[]):OrderReserve2314{
 if(!/^20\d{2}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(base)||!Number.isFinite(Date.parse(base))||new Date(base).toISOString().slice(0,10)!==base)return fail("Data-base inválida.")
 if(calendar.state!=="conectado"||calendar.base!==base||calendar.months.length!==12||months.length!==12)return fail("Calendário de pedidos indisponível ou fora da data-base.")
 const start=base.slice(0,7)+"-01"
 let cents=0
 const monthly:number[]=[],cumulative:number[]=[]
 for(let i=0;i<12;i++){
  const r=calendar.months[i]
  if(months[i]!==addPlanMonths(start,i)||r.month!==months[i]||!Number.isFinite(r.amount)||r.amount<0||r.amount>1e12)return fail("Competências ou parcelas inconsistentes.")
  const amount=Math.round(r.amount*100)
  cents+=amount
  if(!Number.isSafeInteger(cents))return fail("Total de parcelas fora da faixa segura.")
  monthly.push(amount/100);cumulative.push(cents/100)
 }
 return {state:"calculado",base,months:[...months],monthly,cumulative,total:cents/100,authorizesPurchases:false}
}
