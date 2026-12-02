export const GOOGLE_META_SOURCES = ["AN","BDS","CG","CX","PG","RIO","COMERCIAL"] as const
export type GoogleMetaRow = {
  competencia: string; fonte: string; importado_em: string
  meta_total: number | string | null
  meta_saude: number | string | null; meta_nutricao: number | string | null
  meta_outros: number | string | null; meta_pastagem: number | string | null
  vendedores_com_meta: number | string; vendedores_sem_meta: number | string; registros_revisar: number | string
}
const fields = ["meta_nutricao","meta_saude","meta_outros","meta_pastagem"] as const
const numeric = (v: unknown): number | null => {
  if (v === null || v === undefined || v === "") return null
  const n = Number(v)
  return Number.isFinite(n) && n >= 0 ? n : null
}
export function googleMetaMonth(rows: readonly GoogleMetaRow[], date: string, source?: string, line?: number) {
  const expected: readonly string[] = source ? [source] : GOOGLE_META_SOURCES
  const selected = rows.filter(r => r.competencia === date && expected.includes(r.fonte))
  const field = line === undefined ? "meta_total" : fields[line-1]
  const values = selected.map(r => numeric(field ? r[field] : null))
  const recorded = values.some(v => v !== null) ? values.reduce<number>((sum,v)=>sum+(v??0),0) : null
  const missing = expected.filter(s => selected.filter(r=>r.fonte===s).length!==1)
  const review = selected.some(r => Number(r.registros_revisar)>0 || Number(r.vendedores_sem_meta)>0 || Number(r.vendedores_com_meta)<=0 ||
    fields.filter(f => (numeric(r[f])??0)>0).length < 2)
  const complete = missing.length===0 && !review && values.every(v=>v!==null)
  return { recorded, target: complete ? recorded : null, missing, review }
}
export function googleMetaAccumulated(rows: readonly GoogleMetaRow[], month: string, source?: string, line?: number): number | null {
  const [year,end] = month.split("-").map(Number)
  if (!Number.isInteger(year)||!Number.isInteger(end)||end<1||end>12) return null
  let total=0
  for(let m=1;m<=end;m++){
    const value=googleMetaMonth(rows,`${year}-${String(m).padStart(2,"0")}-01`,source,line).target
    if(value===null)return null
    total+=value
  }
  return total
}

/** Cobertura comercial do horizonte de 12 competências. Metas não são previsão
 * de caixa nem autorização de compras. Ausência permanece nula. */
export function googleMetaHorizon(rows: readonly GoogleMetaRow[], firstMonth: string) {
  if (!/^20\d{2}-(0[1-9]|1[0-2])-01$/.test(firstMonth)) return []
  const [year, month] = firstMonth.split("-").map(Number)
  return Array.from({ length: 12 }, (_, i) => {
    const competencia = new Date(Date.UTC(year, month - 1 + i, 1)).toISOString().slice(0,10)
    return { competencia, ...googleMetaMonth(rows, competencia) }
  })
}
