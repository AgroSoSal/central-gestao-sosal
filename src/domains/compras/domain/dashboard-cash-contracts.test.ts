import { describe, expect, it } from "vitest"
import { applyAuditedCash, buildPartialCashSeries, type ContractedWeek } from "./dashboard-cash-contracts"
import type { BankPositionRow, ContractedMonth } from "./otb-bank-readiness"

const today = "2026-11-19"
const banks: BankPositionRow[] = [{
  conta_ref: "BDS 1234", filial: "Bandeirantes", banco: "PENDENTE_IDENTIFICACAO",
  data_corte_comum: "2026-11-11", data_ultimo_saldo: "2026-11-18",
  ultimo_saldo: 1300, data_saldo_base: "2026-11-11", saldo_base: 1000,
  data_arquivo: "2026-11-18", diferenca_arquivo: 0, conciliado: false,
}]
const weeks: ContractedWeek[] = Array.from({ length: 26 }, (_, i) => {
  const start = new Date("2026-11-19T12:00:00Z")
  start.setUTCDate(start.getUTCDate() + i * 7)
  const end = new Date(start)
  end.setUTCDate(end.getUTCDate() + 6)
  return {
    inicio: start.toISOString().slice(0,10), fim: end.toISOString().slice(0,10),
    receber_identificado: 20, pagar_identificado: i === 1 ? 600 : 10,
    titulos_receber: 1, titulos_pagar: 1, ultima_importacao_pagar: "2026-11-19T12:00:00Z",
  }
})
const months: ContractedMonth[] = Array.from({ length: 12 }, (_, i) => {
  const start = new Date("2026-11-01T12:00:00Z")
  start.setUTCMonth(start.getUTCMonth() + i)
  return { mes: start.toISOString().slice(0,10), receber_identificado: 100,
    pagar_identificado: i === 1 ? 900 : 50, titulos_receber: 1, titulos_pagar: 1,
    saldo_contratado_identificado: 0, ultima_importacao_pagar: "2026-11-19T12:00:00Z" }
})

describe("caixa identificado · prévia informativa", () => {
  it("separa saldo bancário histórico de valores de títulos, sem produzir saldo final falso", () => {
    const r = buildPartialCashSeries(banks, weeks, months, today)
    expect(r.state).toBe("parcial")
    expect(r.base).toBe("2026-11-11")
    expect(r.openingCash).toBe(1000)
    expect(r.weeklyReceivables.slice(0, 2)).toEqual([20, 20])
    expect(r.weeklyPayables.slice(0, 2)).toEqual([10, 600])
    expect(r.monthlyReceivables.slice(0, 2)).toEqual([100, 100])
    expect(r.monthlyPayables.slice(0, 2)).toEqual([50, 900])
    expect(r.receivables13).toBe(260)
    expect(r.payables13).toBe(720)
    expect(r.receivables12).toBe(1200)
    expect(r.payables12).toBe(1450)
    expect(r.net12).toBe(-250)
    expect("end12" in r).toBe(false)
    expect("minimum13" in r).toBe(false)
    expect(r.warning).toContain("sem vendas, folha, despesas e compras futuras")
  })
  it("não monta número quando fontes faltam, têm datas duplicadas ou totais inválidos", () => {
    expect(buildPartialCashSeries(banks, weeks.slice(0,25), months, today).state).toBe("indisponivel")
    expect(buildPartialCashSeries(banks, weeks, [months[0], ...months.slice(0,11)], today).state).toBe("indisponivel")
    expect(buildPartialCashSeries(banks, [{ ...weeks[0], pagar_identificado: -10 }, ...weeks.slice(1)], months, today).state).toBe("indisponivel")
    expect(buildPartialCashSeries([{ ...banks[0], diferenca_arquivo: 10 }], weeks, months, today).state).toBe("indisponivel")
  })
})

it("aceita todos os últimos saldos com datas ISO válidas mesmo sem conciliação formal",()=>{
 const out=buildPartialCashSeries([{...banks[0],diferenca_arquivo:10}],weeks,months,today,{reportedInventoryCount:1})
 expect(out.state).toBe("parcial")
 expect(out.openingCash).toBe(1300)
 expect(out.openingBasis).toBe("ultimos_saldos_informados")
 expect(out.warning).toContain("Não é posição conciliada")
})

it("usa saldo conservador somente quando todos os arquivos atuais estão auditados",()=>{
 const base=buildPartialCashSeries(banks,weeks,months,today,{reportedInventoryCount:1})
 const source={data_base:today,gerencial_disponivel:true,contas:1,auditadas:1,saldo_gerencial:1100,divergencias_arquivo:1,data_gerencial_mais_antiga:"2026-11-18",certificado:false}
 const out=applyAuditedCash(base,source,today,1)
 expect(out.openingCash).toBe(1100)
 expect(out.openingBasis).toBe("extratos_auditados_conservador")
 expect(out.warning).toContain("Não é conciliação")
 expect(out.weeklyPayables).toEqual(base.weeklyPayables)
 expect(applyAuditedCash(base,{...source,auditadas:0},today,1)).toEqual(base)
 expect(applyAuditedCash(base,{...source,saldo_gerencial:null},today,1)).toEqual(base)
 expect(applyAuditedCash(base,{...source,data_base:"2026-11-18"},today,1)).toEqual(base)
})
