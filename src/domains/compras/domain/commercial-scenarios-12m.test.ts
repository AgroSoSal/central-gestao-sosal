import {describe,it,expect} from "vitest"
import {seasonalSales,buildCommercialScenarios} from "./commercial-scenarios-12m"
const rows=(mes:string,v=100)=>[1,2,3,4].flatMap(linha=>["vendido","saida"].map(visao=>({mes,linha,visao,venda_bruta:visao==="vendido"?v:v/2,cmv:20,registros:5})))
describe("cenários comerciais 12M",()=>{
 it("usa o mês sazonal fechado mais recente e não soma vendido com saída",()=>{
  const result=seasonalSales([...rows("2025-01-01"),...rows("2026-01-01",200),...rows("2027-01-01",999)],"2026-11-01","2027-01-01")
  expect(result).toMatchObject({month:"2026-01-01",sold:800,delivered:400,cmv:80})
 })
 it("não usa mês aberto e informa a data da referência anterior",()=>{
  expect(seasonalSales([...rows("2025-12-01"),...rows("2026-12-01",900)],"2026-11-01","2027-12-01")?.month).toBe("2025-12-01")
 })
 it("não inventa linhas faltantes, duplicadas ou valores inválidos",()=>{
  const r=rows("2026-01-01")
  expect(seasonalSales(r.slice(1),"2026-11-01","2027-01-01")).toBeNull()
  expect(seasonalSales([...r,r[0]],"2026-11-01","2027-01-01")).toBeNull()
  expect(seasonalSales([...r,{...r[0],linha:0}],"2026-11-01","2027-01-01")).toBeNull()
  expect(seasonalSales(r.map(x=>({...x,cmv:null})),"2026-11-01","2027-01-01")).toBeNull()
 })
 it("mantém as metas oficiais ausentes mesmo com estimativa histórica",()=>{
  const h=buildCommercialScenarios({goals:[],history:rows("2026-01-01"),lastClosed:"2026-11-01",start:"2027-01-01",references:[],plans:[]})
  expect(h).toHaveLength(12)
  expect(h[0]).toMatchObject({target:null,recorded:null,planned:null,seasonal:{sold:400},authorizesPurchases:false})
  expect(h[1].seasonal).toBeNull()
 })
})
