import {renderToStaticMarkup} from "react-dom/server"
import {describe,expect,it} from "vitest"
import {calculateOtb} from "@/domains/compras/domain/otb-calculation"
import {buyerBudgetForMonth238} from "@/domains/compras/domain/automatic-purchase-preview"
import {BuyerMonthlyBalances, monthlyBuyerBalance} from "./buyer-monthly-balances"

const months=calculateOtb({source:"QA",baseDate:"2026-12-08",months:["2027-01-01","2027-02-01","2027-03-01"],cashCaps:[10000,10000,10000],mpNeeds:[0,0,0],buyerShare:0.85,subgroups:[1,2,3,4].map(i=>({line:"Linha "+i,name:"Grupo "+i,kind:"S",openingStock:1000,priorOrders:0,forecastCost:[1000,1000,1000],targetStock:[1000,1000,1000],curveAShare:1,alreadyRecorded:[i===1?100:0,0,0],tiedSalesApproved:[0,0,0]}))}).months
const start=months[0].month

describe("saldos mensais de compras",()=>{
 it("deduz os pedidos web da competência sem descontar o SISCOM duas vezes",()=>{
  const result=monthlyBuyerBalance(months[0],[{competencia:start,linha:1,valor:50.50}])
  expect(result.budget).toBe(buyerBudgetForMonth238(months[0]).buyerTotal)
  expect(result.recorded).toBe(100)
  expect(result.web).toBe(50.50)
  expect(result.balance).toBe(result.budget!-50.50)
 })
 it("preserva saldo negativo; falhas na fonte web não viram zero",()=>{
  expect(monthlyBuyerBalance(months[0],[{competencia:start,linha:1,valor:9999}]).balance).toBeLessThan(0)
  expect(monthlyBuyerBalance(months[0],null).balance).toBeNull()
  expect(monthlyBuyerBalance(months[0],[]).web).toBe(0)
 })
 it("mantém os três cartões visíveis no carregamento e diferencia projeção de caixa",()=>{
  const html=renderToStaticMarkup(<BuyerMonthlyBalances start={start} months={[]} commitments={null} loading/>)
  for(const label of ["jan. de 2027","fev. de 2027","mar. de 2027","Saldo indicativo","vencimentos","não autoriza"])expect(html).toContain(label)
  expect(html).not.toContain("R$ 0,00")
 })
})
