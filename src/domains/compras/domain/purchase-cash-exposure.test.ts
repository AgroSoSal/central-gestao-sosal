import {describe,it,expect} from "vitest"
import {purchaseQuality,purchaseCashExposure} from "./purchase-cash-exposure"
import {addPlanMonths} from "./otb-monthly-plan"
import type {OtbDeliveryCalendar238} from "./otb-manual-calendar-238"
const base="2026-12-01"
const months=Array.from({length:12},(_,i)=>({month:addPlanMonths(base,i),amount:20,installments:1}))
const calendar:OtbDeliveryCalendar238={state:"conectado",base,itemCount:1,pendingValue:240,assumedArrivalItems:1,explicitArrivalItems:0,termsToReview:0,weeks:[],months}
const contracts=months.map(m=>({mes:m.month,receber_identificado:100,pagar_identificado:40,titulos_receber:1,titulos_pagar:1,saldo_contratado_identificado:60,ultima_importacao_pagar:"2026-12-01T12:00:00Z"}))
describe("pressão financeira de pedidos",()=>{
 it("mantém títulos e pedidos separados; estresse não autoriza compras",()=>{
 const result=purchaseCashExposure(contracts,calendar,base)
 expect(result).toMatchObject({state:"informativo",payableTotal:480,orderDueTotal:240,stressNetTotal:480,authorizesPurchases:false})
 if(result.state==="informativo")expect(result.rows[0]).toMatchObject({identifiedNet:60,stressNet:40})
 })
 it("rejeita divergência de competência e carga",()=>{
 expect(purchaseCashExposure(contracts.slice(1),calendar,base).state).toBe("indisponivel")
 expect(purchaseCashExposure(contracts.map((r,i)=>i===1?{...r,ultima_importacao_pagar:"2026-11-30T12:00:00Z"}:r),calendar,base).state).toBe("indisponivel")
 expect(purchaseCashExposure(contracts.map((r,i)=>i===0?{...r,saldo_contratado_identificado:50}:r),calendar,base).state).toBe("indisponivel")
 })
 it("não converte ausência de indicadores em zero",()=>{
 const r={itens_pendentes:10,pedidos_pendentes:2,valor_pendente:"100.00",itens_sem_grupo:1,valor_sem_grupo:10,itens_sem_previsao:10,itens_sem_condicao:2,ultima_conciliacao:"2026-12-01T12:00:00Z"}
 expect(purchaseQuality([r])).toMatchObject({items:10,missingArrival:10,pending:100})
 expect(purchaseQuality([{...r,itens_sem_grupo:null}])).toBeNull()
 expect(purchaseQuality([{...r,itens_sem_previsao:11}])).toBeNull()
 })
})
