"use client"

import { useMemo, useState } from "react"
import type { AttendanceProduct } from "./atendimento-fornecedor"
import { isPurchaseCatalogMerchandise } from "./purchase-catalog-autocomplete"

export type SupplierAnalysisRow = {
  product: AttendanceProduct
  curve: "A" | "B" | "C" | null
  marginPercent: number | null
  suggestedQuantity: number | null
  stock: number | null
  pending: number | null
  sold90: number | null
  coverageDays: number | null
}

const columns = [
  ["code", "Código"], ["description", "Produto"], ["brand", "Marca"], ["group", "Grupo / subgrupo"],
  ["curve", "ABC da lista"], ["marginPercent", "Margem"], ["stock", "Estoque"], ["pending", "Ped. pendente"],
  ["sold90", "Vendas 90d"], ["coverageDays", "Cobertura"], ["suggestedQuantity", "Sugestão"],
] as const

type Column = typeof columns[number][0]
const initialFilters = { query: "", brand: "", group: "", curve: "", minMargin: "", maxMargin: "", suggestion: "", minQuantity: "", maxQuantity: "" }
const collator = new Intl.Collator("pt-BR", { numeric: true, sensitivity: "base" })
const format = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 1 })
const normalize = (value: string) => value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("pt-BR")
const numberFilter = (value: string) => value.trim() && Number.isFinite(Number(value)) ? Number(value) : null
const display = (value: number | null, suffix = "") => value === null ? "—" : format.format(value) + suffix
const pageSize = 20
const fieldClass = "w-full rounded-md border border-slate-300 bg-white px-2.5 py-2 text-sm text-slate-900"

function value(row: SupplierAnalysisRow, column: Column) {
  switch (column) {
    case "code": return row.product.produto_cod
    case "description": return row.product.descricao
    case "brand": return row.product.marca
    case "group": return row.product.grupo_subgrupo
    default: return row[column]
  }
}

export function SupplierPurchaseAnalysis({ rows, supplierName, complete, addedCodes, onAdd }: {
  rows: readonly SupplierAnalysisRow[]
  supplierName: string
  complete: boolean
  addedCodes: readonly string[]
  onAdd: (product: AttendanceProduct) => void
}) {
  const [filters, setFilters] = useState(initialFilters)
  const [page, setPage] = useState(0)
  const [sort, setSort] = useState<{ column: Column; descending: boolean }>({ column: "description", descending: false })
  const added = useMemo(() => new Set(addedCodes), [addedCodes])
  const brands = useMemo(() => [...new Set(rows.flatMap(({ product }) => product.marca ? [product.marca] : []))].sort(collator.compare), [rows])
  const groups = useMemo(() => [...new Set(rows.flatMap(({ product }) => product.grupo_subgrupo ? [product.grupo_subgrupo] : []))].sort(collator.compare), [rows])
  const min = numberFilter(filters.minMargin)
  const max = numberFilter(filters.maxMargin)
  const minQuantity = numberFilter(filters.minQuantity), maxQuantity = numberFilter(filters.maxQuantity)
  const invalidQuantity = (minQuantity!==null&&minQuantity<0)||(maxQuantity!==null&&maxQuantity<0)||(minQuantity!==null&&maxQuantity!==null&&minQuantity>maxQuantity)
  const invalidMargin = min !== null && max !== null && min > max
  const results = useMemo(() => {
    if (invalidMargin||invalidQuantity) return []
    const query = normalize(filters.query.trim())
    return rows.filter(row =>
      (!query || normalize(`${row.product.produto_cod} ${row.product.descricao ?? ""}`).includes(query)) &&
      (!filters.brand || row.product.marca === filters.brand) &&
      (!filters.group || row.product.grupo_subgrupo === filters.group) &&
      (!filters.curve || (row.curve ?? "unknown") === filters.curve) &&
      (min === null || (row.marginPercent !== null && row.marginPercent >= min)) &&
      (max === null || (row.marginPercent !== null && row.marginPercent <= max)) &&
      (minQuantity === null || row.suggestedQuantity!==null&&row.suggestedQuantity>=minQuantity) &&
      (maxQuantity === null || row.suggestedQuantity!==null&&row.suggestedQuantity<=maxQuantity) &&
      (!filters.suggestion ||
        (filters.suggestion === "unknown" ? row.suggestedQuantity === null :
          row.suggestedQuantity !== null && (filters.suggestion === "yes" ? row.suggestedQuantity > 0 : row.suggestedQuantity <= 0)))
    ).sort((a, b) => {
      const left = value(a, sort.column)
      const right = value(b, sort.column)
      if (left === null) return right === null ? collator.compare(a.product.produto_cod, b.product.produto_cod) : 1
      if (right === null) return -1
      const compare = typeof left === "number" && typeof right === "number" ? left - right : collator.compare(String(left), String(right))
      return compare * (sort.descending ? -1 : 1) || collator.compare(a.product.produto_cod, b.product.produto_cod)
    })
  }, [filters, invalidMargin, invalidQuantity, max, min, minQuantity, maxQuantity, rows, sort])
  const pageCount = Math.max(1, Math.ceil(results.length / pageSize))
  const currentPage = Math.min(page, pageCount - 1)
  const pageStart = currentPage * pageSize
  const visible = results.slice(pageStart, pageStart + pageSize)
  const change = (key: keyof typeof filters, next: string) => { setFilters(previous => ({ ...previous, [key]: next })); setPage(0) }
  const reset = () => { setFilters(initialFilters); setPage(0) }

  return <section aria-label="Análise de estoque do fornecedor" className="space-y-3 rounded-xl border border-slate-200 bg-white p-4">
    <div>
      <h3 className="font-semibold text-slate-900">Análise de estoque · {supplierName}</h3>
      <p className="mt-1 text-sm text-slate-600">A consulta não altera o pedido. Use “Adicionar” para trazer um produto. O traço indica dado indisponível. A curva ABC considera o lucro bruto de 90 dias dos itens carregados, não a classificação oficial do Siscom.</p>
      {!complete && <p role="status" className="mt-2 rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-900">Lista parcial: a análise não cobre todos os produtos do fornecedor. Os filtros valem apenas para os itens carregados.</p>}
    </div>
    <fieldset className="grid grid-cols-2 gap-2 rounded-lg bg-slate-50 p-3 text-xs font-medium text-slate-700 md:grid-cols-4 xl:grid-cols-8">
      <legend className="px-1">Filtrar produtos</legend>
      <label className="col-span-2 space-y-1"><span>Produto ou código</span><input className={fieldClass} type="search" value={filters.query} onChange={e => change("query", e.target.value)} placeholder="Nome ou código" /></label>
      <label className="space-y-1"><span>Marca</span><select className={fieldClass} value={filters.brand} onChange={e => change("brand", e.target.value)}><option value="">Todas</option>{brands.map(brand => <option key={brand}>{brand}</option>)}</select></label>
      <label className="space-y-1"><span>Grupo / subgrupo</span><select className={fieldClass} value={filters.group} onChange={e => change("group", e.target.value)}><option value="">Todos</option>{groups.map(group => <option key={group}>{group}</option>)}</select></label>
      <label className="space-y-1"><span>Curva ABC da lista</span><select className={fieldClass} value={filters.curve} onChange={e => change("curve", e.target.value)}><option value="">Todas</option><option>A</option><option>B</option><option>C</option><option value="unknown">Indisponível</option></select></label>
      <label className="space-y-1"><span>Margem mín. (%)</span><input className={fieldClass} type="number" step="any" value={filters.minMargin} onChange={e => change("minMargin", e.target.value)} /></label>
      <label className="space-y-1"><span>Margem máx. (%)</span><input className={fieldClass} type="number" step="any" value={filters.maxMargin} onChange={e => change("maxMargin", e.target.value)} /></label>
      <label className="space-y-1"><span>Sugestão</span><select className={fieldClass} value={filters.suggestion} onChange={e => change("suggestion", e.target.value)}><option value="">Todas</option><option value="yes">Com sugestão</option><option value="no">Sem sugestão</option><option value="unknown">Indisponível</option></select></label>
      <label className="space-y-1"><span>Sugestão mín. (un.)</span><input className={fieldClass} type="number" min="0" step="any" value={filters.minQuantity} onChange={e=>change("minQuantity",e.target.value)} /></label>
      <label className="space-y-1"><span>Sugestão máx. (un.)</span><input className={fieldClass} type="number" min="0" step="any" value={filters.maxQuantity} onChange={e=>change("maxQuantity",e.target.value)} /></label>
      <button type="button" onClick={reset} className="justify-self-start rounded-md border border-slate-300 bg-white px-3 py-1.5">Limpar filtros</button>
    </fieldset>
    {invalidQuantity && <p role="alert" className="text-sm text-red-800">Confira os limites da sugestão: use números não negativos e mínimo menor ou igual ao máximo.</p>}
    {invalidMargin && <p role="alert" className="text-sm text-red-800">A margem mínima não pode ser maior que a máxima.</p>}
    <div tabIndex={0} role="region" aria-label="Tabela de produtos do fornecedor" className="max-h-[38rem] overflow-auto rounded-lg border border-slate-200">
      <table className="w-full min-w-[68rem] text-left text-xs tabular-nums text-slate-800">
        <thead className="sticky top-0 z-10 bg-slate-100 text-slate-900 shadow-sm"><tr>
          {columns.map(([column, label]) => <th key={column} scope="col" className="whitespace-nowrap px-2 py-2" aria-sort={sort.column === column ? sort.descending ? "descending" : "ascending" : undefined}>
            <button type="button" className="text-left font-semibold hover:underline" onClick={() => { setSort({ column, descending: sort.column === column && !sort.descending }); setPage(0) }}>{label}{sort.column === column && <span aria-hidden="true"> {sort.descending ? "↓" : "↑"}</span>}</button>
          </th>)}
          <th scope="col" className="px-2 py-2">Pedido</th>
        </tr></thead>
        <tbody className="divide-y divide-slate-100">
          {visible.map(row => {
            const p = row.product
            const isAdded = added.has(p.produto_cod)
            const eligible = isPurchaseCatalogMerchandise(p)
            const canAdd = eligible && !isAdded && added.size < 40
            const action = isAdded ? "Adicionado" : !eligible ? "Não elegível" : added.size >= 40 ? "Limite de 40" : "Adicionar"
            return <tr key={p.produto_cod} className="odd:bg-white even:bg-slate-50 hover:bg-sky-50/70">
              <td className="whitespace-nowrap px-2 py-2 font-mono">{p.produto_cod}</td>
              <th scope="row" className="min-w-52 px-2 py-2 font-medium">{p.descricao ?? "—"}</th>
              <td className="px-2 py-2">{p.marca ?? "—"}</td><td className="px-2 py-2">{p.grupo_subgrupo ?? "—"}</td>
              <td className="px-2 py-2">{row.curve ?? "—"}</td><td className="px-2 py-2">{display(row.marginPercent, "%")}</td>
              <td className="px-2 py-2">{display(row.stock)}</td><td className="px-2 py-2">{display(row.pending)}</td>
              <td className="px-2 py-2">{display(row.sold90)}</td><td className="whitespace-nowrap px-2 py-2">{display(row.coverageDays, " d")}</td>
              <td className="px-2 py-2 font-semibold">{display(row.suggestedQuantity)}</td>
              <td className="px-2 py-2"><button type="button" disabled={!canAdd} aria-label={`${action}: ${p.produto_cod}`} onClick={() => onAdd(p)} className="whitespace-nowrap rounded-md border border-slate-300 px-2 py-1 font-semibold enabled:bg-white enabled:hover:border-blue-600 enabled:hover:text-blue-700 disabled:border-transparent disabled:text-slate-600">{action}</button></td>
            </tr>
          })}
          {!visible.length && <tr><td colSpan={columns.length + 1} className="px-3 py-5 text-sm text-slate-600">{filters === initialFilters && rows.length === 0 ? "Nenhum produto carregado." : "Nenhum produto corresponde aos filtros."}</td></tr>}
        </tbody>
      </table>
    </div>
    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
      <span aria-live="polite">{results.length ? `${pageStart + 1}–${pageStart + visible.length} de ${results.length}` : "0 produtos"}{results.length !== rows.length && ` (${rows.length} carregados)`}</span>
      {pageCount > 1 && <div className="flex items-center gap-2">
        <button type="button" disabled={currentPage === 0} onClick={() => setPage(currentPage - 1)} className="rounded border px-2 py-1 disabled:opacity-50">Anterior</button>
        <span>Página {currentPage + 1} de {pageCount}</span>
        <button type="button" disabled={currentPage + 1 === pageCount} onClick={() => setPage(currentPage + 1)} className="rounded border px-2 py-1 disabled:opacity-50">Próxima</button>
      </div>}
    </div>
  </section>
}
