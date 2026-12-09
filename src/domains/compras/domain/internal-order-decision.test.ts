import {describe,expect,it} from "vitest"
import type {BuyerDecisionReference} from "./automatic-purchase-preview"
import type {AttendanceCashPreview} from "./attendance-finance-2314"
import {evaluateInternalOrder} from "./internal-order-decision"

const base="2026-12-09", month="2027-01-01"
const budget:BuyerDecisionReference={month,cashCap:10000,lines:[1,2,3,4].map(line=>({line,budget:10000,committed:0,available:10000})),coverageComplete:true,protectedAboveCashCap:false,warnings:[],authorizesPurchases:false}
const cash:AttendanceCashPreview={firstDueMonth:"2026-12-10",limits:[{data:base,limite:10000}],endDate:"2027-06-01",authorizesPurchases:false}
const order={branch:"CG",base,month,items:[{produto_codigo:"200188",quantidade:6,custo_unitario:1286.25,desconto_percentual:0,condicao_pagamento:"30",chegada_prevista:"2026-12-16"}]}
const costs=[{code:"200188",group:"2.LINHA SAÚDE / MEDICAMENTOS",cmv90:90000,pending:false}]
describe("decisão operacional, sem autorização financeira",()=>{
 it("aprova internamente um pedido dentro dos limites e com dados completos",()=>{
  expect(evaluateInternalOrder(order,{budget,cash,costs})).toMatchObject({status:"APROVADO_INTERNO",reasons:[],total:7717.5})
 })
 it("reprova por verba da linha quando o saldo conhecido não cobre o pedido",()=>{
  const low={...budget,lines:budget.lines.map(l=>l.line===2?{...l,available:0}:l)}
  expect(evaluateInternalOrder(order,{budget:low,cash,costs})).toMatchObject({status:"REPROVADO",reasons:["VERBA_INSUFICIENTE"]})
 })
 it("reprova por caixa quando o limite conhecido não cobre o vencimento",()=>{
  expect(evaluateInternalOrder(order,{budget,cash:{...cash,limits:[{data:base,limite:0}]},costs})).toMatchObject({status:"REPROVADO",reasons:["CAIXA_INSUFICIENTE"]})
 })
 it("mantém em análise quando falta CMV ou existe compra Web sem cobertura semanal",()=>{
  expect(evaluateInternalOrder(order,{budget,cash,costs:[]}).status).toBe("EM_ANALISE")
  const used={...budget,lines:budget.lines.map(l=>({...l,committed:1}))}
  expect(evaluateInternalOrder(order,{budget:used,cash,costs}).status).toBe("EM_ANALISE")
 })
 it("não interpreta prazo inválido, saldo ausente ou saldo de outro mês como reprovação",()=>{
  expect(evaluateInternalOrder({...order,items:order.items.map(x=>({...x,condicao_pagamento:"-"}))},{budget,cash,costs}).status).toBe("EM_ANALISE")
  expect(evaluateInternalOrder(order,{budget:null,cash,costs}).status).toBe("EM_ANALISE")
  expect(evaluateInternalOrder(order,{budget:{...budget,month:"2027-02-01"},cash,costs}).status).toBe("EM_ANALISE")
 })
})
