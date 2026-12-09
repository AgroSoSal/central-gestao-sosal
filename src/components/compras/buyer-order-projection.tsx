import { LoaderCircle } from "lucide-react"
import { addPlanMonths } from "@/domains/compras/domain/otb-monthly-plan"

const money = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" })
const monthLabel = new Intl.DateTimeFormat("pt-BR", { month: "short", year: "numeric", timeZone: "UTC" })
const sourceDate = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeZone: "America/Campo_Grande" })

function record(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : null
}

function cents(value: unknown): number | null {
  if (typeof value !== "number" && (typeof value !== "string" || !/^\d+(\.\d{1,2})?$/.test(value))) return null
  const amount = Number(value)
  const scaled = Math.round(amount * 100)
  return amount >= 0 && Number.isSafeInteger(scaled) && scaled <= 1e14 ? scaled : null
}

export function BuyerOrderProjection({ start, data, loading = false }: { start: string; data?: unknown; loading?: boolean }) {
  if (!/^20\d{2}-(0[1-9]|1[0-2])-01$/.test(start)) return <p role="status">Competência de compra indisponível.</p>
  const source = record(data)
  const stamp = typeof source?.siscom_atualizado_em === "string" ? new Date(source.siscom_atualizado_em) : null
  const hasSiscom = !!stamp && Number.isFinite(stamp.getTime())
  const rows = Array.isArray(source?.rows) ? source.rows.map(record) : []
  const months = [0, 1, 2].map(offset => {
    const key = addPlanMonths(start, offset)
    const matches = rows.filter(row => row?.competencia === key)
    const row = matches.length === 1 ? matches[0] : null
    const siscom = hasSiscom ? cents(row?.siscom) : null
    const web = cents(row?.web)
    return { key, label: monthLabel.format(new Date(key + "T12:00:00Z")), siscom, web,
      total: siscom === null || web === null ? null : siscom + web }
  })
  const display = (value: number | null) => value === null
    ? <span className="text-xs font-normal text-muted-foreground">{loading ? "—" : "Indisponível"}</span>
    : money.format(value / 100)
  return <section className="erp-surface rounded-2xl p-5 sm:p-6" aria-labelledby="buyer-order-projection-title">
    <h2 id="buyer-order-projection-title" className="text-lg font-bold">Projeção de pedidos por competência</h2>
    <p className="mt-1 text-sm text-muted-foreground">Valores dos pedidos nos mesmos três meses da verba indicativa, não por vencimento.</p>
    {loading && <p role="status" className="mt-3 flex items-center gap-2 text-sm text-muted-foreground"><LoaderCircle className="size-4 text-primary motion-safe:animate-spin" aria-hidden/>Carregando projeção de pedidos…</p>}
    {!loading && months.some(m => m.total === null) && <p role="status" className="mt-3 rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-sm">Sem as duas fontes confirmadas, o total do mês fica indisponível.</p>}
    <div className="mt-4 overflow-x-auto rounded-xl border" role="region" aria-label="Comparação de pedidos por mês" tabIndex={0}>
      <table className="erp-table w-full min-w-[590px] text-sm" aria-labelledby="buyer-order-projection-title">
        <thead className="bg-muted/50"><tr><th scope="col" className="p-3 text-left">Origem do pedido</th>{months.map(m => <th key={m.key} scope="col" className="whitespace-nowrap p-3 text-right">{m.label}</th>)}</tr></thead>
        <tbody className="divide-y divide-border">
          <tr><th scope="row" className="p-3 text-left font-medium">SISCOM · pedidos em aberto</th>{months.map(m => <td key={m.key} className="whitespace-nowrap p-3 text-right tabular-nums">{display(m.siscom)}</td>)}</tr>
          <tr><th scope="row" className="p-3 text-left font-medium">Pedidos web · ainda não vinculados</th>{months.map(m => <td key={m.key} className="whitespace-nowrap p-3 text-right tabular-nums">{display(m.web)}</td>)}</tr>
        </tbody>
        <tfoot className="border-t bg-primary/5"><tr><th scope="row" className="p-3 text-left">Total previsto</th>{months.map(m => <td key={m.key} className="whitespace-nowrap p-3 text-right font-bold tabular-nums">{display(m.total)}</td>)}</tr></tfoot>
      </table>
    </div>
    <p className="mt-4 text-xs text-muted-foreground">O web sai da soma quando é vinculado ao SISCOM. No SISCOM, não entram pedidos marcados para segurar ou cancelar. Os valores não são verba disponível nem autorização de compra.</p>
    {hasSiscom && stamp && <p className="mt-1 text-xs text-muted-foreground">Carteira SISCOM atualizada em {sourceDate.format(stamp)}.</p>}
  </section>
}
