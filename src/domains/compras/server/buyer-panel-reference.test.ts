import {describe,expect,it} from "vitest"
import {calculateOtb} from "@/domains/compras/domain/otb-calculation"
import {makeBuyerPanelReference,readBuyerPanelReference} from "./buyer-panel-reference"

const start="2027-01-01"
const now=new Date("2026-12-09T19:14:00Z")
const months=calculateOtb({source:"QA",baseDate:"2026-12-09",months:[start,"2027-02-01","2027-03-01"],cashCaps:[10000,10000,10000],mpNeeds:[0,0,0],buyerShare:0.85,subgroups:[1,2,3,4].map(i=>({line:"Linha "+i,name:"Grupo "+i,kind:"S",openingStock:1000,priorOrders:0,forecastCost:[1000,1000,1000],targetStock:[1000,1000,1000],curveAShare:1,alreadyRecorded:[0,0,0],tiedSalesApproved:[0,0,0]}))}).months

describe("última projeção válida do painel",()=>{
 it("preserva as três competências com a hora real do cálculo",()=>{
  const entry=makeBuyerPanelReference(start,months,now)
  expect(readBuyerPanelReference(entry,start,new Date(now.getTime()+120_000))).toEqual(entry)
  expect(entry.calculatedAt).toBe(now.toISOString())
 })
 it("não grava mês ausente, repetido, incorreto ou inválido como resultado completo",()=>{
  for(const invalid of [[],months.slice(0,2),[months[0],months[1],months[1]],[...months.slice(0,2),{...months[2],cashCap:NaN}]]){
   expect(()=>makeBuyerPanelReference(start,invalid,now)).toThrow()
  }
  expect(()=>makeBuyerPanelReference("2026-12-01",months,now)).toThrow()
 })
 it("não reaproveita competência diferente, data futura ou resultado com mais de 48 horas",()=>{
  const entry=makeBuyerPanelReference(start,months,now)
  expect(readBuyerPanelReference(entry,"2027-02-01",now)).toBeNull()
  expect(readBuyerPanelReference(entry,start,new Date(now.getTime()-1))).toBeNull()
  expect(readBuyerPanelReference(entry,start,new Date(now.getTime()+49*3_600_000))).toBeNull()
 })
})
