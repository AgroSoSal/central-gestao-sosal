import {describe,it,expect} from "vitest"
import {seasonalExtension} from "./indicative-finance-2314"
import {withZacarini2314} from "./zacarini-2314-reference"
import {buildPartialCashSeries} from "./dashboard-cash-contracts"
import type {BankPositionRow} from "./otb-bank-readiness"
const history=[1,2,3,4].flatMap(l=>["vendido","saida"].map(visao=>({mes:"2026-11-01",linha:l,visao,venda_bruta:100*l,cmv:70*l,registros:1})))
describe("Extensão indicativa de caixa 2.3.14",()=>{
 it("completa somente novembro/27, preservando meta original",()=>{
  const x=seasonalExtension({start:"2026-12-01",references:withZacarini2314([]),plans:[],history,lastClosed:"2026-11-01"})
  expect(x?.months).toEqual([{target:"2027-11-01",source:"2026-11-01",fields:20}])
  expect(x?.values["2027-11-01"].fluxo_meta_comercial_mes).toBeUndefined()
  expect(x?.values["2027-11-01"].proj_faturamento_noventa).toBe(1000)
  expect(x?.values["2027-11-01"].fluxo_extra_saude_mes).toBe(0)
 })
 it("não presume histórico ou versão manual inconsistente",()=>{
  const input={start:"2026-12-01",references:withZacarini2314([]),history,lastClosed:"2026-11-01"}
  expect(seasonalExtension({...input,plans:null})).toBeNull()
  expect(seasonalExtension({...input,history:[],plans:[]})).toBeNull()
  expect(seasonalExtension({...input,plans:[{id:1,mes:"2027-11-01",valores:{},justificativa:"teste",registrado_em:"2026-12-01"}]})).toBeNull()
 })
 it("não converte posição incompleta em caixa disponível",()=>{
  const bank:BankPositionRow={conta_ref:"A",filial:"CG",banco:"X",data_corte_comum:"2026-11-20",data_ultimo_saldo:"2026-11-20",ultimo_saldo:100,data_saldo_base:"2026-11-20",saldo_base:100,data_arquivo:null,diferenca_arquivo:null,conciliado:false}
  expect(buildPartialCashSeries([bank],[],[],"2026-12-01",{reportedInventoryCount:14}).state).toBe("indisponivel")
 })
})
