import {describe,it,expect} from "vitest"
import {calculateOtb} from "./otb-calculation"
import {buyerBudgetForMonth238,buyerDecisionReference,simulatePurchaseDecision} from "./automatic-purchase-preview"
import type {AtendimentoInput} from "./purchase-attendance-validation"
const month=calculateOtb({source:"QA",baseDate:"2026-12-08",months:["2027-01-01","2027-02-01","2027-03-01"],cashCaps:[10000,10000,10000],mpNeeds:[0,0,0],buyerShare:0.85,subgroups:[1,2,3,4].map(i=>({line:"Linha "+i,name:"Grupo "+i,kind:"S",openingStock:1000,priorOrders:0,forecastCost:[1000,1000,1000],targetStock:[1000,1000,1000],curveAShare:1,alreadyRecorded:[0,0,0],tiedSalesApproved:[0,0,0]}))}).months[0]
const reference=buyerDecisionReference(month,[{competencia:month.month,linha:1,valor:100}],true)!
const request:AtendimentoInput={tipo:"Mercadoria",valor:500,diasPMP:90,custoDiarioPrevisto:100,primeiroVencimento:"2027-04-01",primeiraDataLiberada:"2027-02-01",parcelas:[{vencimento:"2027-04-01",valor:500}],limitesAcumulados:[{data:"2027-02-01",limite:1000}],verbasPorLinha:[{linha:"1",valor:500,saldo:0}],quantidadeOrfa:false,itensInvalidos:false}
describe("decisão automática em modo de simulação",()=>{
 it("usa a mesma verba 85/15 e deduz compromissos",()=>{
  expect(buyerBudgetForMonth238(month).buyerTotal).toBe(3400)
  expect(reference.lines[0]).toEqual({line:1,budget:850,committed:100,available:750})
 })
 it("atende regras com saldo calculado, ignorando saldo enviado",()=>{
  const r=simulatePurchaseDecision(request,reference)
  expect(r.state).toBe("passaria")
  expect(r.authorizesPurchases).toBe(false)
 })
 it("bloqueia excesso mesmo com saldo informado artificialmente alto",()=>{
  const r=simulatePurchaseDecision({...request,valor:800,parcelas:[{vencimento:"2027-04-01",valor:800}],verbasPorLinha:[{linha:"1",valor:800,saldo:999999}]},reference)
  expect(r.state).toBe("bloquearia")
  expect(r.checks.validacoes.find(c=>c.celula==="K25")?.estado).toBe("erro")
 })
 it("impede simular aprovação sem calendário de caixa",()=>expect(simulatePurchaseDecision({...request,limitesAcumulados:null},reference).state).toBe("analise_pendente"))
 it("bloqueia parcela acima do caixa",()=>expect(simulatePurchaseDecision({...request,limitesAcumulados:[{data:"2027-02-01",limite:499}]},reference).state).toBe("bloquearia"))
 it("impede aprovação simulada com fontes parciais",()=>expect(simulatePurchaseDecision(request,{...reference,coverageComplete:false}).state).toBe("analise_pendente"))
 it("não presume compromissos como zero",()=>expect(buyerDecisionReference(month,null,true)).toBeNull())
 it("detecta total por linha divergente",()=>expect(simulatePurchaseDecision({...request,verbasPorLinha:[{linha:"1",valor:499,saldo:999999}]},reference).state).toBe("analise_pendente"))
 it("impede usar proteção DDE como autorização acima do teto",()=>expect(simulatePurchaseDecision(request,{...reference,protectedAboveCashCap:true}).state).toBe("analise_pendente"))
})
