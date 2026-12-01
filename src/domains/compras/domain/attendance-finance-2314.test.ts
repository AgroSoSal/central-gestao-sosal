import {describe,it,expect} from "vitest"
import {selectedDailyCost2314,readAttendanceProjectedCosts,attendanceCashPreview2314} from "./attendance-finance-2314"
import type {CashForecastResult} from "./zacarini-cash-forecast"
import type {OtbDeliveryCalendar238} from "./otb-manual-calendar-238"
describe("Atendimento 2.3.14: conferências integradas",()=>{
 it("reproduz AD63 da planilha (AE63-AF63)/90",()=>{
 const rows=readAttendanceProjectedCosts([{produto_codigo:"X",grupo_subgrupo:"4.TESTE",cmv_previsto_90d:1190255.8240228244-288645.95024251065,custo_producao_pendente:false}],null)
 expect(selectedDailyCost2314([{code:"X",group:"4.TESTE"}],rows)).toBeCloseTo(10017.887486447931,6)
 expect(selectedDailyCost2314([{code:"Y",group:"4.TESTE"}],rows)).toBeNull()
 expect(selectedDailyCost2314([{code:"X",group:"4.TESTE"}],[{...rows[0],pending:true}])).toBeNull()
 })
 it("aplica mínimo futuro, reserva e piso, sem autorizar",()=>{
 const start="2026-12-01",day=86400000,base=Date.parse(start)
 const weeks=Array.from({length:26},(_,i)=>({start:new Date(base+i*7*day).toISOString().slice(0,10),end:new Date(base+(i*7+6)*day).toISOString().slice(0,10),amount:i===1?100:0,installments:0}))
 const balances=Array.from({length:26},(_,i)=>i===1?1200:2000)
 const f={state:"simulado",safetyFloor:1000,weekly:Object.fromEntries(["noventa","plano","historico"].map(s=>[s,{withoutPurchases:balances}]))} as unknown as CashForecastResult
 const c={state:"conectado",base:start,weeks} as unknown as OtbDeliveryCalendar238
 const result=attendanceCashPreview2314(f,c,start,"2027-02-01")
 expect(result?.limits[0].limite).toBe(100)
 expect(result?.limits[2].limite).toBe(900)
 expect(result?.authorizesPurchases).toBe(false)
 })
})
