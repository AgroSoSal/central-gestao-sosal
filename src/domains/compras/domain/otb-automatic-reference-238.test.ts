import {calculateWorstCaseOtbCaps} from "./otb-cash-projection"
import { describe, expect, it } from "vitest"
import { buildZacarini238CumulativeDues, buildOtbAutomaticReference238 } from "./otb-automatic-reference-238"
import type { OtbSubgroupPreview } from "./otb-subgroup-preview"
import type { CashForecastResult } from "./zacarini-cash-forecast"
import type { DashboardReferenceRow } from "./dashboard-zacarini-237"
import type { OtbOrderSource238 } from "./otb-order-source-238"

const months=Array.from({length:12},(_,i)=>new Date(Date.UTC(2026,10+i,1)).toISOString().slice(0,10))
const paymentDays=[47,73,78,146]
const workbook2314:readonly (readonly number[])[]=[
 [1867602.6986976811,2766752.5584749612,783388.48511469748,4131467.0226642182],
 [1423020.4183884324,1516717.186505158,921025.51248715492,2606361.1749054482],
 [1376061.8305262644,1908639.5401360579,938891.65575102891,1797575.6278515942],
]
const workbook:readonly (readonly number[])[]=[
  [1565551.0957383164,2791157.847256938,685442.6538236892,3339438.8728266233],
  [1419865.9274980277,1514470.5981388188,871203.1318207411,2582269.4838753743],
  [1373377.7419921095,1837498.747735234,928961.2261188435,1778118.9357764099],
]
function ref(code:string,value:number):DashboardReferenceRow {
 return {codigo:code,valor:value,grupo:"fonte",dimensao:null,competencia:null,
  rotulo:code,unidade:"dias",origem_aba:"Premissas 12M",origem_celula:"G77",
  versao:"2.3.7",situacao:"referencia"}
}
const refs=paymentDays.map((v,i)=>ref("prazo_pagamento_linha_"+(i+1),v))
const tiedSales={
  state:"conectado" as const,start:"2026-12-01",rows:[],total:0,entries:0,
}
function forecast():CashForecastResult {
 return {state:"simulado",authorizesPurchases:false,warnings:[],
  monthLabels:months,monthlyWorst:months.map((_,i)=>3000000+i*500000),
  safetyFloor:500000,
  monthlyNewPurchasesByLine:{
    noventa:months.map(()=>[20000,10000,5000,6000]),
    plano:months.map(()=>[20000,10000,5000,6000]),
    historico:months.map(()=>[20000,10000,5000,6000]),
  },
  monthly:{
    noventa:months.map((_,i)=>3000000+i*500000),
    plano:months.map((_,i)=>3300000+i*500000),
    historico:months.map((_,i)=>3500000+i*500000),
  },
  monthlyCmvByLine:{noventa:months.map(()=>[200000,100000,50000,60000]),plano:[],historico:[]},
 } as unknown as CashForecastResult
}
function preview():OtbSubgroupPreview {
 const m=[months[1],months[2],months[3]] as const
 const data=(cost:number,stock:number,need:number)=>m.map(month=>({
  month,openingStock:stock,forecastCost:cost,targetStock:cost,need,closingStock:stock,forwardDailyCost:cost/30,
 }))
 return {state:"calculado",months:m,authorizesPurchases:false,
   rows:[
    {line:1,name:"1.LINHA NUTRIÇÃO / MATERIA PRIMA",kind:"S",stockCost:120000,
      cmv90d:5000,share:0.01,curveAShare:0.7,targets:m.map(()=>({days:63,source:"plano"})),
      months:data(200,120000,0),issue:null,seasonalWeights:null,
      projectedSales90d:0,projectedCmv90d:0},
    {line:1,name:"1.LINHA NUTRIÇÃO / PRODUÇÃO",kind:"P",stockCost:50000,
      cmv90d:70000,share:0.5,curveAShare:null,targets:[],months:data(80000,50000,0),
      issue:null,seasonalWeights:null,projectedSales90d:null,projectedCmv90d:null},
    {line:1,name:"1.LINHA NUTRIÇÃO / MINERAL",kind:"S",stockCost:20000,
      cmv90d:30000,share:0.5,curveAShare:0.7,targets:[],months:data(15000,20000,5000),
      issue:null,seasonalWeights:null,projectedSales90d:null,projectedCmv90d:null},
    {line:1,name:"1.LINHA NUTRIÇÃO / NUCLEO E PREMIX",kind:"M",stockCost:3000,
      cmv90d:1000,share:0.1,curveAShare:null,targets:[],months:null,issue:"Não comprável",
      seasonalWeights:null,projectedSales90d:null,projectedCmv90d:null},
    {line:2,name:"2.SAUDE / VETERINÁRIO",kind:"S",stockCost:10000,
      cmv90d:20000,share:0.5,curveAShare:0.8,targets:[],months:data(12000,10000,6000),
      issue:null,seasonalWeights:null,projectedSales90d:null,projectedCmv90d:null},
   ],totals:{1:[5000,5000,5000],2:[6000,6000,6000]},unmatchedPlanGroups:[],
   reconciledPlanGroups:[],seasonality:"cmv_90d"}
}

function openOrders():OtbOrderSource238 {
 return {state:"conectado",base:"2026-11-24",snapshot:"2026-11-24T07:37:05Z",
   items:4,pending:42000,unmappedItems:1,unmappedValue:500,
   unmappedTop:[{code:"X1",description:"Produto não identificado",items:1,pending:500}],
   groups:[
    {name:"1.LINHA NUTRIÇÃO / MATERIA PRIMA",items:1,pending:10000,prior:10000,recorded:[0,0,0]},
    {name:"1.LINHA NUTRIÇÃO / MINERAL",items:1,pending:2000,prior:2000,recorded:[400,0,0]},
    {name:"2.SAUDE / VETERINÁRIO",items:1,pending:29500,prior:29500,recorded:[0,0,0]},
   ],authorizesPurchases:false}
}
describe("Zacarini 2.3.8: vencimentos por linha iguais aos valores da planilha",()=>{
 it("reproduz os vencimentos acumulados, inclusive virada de ano e prazos de 146 dias",()=>{
  const out=buildZacarini238CumulativeDues({
   forecastMonths:months,otbMonths:[months[1],months[2],months[3]],
   needsByMonthLine:workbook,paymentDays,
  })
  expect(out[0][2]).toBeCloseTo(757524.7237443466,2) // E630
  expect(out[0][3]).toBeCloseTo(3361518.684423872,2) // F630
  expect(out[1][3]).toBeCloseTo(549625.5203218171,2) // F631
  expect(out[2][4]).toBeCloseTo(588590.4608537612,2) // G632
  expect(out[0][11]).toBeCloseTo(8381590.469645567,2)
  expect(out[1][11]).toBeCloseTo(6387809.141332962,2)
  expect(out[2][11]).toBeCloseTo(5917956.651622597,2)
 })
 it("bloqueia prazo de linha ou mês ausente sem completar como zero",()=>{
  expect(()=>buildZacarini238CumulativeDues({
   forecastMonths:months.slice(0,11),otbMonths:[months[1],months[2],months[3]],
   needsByMonthLine:workbook,paymentDays,
  })).toThrow()
  expect(()=>buildZacarini238CumulativeDues({
   forecastMonths:months,otbMonths:[months[1],months[2],months[3]],
   needsByMonthLine:workbook,paymentDays:[47,73,78],
  })).toThrow()
 })
})
describe("OTB operacional automática, sem liberação",()=>{
 it("monta os três meses usando CMV real e MP por produção, nunca exemplo local",()=>{
  const out=buildOtbAutomaticReference238({
   baseDate:"2026-11-24",preview:preview(),forecast:forecast(),references:refs,orders:openOrders(),tiedSales,
  })
  expect(out.state,out.state==="indisponivel"?out.reason:"").toBe("referencia_parcial")
  expect(out.authorizesPurchases).toBe(false)
  if(out.state!=="referencia_parcial")throw new Error(out.reason)
  expect(out.result.months).toHaveLength(3)
  expect(out.result.source).toContain("NAO_HOMOLOGADA")
  expect(out.result.months[0].month).toBe("2026-12-01")
  expect(out.rawMaterialNeeds[0]).toBeGreaterThan(0)
  expect(out.mpPriorOrders).toBe(10000)
  expect(out.freeCashReconciliation.safetyFloor).toBe(500000)
  expect(out.freeCashReconciliation.returnedPaymentsTotal).toBeCloseTo(123000,2)
  expect(out.freeCashReconciliation.freeCashForOtb[0]).toBe(2500000)
  expect(out.cash.source).toContain("ESTIMATIVA_238")
  expect(out.result.months[0].subgroups.find(s=>s.name==="1.LINHA NUTRIÇÃO / MINERAL")?.openingStock).toBe(22000)
  expect(out.result.months[0].subgroups.find(s=>s.name==="1.LINHA NUTRIÇÃO / MINERAL")?.recorded).toBe(400)
  expect(out.orderSummary.unmappedItems).toBe(1)
  expect(out.result.months[0].mpNeed).toBe(out.rawMaterialNeeds[0])
  expect(out.result.months[0].subgroups.some(s=>s.name==="1.LINHA NUTRIÇÃO / MATERIA PRIMA")).toBe(false)
  expect(out.limitations.join(" ")).toContain("Pedidos de MP")
  expect(out.limitations.join(" ")).toContain("totalmente recebidos")
  expect(out.limitations.join(" ")).toContain("V48/V173")
 })
 it("recalcula MP no mês seguinte quando o caixa NÃO liberou a compra anterior",()=>{
  const stock=preview()
  if(stock.state!=="calculado")throw Error("prévia ausente")
  // MP sem estoque: a compra solicitada é grande, mas o caixa fica travado.
  stock.rows[0].stockCost=100
  stock.rows[3].stockCost=0
  const ord=openOrders()
  if(ord.state!=="conectado")throw new Error("carteira de teste não conectada")
  ord.groups=ord.groups.map(g=>g.name.includes("MATERIA PRIMA")?{...g,prior:0,pending:0}:g)
  const f=forecast()
  if(f.state!=="simulado")throw new Error("cenário de teste indisponível")
  f.monthlyWorst=months.map(()=>-2000000)
  const result=buildOtbAutomaticReference238({
    baseDate:"2026-11-24",preview:stock,forecast:f,references:refs,orders:ord,tiedSales,
  })
  expect(result.state,result.state==="indisponivel"?result.reason:"").toBe("referencia_parcial")
  if(result.state!=="referencia_parcial")return
  expect(result.authorizesPurchases).toBe(false)
  expect(result.result.months[0].mpReleased).toBe(0)
  expect(result.result.months[0].mpNeed).toBeGreaterThan(0)
  // Excel OTB!AA173 = MAX(0,R173+T173-Q173); T173=0.
  // A abertura do segundo mês é estoque (100) menos consumo (80 mil), ou 0,
  // e NÃO estoque acrescido da necessidade teórica do primeiro mês.
  const firstRawConsumption=80000
  const firstClosing=Math.max(0,100+result.result.months[0].mpReleased-firstRawConsumption)
  expect(result.result.months[1].materialBuyer?.openingStock).toBeCloseTo(firstClosing,5)
  expect(result.rawMaterialNeeds[1]).toBeGreaterThan(result.rawMaterialNeeds[0]*0.3)
  expect(result.result.months[1].mpNeed).toBe(result.rawMaterialNeeds[1])
 })
 it("bloqueia apenas a ausência da fonte de vendas casadas; aceita zero confirmado pelo Master",()=>{
  const input={
    baseDate:"2026-11-24",preview:preview(),forecast:forecast(),
    references:refs,orders:openOrders(),
  }
  expect(buildOtbAutomaticReference238(input).state).toBe("indisponivel")
  expect(buildOtbAutomaticReference238({...input,tiedSales:{
    state:"indisponivel" as const,reason:"RPC de vendas casadas indisponível",
  }}).state).toBe("indisponivel")
  expect(buildOtbAutomaticReference238({...input,tiedSales:{
    ...tiedSales,start:"2027-01-01",
  }}).state).toBe("indisponivel")
  expect(buildOtbAutomaticReference238({...input,tiedSales}).state).toBe("referencia_parcial")
 })
 it("se não existe estoque de MP, produção, juros ou projeção, não gera teto de caixa falso",()=>{
  const broken=preview()
  if(broken.state==="calculado")broken.rows[0].targets=[]
  expect(buildOtbAutomaticReference238({
   baseDate:"2026-11-24",preview:broken,forecast:forecast(),references:refs,orders:openOrders(),tiedSales,
  }).state).toBe("indisponivel")
  expect(buildOtbAutomaticReference238({
   baseDate:"2026-11-24",preview:preview(),forecast:forecast(),references:[],
  }).state).toBe("indisponivel")
 })
})

describe("Zacarini 2.3.14 — valores originais C630:N632 e B652:D652",()=>{
 it("reproduz vencimentos e teto do arquivo fornecido",()=>{
  const dues=buildZacarini238CumulativeDues({forecastMonths:months,otbMonths:[months[1],months[2],months[3]],needsByMonthLine:workbook2314,paymentDays})
  expect(dues[0][2]).toBeCloseTo(903678.72517629724,2)
  expect(dues[0][3]).toBeCloseTo(3688101.2572606071,2)
  expect(dues[1][3]).toBeCloseTo(550846.61356971576,2)
  expect(dues[2][4]).toBeCloseTo(589740.78451125615,2)
  expect(dues[0][11]).toBeCloseTo(9549210.7649515569,2)
  expect(dues[1][11]).toBeCloseTo(6467124.2922861939,2)
  expect(dues[2][11]).toBeCloseTo(6021168.6542649455,2)
  const limits=[462032.53892181977,2851033.0397852324,6384147.800175309,11297257.986074075,14938182.397226086,16720386.902961947,20755771.08179503,21774208.05399843,24798958.97472105,23844841.471656375,24945811.635551855,29108133.670381937] // C613:N613, cache original
  const expectedDues=[[0,0,903678.7251762972,3688101.257260607,5417743.74228734,6084109.391104149,9549210.764951557,9549210.764951557,9549210.764951557,9549210.764951557,9549210.764951557,9549210.764951557],[0,0,0,550846.6135697158,2611294.5577572566,3860763.1173807457,4281143.952042915,6467124.292286194,6467124.292286194,6467124.292286194,6467124.292286194,6467124.292286194],[0,0,0,0,589740.7845112561,2835563.2896490586,4223593.026413351,4480389.544677865,6021168.654264946,6021168.654264946,6021168.654264946,6021168.654264946]]
  expectedDues.forEach((row,i)=>row.forEach((amount,j)=>expect(dues[i][j]).toBeCloseTo(amount,2)))
  const caps=calculateWorstCaseOtbCaps({source:"ZACARINI_2314",forecastStart:months[0],cashBuffer:0,worstFreeCash:limits,monthlyNeeds:workbook2314.map(r=>r.reduce((s,x)=>s+x,0)),cumulativeDues:dues})
  const expectedLimits=[462032.53892181977,2851033.0397852324,6384147.800175309,11297257.986074075,14938182.397226086,16720386.902961947,20755771.08179503,21774208.05399843,23844841.471656375,23844841.471656375,24945811.635551855,29108133.670381937]
  expectedLimits.forEach((amount,i)=>expect(caps.cumulativeLimits[i]).toBeCloseTo(amount,2))
  expect(caps.factors).toEqual([1,1,1])
  expect(caps.cashCaps[0]).toBeCloseTo(9549210.7649515569,2)
  expect(caps.cashCaps[1]).toBeCloseTo(6467124.292286193,2)
  expect(caps.cashCaps[2]).toBeCloseTo(6021168.6542649455,2)
 })
 it("bloqueia venda casada positiva sem subgrupo correspondente",()=>{
  expect(buildOtbAutomaticReference238({baseDate:"2026-11-24",preview:preview(),forecast:forecast(),references:refs,orders:openOrders(),tiedSales:{...tiedSales,entries:1,total:100,rows:[{name:"NAO CADASTRADO",month:months[1],amount:100,reason:"teste",updated:"2026-11-24"}]}}).state).toBe("indisponivel")
 })
})

it("reserva parcelas existentes antes da trava e não aumenta a verba por causa da reserva",()=>{
 const input={baseDate:"2026-11-24",preview:preview(),forecast:forecast(),references:refs,orders:openOrders(),tiedSales}
 const base=buildOtbAutomaticReference238(input)
 const stressed=buildOtbAutomaticReference238({...input,existingOrderCalendar:{state:"conectado",base:input.baseDate,itemCount:1,pendingValue:50000000,assumedArrivalItems:1,explicitArrivalItems:0,termsToReview:0,weeks:[],months:months.map((month,i)=>({month,amount:i===0?50000000:0,installments:i===0?1:0}))}})
 expect(base.state).toBe("referencia_parcial")
 expect(stressed.state).toBe("referencia_parcial")
 if(stressed.state!=="referencia_parcial")throw Error(stressed.reason)
 expect(stressed.cash.cashCaps).toEqual([0,0,0])
 expect(stressed.existingOrderReserve?.total).toBe(50000000)
 expect(stressed.authorizesPurchases).toBe(false)
 expect(buildOtbAutomaticReference238({...input,existingOrderCalendar:{state:"indisponivel",reason:"teste"}}).state).toBe("indisponivel")
})

it("despesas e investimentos ficam na reserva de caixa, não viram falta de subgrupo físico",()=>{
 const orders=openOrders()
 if(orders.state!=="conectado")throw Error("carteira ausente")
 orders.groups.push({name:"5.DESPESAS / FRETE",items:1,pending:1000,prior:1000,recorded:[0,0,0]},{name:"6.INVESTIMENTO / ATIVOS",items:1,pending:2000,prior:2000,recorded:[0,0,0]})
 orders.items+=2;orders.pending+=3000
 const input={baseDate:"2026-11-24",preview:preview(),forecast:forecast(),references:refs,orders,tiedSales}
 const calendar={state:"conectado" as const,base:input.baseDate,itemCount:orders.items,pendingValue:orders.pending,assumedArrivalItems:0,explicitArrivalItems:orders.items,termsToReview:0,weeks:[],months:months.map((month,i)=>({month,amount:i===0?orders.pending:0,installments:i===0?orders.items:0}))}
 const result=buildOtbAutomaticReference238({...input,existingOrderCalendar:calendar})
 if(result.state!=="referencia_parcial")throw Error(result.reason)
 expect(result.orderSummary.unmatchedSubgroups).toBe(0)
 expect(result.existingOrderReserve?.total).toBe(orders.pending)
 expect(result.orderSummary.unmappedItems).toBe(1)
 expect(result.limitations.join(" ")).toContain("despesas/investimentos")
 const incomplete=buildOtbAutomaticReference238({...input,existingOrderCalendar:{...calendar,itemCount:orders.items-1}})
 if(incomplete.state!=="referencia_parcial")throw Error(incomplete.reason)
 expect(incomplete.orderSummary.unmatchedSubgroups).toBe(2)
})

it("retroalimenta a necessidade de mercadoria do mês 2 com a compra efetivamente liberada no mês 1",()=>{
 const p=preview(),f=forecast()
 if(p.state!=="calculado"||f.state!=="simulado")throw Error("fixture indisponível")
 f.monthlyWorst=months.map(()=>-3000000)
 const result=buildOtbAutomaticReference238({baseDate:"2026-11-24",preview:p,forecast:f,references:refs,orders:openOrders(),tiedSales})
 if(result.state!=="referencia_parcial")throw Error(result.reason)
 const m2=result.result.months[1]
 const physicalNeed=m2.needMerchandise+m2.mpNeed
 // B619:B622 soma a necessidade que realmente consta em AB, mais casadas.
 // Todos os prazos vencem dentro do horizonte desta fixture.
 expect(result.cumulativeDues[1].at(-1)).toBeCloseTo(physicalNeed,2)
})
