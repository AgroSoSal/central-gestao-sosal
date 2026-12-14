import {describe,it,expect} from "vitest"
import {resolveFinancialPremises} from "./financial-premises-observed"
import {withZacarini2314} from "./zacarini-2314-reference"
import {dashboardReference} from "./dashboard-zacarini-237"
const base="2026-12-08",refs=withZacarini2314([])
const raw={data_base:base,inicio:"2026-09-01",fim_exclusivo:"2026-12-01",
 historico:["2026-09-01","2026-10-01","2026-11-01"].map(mes=>({mes,linhas:4,filiais:6,faturamento:1000000,despesas:80000,tributos:10000,pessoal:1100000})),
 prazos:[1,2,3,4].map(linha=>({linha,valor:100000,com_prazo:95000,pmp:linha===1?40.99:200,data_carteira:base}))}
const find=(r:ReturnType<typeof resolveFinancialPremises>,code:string)=>r.rows.find(x=>x.code===code)!
describe("premissas financeiras observadas",()=>{
 it("aumenta despesas quando necessário e não reduz impostos",()=>{
  const r=resolveFinancialPremises(base,refs,raw,null)
  expect(find(r,"despesas_pct").effective).toBe(.08)
  expect(find(r,"impostos_pct").effective).toBe(find(r,"impostos_pct").reference)
  expect(dashboardReference(r.references,"despesas_pct",null).valor).toBe(.08)
  expect(r.authorizesPurchases).toBe(false)
 })
 it("usa prazos menores apenas com amostra atual, sem alongar",()=>{
  const r=resolveFinancialPremises(base,refs,raw,null)
  expect(find(r,"prazo_pagamento_linha_1").effective).toBe(40)
  expect(find(r,"prazo_pagamento_linha_4").effective).toBe(146)
 })
 it("não altera referências originais e usa o percentual de 90/10 da Zacarini 2.3.14",()=>{
  const r=resolveFinancialPremises(base,refs,raw,null)
  expect(dashboardReference(refs,"otb_comprador_pct",null).valor).toBe(.9)
  expect(dashboardReference(r.references,"otb_comprador_pct",null).valor).toBe(.9)
  expect(find(r,"minimo_caixa").effective).toBe(1000000)
 })
 it("ignora prazos com cobertura insuficiente ou defasados",()=>{
  const r=resolveFinancialPremises(base,refs,{...raw,prazos:[{...raw.prazos[0],com_prazo:89999},{...raw.prazos[1],pmp:1,data_carteira:"2026-12-07"}]},null)
  expect(find(r,"prazo_pagamento_linha_1").effective).toBe(47)
  expect(find(r,"prazo_pagamento_linha_2").effective).toBe(73)
 })
 it("rejeita histórico parcial, inclusive campos nulos",()=>{
  const r=resolveFinancialPremises(base,refs,{...raw,historico:raw.historico.map((h,i)=>i===0?{...h,despesas:null}:h)},null)
  expect(find(r,"despesas_pct").observed).toBeNull()
  expect(find(r,"despesas_pct").effective).toBe(find(r,"despesas_pct").reference)
 })
 it("não substitui folha por gastos totais de pessoal",()=>{
  const r=resolveFinancialPremises(base,refs,raw,null)
  expect(find(r,"folha_mensal").observed).toBe(1100000)
  expect(find(r,"folha_mensal").effective).toBe(907919.19)
 })
 it("falha segura se RPC indisponível",()=>{
  const r=resolveFinancialPremises(base,refs,raw,{message:"erro"})
  expect(find(r,"despesas_pct").observed).toBeNull()
  expect(find(r,"prazo_pagamento_linha_1").effective).toBe(47)
  expect(r.warnings.length).toBeGreaterThan(0)
 })
})
