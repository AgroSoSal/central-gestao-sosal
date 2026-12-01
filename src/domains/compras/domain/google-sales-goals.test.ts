import { describe, expect, it } from "vitest"
import { GOOGLE_META_SOURCES, googleMetaMonth, googleMetaAccumulated, googleMetaHorizon, type GoogleMetaRow } from "./google-sales-goals"
const rows: GoogleMetaRow[] = GOOGLE_META_SOURCES.map(fonte=>({competencia:"2026-11-01",fonte,importado_em:"2026-12-01",meta_total:100,meta_nutricao:20,meta_saude:30,meta_outros:20,meta_pastagem:30,vendedores_com_meta:1,vendedores_sem_meta:0,registros_revisar:0}))
describe("metas comerciais Google",()=>{
  it("soma sete fontes e permite consultar filial ou linha",()=>{
    expect(googleMetaMonth(rows,"2026-11-01").target).toBe(700)
    expect(googleMetaMonth(rows,"2026-11-01","CG").target).toBe(100)
    expect(googleMetaMonth(rows,"2026-11-01",undefined,2).target).toBe(210)
  })
  it("preserva subtotal sem calcular atingimento quando falta filial",()=>{
    const result=googleMetaMonth(rows.filter(r=>r.fonte!=="BDS"),"2026-11-01")
    expect(result.recorded).toBe(600)
    expect(result.target).toBeNull()
    expect(result.missing).toEqual(["BDS"])
  })
  it("bloqueia categorias aparentemente incompletas ou linhas suspeitas",()=>{
    expect(googleMetaMonth(rows.map(r=>({...r,meta_nutricao:0,meta_saude:0,meta_pastagem:0})),"2026-11-01").target).toBeNull()
    expect(googleMetaMonth(rows.map(r=>({...r,registros_revisar:1})),"2026-11-01").target).toBeNull()
  })
  it("não inventa meses faltantes no acumulado",()=>{
    expect(googleMetaAccumulated(rows,"2026-11")).toBeNull()
    expect(googleMetaAccumulated(rows.map(r=>({...r,competencia:"2026-01-01"})),"2026-01")).toBe(700)
  })
})

describe("cobertura comercial da Projeção 12M",()=>{
  it("inclui todas as competências atravessando o ano sem completar ausências",()=>{
    const result=googleMetaHorizon(rows,"2026-11-01")
    expect(result).toHaveLength(12)
    expect(result[0]).toMatchObject({competencia:"2026-11-01",target:700})
    expect(result[1]).toMatchObject({competencia:"2026-12-01",target:null,recorded:null,missing:[...GOOGLE_META_SOURCES]})
    expect(result[11].competencia).toBe("2027-10-01")
  })
  it("mantém subtotal distinto de meta consolidada e rejeita início inválido",()=>{
    const partial=googleMetaHorizon(rows.slice(0,6),"2026-11-01")[0]
    expect(partial.recorded).toBe(600)
    expect(partial.target).toBeNull()
    expect(googleMetaHorizon(rows,"2026-13-01")).toEqual([])
  })
})
