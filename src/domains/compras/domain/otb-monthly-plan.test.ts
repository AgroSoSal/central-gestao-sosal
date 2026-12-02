import {describe,it,expect} from "vitest"
import {monthlyFields,validateMonthlyValues,plannedValue,addPlanMonths,assessMonthlyPlanHorizon,type MonthlyPlan} from "./otb-monthly-plan"
import type {DashboardReferenceRow} from "./dashboard-zacarini-237"
const ref:DashboardReferenceRow={codigo:"proj_faturamento_noventa",grupo:"projecao",dimensao:null,competencia:"2026-12-01",rotulo:"Receita",valor:100,unidade:"BRL",origem_aba:"Projeção 12M",origem_celula:"B8",versao:"2.3.8",situacao:"referencia"}
const vals=Object.fromEntries(monthlyFields.map(f=>[f.key,200]))
const plan:MonthlyPlan={id:1,mes:"2026-12-01",valores:vals,justificativa:"Teste",registrado_em:"2026-11-30"}
describe("premissas móveis versionadas",()=>{
 it("valida exatamente as 21 premissas sem confundir ausente com zero",()=>{expect(monthlyFields).toHaveLength(21);expect(validateMonthlyValues(vals)).toBe(true);expect(validateMonthlyValues({...vals,proj_entrega_noventa_linha_1:0})).toBe(false);expect(validateMonthlyValues({...vals,extra:1})).toBe(false);expect(validateMonthlyValues({...vals,fluxo_extra_saude_mes:0})).toBe(true)})
 it("substitui só competência e código autorizado",()=>{expect(plannedValue([ref],[plan],ref.codigo,ref.competencia)).toBe(200);expect(plannedValue([ref],[],ref.codigo,ref.competencia)).toBe(100);expect(plannedValue([ref],[plan],ref.codigo,"2027-01-01")).toBeNull();expect(plannedValue([ref],[plan,plan],ref.codigo,ref.competencia)).toBeNull()})
 it("mantém horizonte móvel",()=>expect(addPlanMonths("2026-12-01",11)).toBe("2027-11-01"))
})

describe("diagnóstico das premissas dos 12 meses",()=>{
 it("distingue versão completa de referência parcial e mês ausente",()=>{
  const result=assessMonthlyPlanHorizon([ref],[{...plan,mes:"2027-01-01"}],"2026-12-01")
  expect(result).toHaveLength(12)
  expect(result[0]).toMatchObject({source:"referencia",available:1,complete:false})
  expect(result[1]).toMatchObject({source:"versionado",available:21,complete:true,versionId:1})
  expect(result[2]).toMatchObject({source:"referencia",available:0,complete:false})
  expect(result[11].mes).toBe("2027-11-01")
 })
 it("não recorre a referência quando o cadastro falha ou contém versões inválidas",()=>{
  expect(assessMonthlyPlanHorizon([ref],null,"2026-12-01")[0]).toMatchObject({source:"indisponivel",available:0})
  expect(assessMonthlyPlanHorizon([ref],[plan,plan],"2026-12-01")[0]).toMatchObject({source:"invalido",available:0})
  expect(assessMonthlyPlanHorizon([ref],[{...plan,valores:{...vals,proj_entrega_noventa_linha_1:0}}],"2026-12-01")[0].complete).toBe(false)
  expect(assessMonthlyPlanHorizon([],[],"2026-13-01")).toEqual([])
 })
})
