import {describe,it,expect} from "vitest"
import {withZacarini2314,zacarini2314ReferenceRows,zacarini2314Parameters} from "./zacarini-2314-reference"
import {dashboardReference,type DashboardReferenceRow} from "./dashboard-zacarini-237"
import {assessMonthlyPlanHorizon,plannedValue,monthlyFields} from "./otb-monthly-plan"
describe("referência Compras Zacarini 2.3.14",()=>{
 const refs=withZacarini2314([])
 it("reproduz valores da planilha sem alterar saldo aprovado",()=>{
  expect(dashboardReference(refs,"minimo_caixa",null)).toMatchObject({valor:1000000,estado:"referencia",origem:"Fluxo de Caixa!B7 · Zacarini 2.3.14"})
  expect(zacarini2314Parameters.mpFinalDde).toBe(35)
  expect(zacarini2314Parameters.buyerShare).toBe(.9)
  expect(dashboardReference(refs,"proj_faturamento_noventa","2026-12-01").valor).toBeCloseTo(10095997.065307485,2)
  expect(dashboardReference(refs,"fluxo_meta_comercial_mes","2027-03-01").valor).toBe(11841708)
  expect(zacarini2314ReferenceRows.every(r=>r.situacao==="referencia")).toBe(true)
 })
 it("não mistura meses legados nem inventa novembro de 2027",()=>{
  const old={...refs.find(r=>r.codigo==="proj_faturamento_noventa")!,versao:"2.3.7",competencia:"2027-11-01",valor:123}
  const combined=withZacarini2314([old])
  expect(dashboardReference(combined,old.codigo,old.competencia).valor).toBeNull()
  const horizon=assessMonthlyPlanHorizon(combined,[],"2026-12-01")
  expect(horizon.filter(m=>m.complete)).toHaveLength(11)
  expect(horizon[11].available).toBe(1)
 })
 it("mantém entradas versionadas do Supabase acima da referência",()=>{
  const values=Object.fromEntries(monthlyFields.map(f=>[f.key,100]))
  expect(plannedValue(refs,[{id:1,mes:"2027-01-01",valores:values,justificativa:"Revisão",registrado_em:"2026-12-01"}],"proj_faturamento_noventa","2027-01-01")).toBe(100)
 })
 it("preserva outros indicadores da configuração anterior",()=>{
  const old:DashboardReferenceRow={...refs[0],codigo:"meta_linha_1",versao:"2.3.7",competencia:"2027-01-01",valor:987}
  expect(dashboardReference(withZacarini2314([old]),old.codigo,old.competencia).valor).toBe(987)
 })
})
