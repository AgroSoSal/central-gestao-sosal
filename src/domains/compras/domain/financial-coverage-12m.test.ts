import {describe,it,expect} from "vitest"
import {auditBankCoverage,financeReferenceHorizon} from "./financial-coverage-12m"
describe("cobertura financeira sem dupla contagem",()=>{
 it("separa dívida de 2026 de orçamento 2027 sem preencher ausências",()=>{
  const rows=financeReferenceHorizon([{tipo:"dividas_2026",data_ref:"2026-12-01",dados:{mes:"2026-12-01",juros:-10,amortizacao:-90,captacoes:0,servico:-100,fluxo:-100}},{tipo:"orcamento_2027",data_ref:"2027-01-01",dados:{mes:"2027-01-01",investimentos:-50,financeiras:-15}}],"2026-12-01")
  expect(rows).toHaveLength(12)
  expect(rows[0]).toMatchObject({debtNet:-100,funding:0,investments:null})
  expect(rows[1]).toMatchObject({debtNet:null,investments:-50,financialExpense:-15})
  expect(rows[2]).toMatchObject({debtNet:null,investments:null})
 })
 it("rejeita duplicatas e totais inconsistentes",()=>{
  const r={tipo:"dividas_2026",data_ref:"2026-12-01",dados:{mes:"2026-12-01",juros:-10,amortizacao:-90,captacoes:0,servico:-100,fluxo:-99}}
  expect(financeReferenceHorizon([r],"2026-12-01")[0].debtNet).toBeNull()
  expect(financeReferenceHorizon([r,r],"2026-12-01")[0].interest).toBeNull()
 })
 it("distingue reenvio sem movimento de extrato desatualizado e conciliação",()=>{
  const a={referencia_tecnica:"a",numero_conta:"a",data_ultimo_saldo:"2026-11-25",data_importacao_local:"2026-11-25",situacao_carga:"REENVIO_IDENTICO_CONFIRMADO",saldo_informado_siscom:"100",conciliado_com_banco:false}
  const rows=auditBankCoverage([a,{...a,referencia_tecnica:"b",situacao_carga:"CARGA_ANTERIOR"}],"2026-12-01",2)
  expect(rows).toMatchObject({completeInventory:true,identified:2,currentEvidence:1,reconciled:0,authorizesPurchases:false})
  expect(rows.rows.map(r=>r.status)).toEqual(["conciliar","atualizar_arquivo"])
  expect(auditBankCoverage([a,a],"2026-12-01",2).completeInventory).toBe(false)
  expect(auditBankCoverage([{...a,saldo_informado_siscom:null}],"2026-12-01",1).rows[0].status).toBe("saldo_ausente")
 })
})
