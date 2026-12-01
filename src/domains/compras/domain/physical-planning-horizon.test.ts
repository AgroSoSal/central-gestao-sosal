import {describe,it,expect} from "vitest"
import {physicalPlanningHorizon} from "./physical-planning-horizon"
import {withZacarini2314} from "./zacarini-2314-reference"
describe("planejamento físico independente",()=>{
 it("usa 7 competências completas sem preencher o mês financeiro ausente",()=>{
  const r=physicalPlanningHorizon("2026-12-01",withZacarini2314([]),[])
  expect(r?.months).toEqual(["2026-12-01","2027-01-01","2027-02-01","2027-03-01","2027-04-01","2027-05-01","2027-06-01"])
  expect(r?.cmv[1][0]).toBeCloseTo(943815.861466,2)
  expect(r?.authorizesPurchases).toBe(false)
 })
 it("não completa série ausente nem usa configuração sem fonte",()=>{
  expect(physicalPlanningHorizon("2027-06-01",withZacarini2314([]),[])).toBeNull()
  expect(physicalPlanningHorizon("2026-12-01",withZacarini2314([]),null)).toBeNull()
 })
})
