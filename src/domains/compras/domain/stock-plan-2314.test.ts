import {describe,it,expect} from "vitest"
import {stockPlanOverrides2314,stockPlanTarget2314,buildStockPlan2314} from "./stock-plan-2314"
describe("Plano de Estoque 2.3.14",()=>{
 it("preserva os 56 acordos da planilha e as competências",()=>{
  expect(stockPlanOverrides2314).toHaveLength(56)
  expect(stockPlanTarget2314("3.OUTROS / CERCA ELETRICA",3,2747,"2027-04-01")).toMatchObject({target:60,days:134,source:"combinado",cell:"Plano de Estoque!P99"})
  expect(stockPlanTarget2314("1.LINHA NUTRIÇÃO / MATERIA PRIMA",1,80,"2027-01-01")).toMatchObject({target:50,days:57})
  expect(stockPlanTarget2314("3.OUTROS / CERCA ELETRICA",3,100,"2027-05-01")).toBeNull()
 })
 it("reproduz redução e teto de início da fórmula P188:U188",()=>{
  expect(stockPlanTarget2314("2.SAUDE / TESTE",2,120,"2026-11-01")?.days).toBe(102)
  expect(stockPlanTarget2314("2.SAUDE / TESTE",2,120,"2027-04-01")?.days).toBe(60)
  expect(stockPlanTarget2314("2.SAUDE / TESTE",2,366,"2026-11-01")?.days).toBe(60)
 })
 it("não inventa dados quando a fonte falta",()=>{
  expect(buildStockPlan2314({status:"indisponivel",snapshotAt:null,stockCost:null,cmv90d:null,stockSkus:null,subgroups:[]},{state:"indisponivel",reason:"",groups:[]},{state:"indisponivel",reason:"",authorizesPurchases:false}).state).toBe("indisponivel")
 })
})
