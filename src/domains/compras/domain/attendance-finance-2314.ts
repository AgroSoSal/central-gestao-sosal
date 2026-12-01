import type {CashForecastResult} from "./zacarini-cash-forecast"
import type {OtbDeliveryCalendar238} from "./otb-manual-calendar-238"
export type AttendanceCashPreview={firstDueMonth:string|null;limits:{data:string;limite:number}[];endDate:string;authorizesPurchases:false}
/** Aproximação operacional B33:AA41: menor saldo futuro da série semanal
 * sem compras novas menos piso e reserva dos pedidos abertos. A série
 * não é o razão oficial, pode sobrepor títulos e pedidos. */
export function attendanceCashPreview2314(forecast:CashForecastResult,calendar:OtbDeliveryCalendar238,base:string,firstDueMonth:string|null):AttendanceCashPreview|null{
 if(forecast.state!=="simulado"||calendar.state!=="conectado"||calendar.base!==base||calendar.weeks.length!==26||!Number.isFinite(forecast.safetyFloor)||forecast.safetyFloor<0)return null
 const series=[forecast.weekly.noventa.withoutPurchases,forecast.weekly.plano.withoutPurchases,forecast.weekly.historico.withoutPurchases]
 if(series.some(s=>s.length!==26||s.some(v=>!Number.isFinite(v))))return null
 const day=86400000,start=Date.parse(base+"T00:00:00Z")
 if(!Number.isFinite(start))return null
 let reserved=0
 const free:number[]=[]
 for(let i=0;i<26;i++){
  const w=calendar.weeks[i]
  if(w.start!==new Date(start+i*7*day).toISOString().slice(0,10)||w.end!==new Date(start+(i*7+6)*day).toISOString().slice(0,10)||!Number.isFinite(w.amount)||w.amount<0)return null
  reserved+=w.amount
  free.push(Math.min(...series.map(s=>s[i]))-forecast.safetyFloor-reserved)
 }
 return {firstDueMonth,limits:calendar.weeks.map((w,i)=>({data:w.start,limite:Math.max(0,Math.min(...free.slice(i)))})),endDate:calendar.weeks[25].end,authorizesPurchases:false}
}
export type AttendanceProjectedCost={code:string;group:string;cmv90:number;pending:boolean}
export function readAttendanceProjectedCosts(raw:unknown,error:unknown):AttendanceProjectedCost[]{
 if(error||!Array.isArray(raw))return []
 const rows:AttendanceProjectedCost[]=[],seen=new Set<string>()
 for(const r of raw){
  if(!r||typeof r.produto_codigo!=="string"||typeof r.grupo_subgrupo!=="string"||r.cmv_previsto_90d===null||r.cmv_previsto_90d===""||typeof r.custo_producao_pendente!=="boolean")continue
  const value=Number(r.cmv_previsto_90d),key=r.produto_codigo+"|"+r.grupo_subgrupo
  if(!Number.isFinite(value)||value<0||seen.has(key))return []
  seen.add(key);rows.push({code:r.produto_codigo,group:r.grupo_subgrupo,cmv90:value,pending:r.custo_producao_pendente})
 }
 return rows
}
export function selectedDailyCost2314(items:readonly {code:string;group:string|null}[],rows:readonly AttendanceProjectedCost[]):number|null{
 if(!items.length)return null
 let total=0
 for(const item of items){
  const match=rows.filter(r=>r.code===item.code&&r.group===item.group)
  if(match.length!==1||match[0].pending)return null
  total+=match[0].cmv90/90
 }
 return Number.isFinite(total)&&total>0?total:null
}
