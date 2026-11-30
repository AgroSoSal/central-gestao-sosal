import {describe,expect,it} from "vitest"
import {managerSize,attainment,multiplier,weightedMargin,evaluateManager,evaluateOperations} from "./manager-remuneration-238"
describe("política de remuneração Zacarini 2.3.8",()=>{
 it("classifica porte pelo exercício fechado",()=>{
  expect(managerSize(17999999)?.name).toBe("Pequena")
  expect(managerSize(18000000)?.name).toBe("Média")
  expect(managerSize(30000000)?.name).toBe("Média")
  expect(managerSize(30000001)?.name).toBe("Grande")
  expect(managerSize(null)).toBeNull()
 })
 it("aplica degraus sem prêmio proporcional",()=>{
  expect([.799,.8,.999,1,1.199,1.2].map(multiplier)).toEqual([0,.5,.5,1,1,1.5])
  expect(attainment(.05,0,false)).toBe(1.2)
  expect(attainment(0,10,true)).toBeNull()
  expect(attainment(1,null,true)).toBeNull()
 })
 it("pondera margem pelo mix realizado e permite meta consolidada",()=>{
  expect(weightedMargin([100,300,0,0],[.1,.2,.3,.4],null)).toBeCloseTo(.175)
  expect(weightedMargin([null,300,0,0],[.1,.2,.3,.4],null)).toBeNull()
  expect(weightedMargin([],[],.12)).toBe(.12)
 })
 it("usa seis KPIs independentes e bloqueia total incompleto",()=>{
  const e=evaluateManager(12000000,[100,.1,90,1000,.05,.6],[120,.12,75,800,0,.72])
  expect(e.total).toBe(15500)
  expect(evaluateManager(null,[100],[100]).total).toBeNull()
  expect(evaluateManager(12000000,[100],[100]).total).toBeNull()
 })
 it("gerente operações recebe somente KPI batido e não presume faltantes",()=>{
  expect(evaluateOperations([110,.05,-.4,.98,-.1]).total).toBe(24000)
  expect(evaluateOperations([111,.06,-.39,.97,-.09]).total).toBe(18000)
  expect(evaluateOperations([null,.05,-.4,.98,-.1]).total).toBeNull()
 })
})
