import {describe,it,expect} from "vitest"
import {managerObservedBatch,type ManagerObservedInput} from "./manager-observed-batch-238"
const t:ManagerObservedInput={filial:"CG",annualRevenue:20000000,sales:400,margins:[.2,.2,.2,.2],overrideMargin:null,dde:60,expenses:100,delinquency:.05,customers:.7,observed:{sales:[100,100,100,100],margin:.2,dde:60,delinquency:.05,days:30,periodDays:30,cutoff:"2026-11-25",position:"2026-11-25"}}
describe("apuração automática em lote",()=>{
 it("calcula quatro indicadores sem inventar despesas ou clientes",()=>{
  const [r]=managerObservedBatch([t])
  expect(r).toMatchObject({porte:"Média",kpis_calculaveis:4,premio_parcial:5250,premio_total:null,authorizesPayment:false})
  expect(r.pendencias).toContain("Realizado: Despesas controláveis")
  expect(r.pendencias).toContain("Realizado: Clientes ativos 90d")
 })
 it("não considera ausência de porte ou período como fechamento",()=>{
  const [r]=managerObservedBatch([{...t,annualRevenue:null,observed:{...t.observed!,days:5}}])
  expect(r.premio_parcial).toBeNull()
  expect(r.pendencias).toContain("Período comercial incompleto")
 })
 it("rejeita metas duplicadas e realizado inválido",()=>{
  expect(managerObservedBatch([t,t]).every(r=>r.kpis_calculaveis===0)).toBe(true)
  const [r]=managerObservedBatch([{...t,observed:{...t.observed!,sales:[100,null,100,100],dde:-1,delinquency:2}}])
  expect(r.venda_observada).toBeNull()
  expect(r.dde_observado).toBeNull()
  expect(r.inadimplencia_observada).toBeNull()
 })
})
