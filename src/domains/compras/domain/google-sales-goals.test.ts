import { describe, expect, it } from "vitest"
import { GOOGLE_META_SOURCES, googleMetaMonth, googleMetaAccumulated, type GoogleMetaRow } from "./google-sales-goals"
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
