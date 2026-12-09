import {renderToStaticMarkup} from "react-dom/server"
import {describe,expect,it} from "vitest"
import {calculateOtb} from "@/domains/compras/domain/otb-calculation"
import {buyerBudgetForMonth238} from "@/domains/compras/domain/automatic-purchase-preview"
import {BuyerMonthlyBalances, monthlyBuyerBalance} from "./buyer-monthly-balances"
import {readBuyerOrderProjection} from "./buyer-order-projection"

const months=calculateOtb({source:"QA",baseDate:"2026-12-08",months:["2027-01-01","2027-02-01","2027-03-01"],cashCaps:[10000,10000,10000],mpNeeds:[0,0,0],buyerShare:0.85,subgroups:[1,2,3,4].map(i=>({line:"Linha "+i,name:"Grupo "+i,kind:"S",openingStock:1000,priorOrders:0,forecastCost:[1000,1000,1000],targetStock:[1000,1000,1000],curveAShare:1,alreadyRecorded:[i===1?100:0,0,0],tiedSalesApproved:[0,0,0]}))}).months
const start=months[0].month
const source={siscom_atualizado_em:"2026-12-09T14:37:02Z",rows:[
 {competencia:"2027-01-01",siscom:"1453622.43",web:"50.25"},
 {competencia:"2027-02-01",siscom:25,web:0},
 {competencia:"2027-03-01",siscom:100,web:null},
]}
describe("saldos mensais de compras",()=>{
 it("desconta integralmente os vencimentos SISCOM e web do total indicativo mostrado",()=>{
  const projection=readBuyerOrderProjection(start,source)
  const result=monthlyBuyerBalance(months[0],projection.months[0])
  const budget=Math.round(buyerBudgetForMonth238(months[0]).buyerTotal*100)
  expect(result).toMatchObject({budget,siscom:145362243,web:5025,total:145367268,balance:budget-145367268})
  expect(result.balance).toBeLessThan(0)
 })
 it("mantém zero confirmado e não inventa saldo quando uma fonte falta",()=>{
  const {months:payments}=readBuyerOrderProjection(start,source)
  expect(monthlyBuyerBalance(months[1],payments[1])).toMatchObject({web:0,total:2500})
  expect(monthlyBuyerBalance(months[2],payments[2])).toMatchObject({siscom:10000,web:null,total:null,balance:null})
  expect(monthlyBuyerBalance(undefined,payments[0]).balance).toBeNull()
 })
 it("renderiza série, meses, sinais e valores dos cartões com o mesmo recorte",()=>{
  const html=renderToStaticMarkup(<BuyerMonthlyBalances start={start} months={months} projection={source}/>)
  for(const label of ["jan. de 2027","fev. de 2027","mar. de 2027","Saldo projetado","SISCOM + Web","Indisponível","Linha de zero"])expect(html).toContain(label)
  expect(html.replace(/\u00a0/g," ")).toContain("R$ 1.453.672,68")
  expect(html).toContain("data-series=\"balance\"")
  expect(html).not.toContain("Verba após SISCOM")
 })
 it("conserva os três cartões durante o carregamento",()=>{
  const html=renderToStaticMarkup(<BuyerMonthlyBalances start={start} months={[]} loading/>)
  expect(html).toContain("Calculando saldos")
  expect(html).not.toContain("R$ 0,00")
 })
})
