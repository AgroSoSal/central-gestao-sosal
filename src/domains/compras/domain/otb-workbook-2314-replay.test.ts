import {execFileSync} from "node:child_process"
import {describe,it,expect,beforeAll} from "vitest"
import {buildOtbSubgroupPreview} from "./otb-subgroup-preview"
import {buildOtbAutomaticReference238,type AutomaticInput238} from "./otb-automatic-reference-238"
import {calculateFreeCashForOtb238} from "./otb-free-cash-reconciliation-238"
import {buyerBudgetForMonth238,workbookBuyerMonthBalance} from "./automatic-purchase-preview"
import type {DashboardReferenceRow} from "./dashboard-zacarini-237"

type ExpectedMonth={forecastCost:number;targetStock:number;forwardDailyCost:number;openingStock:number;need:number;released:number;recorded:number;freeBalance:number;excess:number}
type Replay = Pick<AutomaticInput238,"baseDate"|"forecast"|"orders"|"tiedSales"> & {
 previewInput:Parameters<typeof buildOtbSubgroupPreview>[0];
 refs:{paymentDays:number[];cashBuffer:number;materialConsumption:number};
 expected:{rows:Record<string,{kind:string;months:ExpectedMonth[]}>;rawMaterial:string;buyerShare:number;
 freeCash:number[];refunds:Record<"noventa"|"plano"|"historico",number[]>;cashCaps:number[];dues:number[][];need:number[];
 released:number[];buyer:number[];buyerLines:number[][];recorded:number[]};
}
const workbook=process.env.OTB_REFERENCE_XLSX
const ref=(codigo:string,valor:number):DashboardReferenceRow=>({codigo,valor,rotulo:codigo,
 grupo:"replay",dimensao:null,competencia:null,unidade:"",origem_aba:"Projeção 12M",origem_celula:"A1",situacao:"referencia",versao:"2.3.14"})

describe.skipIf(!workbook)("Replay privado da Zacarini 2.3.14 com as mesmas entradas",()=>{
 let source:Replay
 beforeAll(()=>{
  // No private workbook data or identifiers are printed or committed.
  source=JSON.parse(execFileSync("python3",["scripts/extract-otb-2314-replay.py",workbook!],{maxBuffer:4*1024*1024}).toString())
 },45000)

 function compare(label:string,pairs:readonly [number,number][]){
  const deltas=pairs.map(([actual,expected])=>Math.abs(actual-expected))
  expect(deltas.every(Number.isFinite),label+" tem valor inválido").toBe(true)
  const misses=deltas.filter(v=>v>0.01)
  expect(misses.length,label+" · "+deltas.length+" conferências; maior desvio "+Math.max(...deltas).toFixed(4)).toBe(0)
 }
 it("reproduz a recomposição de caixa C604:N613, inclusive a devolução rateada",()=>{
  const result=calculateFreeCashForOtb238(source.forecast,source.refs.paymentDays)
  const pairs: [number,number][]=result.freeCashForOtb.map((v,i)=>[v,source.expected.freeCash[i]])
  for(const k of ["noventa","plano","historico"] as const)
   result.returnedPaymentsByScenario[k].forEach((v,i)=>pairs.push([v,source.expected.refunds[k][i]]))
  compare("Caixa recomposto",pairs)
 })
 it("refaz previsão por subgrupo, MP, teto, verba e saldo pelos valores de entrada da versão",()=>{
  const preview=buildOtbSubgroupPreview(source.previewInput)
  if(preview.state!=="calculado")throw new Error(preview.reason)
  const forecastPairs:[number,number][]=[]
  preview.rows.filter(r=>r.name!==source.expected.rawMaterial&&r.kind!=="N").forEach(r=>{
   if(!r.months)throw Error("Sem previsão para um subgrupo de referência")
   const expected=source.expected.rows[r.name].months
   r.months.forEach((m,i)=>{
    forecastPairs.push([m.forecastCost,expected[i].forecastCost],[m.forwardDailyCost!,expected[i].forwardDailyCost])
   })
  })
  compare("CMV e custo futuro por subgrupo",forecastPairs)
  const references=source.refs.paymentDays.map((d,i)=>ref("prazo_pagamento_linha_"+(1+i),d))
  references.push(ref("otb_caixa_extra_diretoria",source.refs.cashBuffer),ref("otb_mp_consumo",source.refs.materialConsumption))
  const out=buildOtbAutomaticReference238({...source,preview,references})
  if(out.state!=="referencia_parcial")throw Error(out.reason)
  const aggregatePairs:[number,number][]=[], detailPairs:[number,number][]=[]
  out.cumulativeDues.forEach((arr,i)=>arr.forEach((n,j)=>aggregatePairs.push([n,source.expected.dues[i][j]])))
  out.result.months.forEach((m,i)=>{
   const b=buyerBudgetForMonth238(m),s=workbookBuyerMonthBalance(m),expected=source.expected
   aggregatePairs.push([m.totalNeed,expected.need[i]],[m.cashCap,expected.cashCaps[i]],[m.releasedTotal,expected.released[i]],
    [b.buyerTotal,expected.buyer[i]],[s.balanceCents/100,expected.buyer[i]-expected.recorded[i]])
   for(let j=0;j<4;j++)aggregatePairs.push([b.lines.find(l=>l.line==="Linha "+(1+j))?.buyer??NaN,expected.buyerLines[i][j]])
   for(const row of m.subgroups){
    const e=expected.rows[row.name].months[i]
    detailPairs.push([row.openingStock,e.openingStock],[row.need,e.need],[row.released,e.released],
      [row.freeBalance,e.freeBalance],[row.excess,e.excess])
   }
   const e=expected.rows[expected.rawMaterial].months[i]
   detailPairs.push([m.mpNeed,e.need],[m.mpReleased,e.released],[m.materialBuyer?.openingStock??NaN,e.openingStock])
  })
  expect(detailPairs).toHaveLength(Object.values(source.expected.rows).filter(r=>r.kind==="S").length*15-6)
  compare("Subgrupos e matéria-prima",detailPairs)
  compare("Teto, parcelas e verba comprador",aggregatePairs)
 })
})
