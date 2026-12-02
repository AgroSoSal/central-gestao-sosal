import {describe,it,expect} from "vitest"
import {stockPlanOverrides2314,stockPlanTarget2314,buildStockPlan2314,resolveStockPlan2314} from "./stock-plan-2314"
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

it("separa demanda zero comprovada, estoque sem posição e custos de produção parciais de dados ausentes",()=>{
 const stock={status:"conectado" as const,snapshotAt:"2026-12-01T12:00:00Z",stockCost:100,cmv90d:30,stockSkus:1,subgroups:[{line:1,subgroup:"1.LINHA NUTRIÇÃO / MINERAL E PROTEICO",stockCost:100,cmv90d:30,skuCount:1,observedDde:300}]}
 const abc={state:"conectado" as const,snapshotAt:"2026-11-30",pendingProductionCosts:1,groups:[
 {line:1 as const,name:stock.subgroups[0].subgroup,projectedSales90:200,projectedCmv90:90,curveASales90:80,skuCount:1,pendingProductionCosts:1},
 {line:2 as const,name:"2.LINHA SAÚDE / SEM GIRO",projectedSales90:0,projectedCmv90:0,curveASales90:0,skuCount:1,pendingProductionCosts:0}
 ]}
 const orders={state:"conectado" as const,base:"2026-12-01",snapshot:"2026-12-01T12:00:00Z",items:0,pending:0,unmappedItems:0,unmappedValue:0,groups:[],unmappedTop:[],authorizesPurchases:false as const}
 const result=buildStockPlan2314(stock,abc,orders)
 expect(result.state).toBe("referencia")
 if(result.state!=="referencia")throw Error(result.reason)
 expect(result.partialProductionCosts).toBe(1)
 expect(result.rows[0]).toMatchObject({daily:1,observed:100,partialProductionCosts:1})
 expect(result.rows[1]).toMatchObject({stock:0,knownNoTurnover:true,observed:null,stockTarget:0})
 expect(resolveStockPlan2314(result,abc.groups[1].name,2,"2027-01-01")?.days).toBe(60)
 expect(resolveStockPlan2314(result,"2.LINHA SAÚDE / AUSENTE",2,"2027-01-01")?.days).toBeNull()
})
