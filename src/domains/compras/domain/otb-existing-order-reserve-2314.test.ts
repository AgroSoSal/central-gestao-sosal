import {describe,it,expect} from "vitest"
import {existingOrderReserve2314} from "./otb-existing-order-reserve-2314"
import {addPlanMonths} from "./otb-monthly-plan"
import type {OtbDeliveryCalendar238} from "./otb-manual-calendar-238"
const base="2026-12-01",months=Array.from({length:12},(_,i)=>addPlanMonths(base,i))
const calendar:OtbDeliveryCalendar238={state:"conectado",base,itemCount:2,pendingValue:300,assumedArrivalItems:2,explicitArrivalItems:0,termsToReview:1,weeks:[],months:months.map((month,i)=>({month,amount:i===1?100:i===3?200:0,installments:i===1||i===3?1:0}))}
describe("Reserva conservadora de pedidos",()=>{
 it("acumula parcelas já previstas em centavos, sem aprovar compra",()=>{
  const result=existingOrderReserve2314(calendar,base,months)
  expect(result).toMatchObject({state:"calculado",total:300,cumulative:[0,100,100,300,300,300,300,300,300,300,300,300],authorizesPurchases:false})
 })
 it("não trata calendário ausente ou divergente como zero",()=>{
  expect(existingOrderReserve2314({state:"indisponivel",reason:"RPC"},base,months).state).toBe("indisponivel")
  expect(existingOrderReserve2314(calendar,"2026-12-02",months).state).toBe("indisponivel")
  expect(existingOrderReserve2314(calendar,base,months.slice(1)).state).toBe("indisponivel")
 })
})
