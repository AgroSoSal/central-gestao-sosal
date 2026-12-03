import { describe, expect, it } from "vitest"
import { parseQaSnapshot, summarizeQa } from "./qa-summary"
const date="2026-12-03T12:15:00+00:00"
const input={dia:"2026-12-03",executado_em:date,alertas:2,cargas:[{tabela:"vendas",registros:12,registrados:12,diferenca:0,atualizado_em:date,situacao:"ok"},{tabela:"lotes",registros:7,registrados:6,diferenca:1,atualizado_em:date,situacao:"divergencia"}],chaves_candidatas:[{tabela:"lotes",grupos:1,excedentes:2}],recencia_rpa:[{fonte:"titulos_abertos",ultimo:null}],historico:[]}
describe("Central de Qualidade",()=>{
  it("summarizes records without hiding alerts",()=>{
    const parsed=parseQaSnapshot(input)
    expect(parsed.success).toBe(true)
    if(parsed.success) expect(summarizeQa(parsed.data)).toEqual({records:19,reconciled:1,extraRows:2,alerts:2})
  })
  it("rejects missing and malformed data",()=>{
    expect(parseQaSnapshot(null).success).toBe(false)
    expect(parseQaSnapshot({...input,alertas:-1}).success).toBe(false)
    expect(parseQaSnapshot({...input,cargas:[{...input.cargas[0],situacao:"unknown"}]}).success).toBe(false)
  })
  it("retains missing source dates instead of inventing a zero",()=>{
    const parsed=parseQaSnapshot(input)
    if(parsed.success) expect(parsed.data.recencia_rpa[0].ultimo).toBeNull()
    else throw new Error("Invalid fixture")
  })
})
