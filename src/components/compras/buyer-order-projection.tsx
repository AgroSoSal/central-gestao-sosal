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

function orderCount(value: unknown): number | null {
  const amount = cents(value)
  return amount !== null && amount % 100 === 0 ? amount / 100 : null
}

function orderEvidence(row: Record<string, unknown> | null, origin: "siscom" | "web") {
  const refs = row?.[origin + "_refs"]
  const entries = Array.isArray(refs) ? refs.slice(0, 3).flatMap(raw => {
    const r = record(raw)
    const amount = cents(r?.valor)
    if (typeof r?.id !== "string" || !r.id.trim() || amount === null) return []
    return [{ id:r.id, branch:typeof r.filial === "string" ? r.filial : "", amount }]
  }) : []
  return { orders:orderCount(row?.[origin + "_count"]), installments:orderCount(row?.[origin + "_installments"]),
    estimates:orderCount(row?.[origin + "_estimated"]), entries }
}

type OrderEvidence = ReturnType<typeof orderEvidence>
const counted = (count: number, singular: string, plural: string) => count + " " + (count === 1 ? singular : plural)

function EvidenceCell({ amount, evidence, origin, loading }: {
  amount: number | null; evidence: OrderEvidence; origin: "siscom" | "web"; loading: boolean
}) {
  if (amount === null) return <td className="p-3 text-right text-xs text-muted-foreground">{loading ? "—" : "Indisponível"}</td>
  return <td className="min-w-[185px] p-3 align-top text-right">
    <strong className="whitespace-nowrap tabular-nums">{money.format(amount / 100)}</strong>
    {evidence.orders === 0
      ? <p className="mt-1 text-xs text-muted-foreground">Nenhum vencimento encontrado</p>
      : evidence.orders !== null && <p className="mt-1 text-xs text-muted-foreground">
        {counted(evidence.orders, "pedido", "pedidos")}{evidence.installments === null ? "" : " · " + counted(evidence.installments, "parcela", "parcelas")}
      </p>}
    {!!evidence.estimates && <p className="mt-1 text-xs text-amber-800 dark:text-amber-200">{counted(evidence.estimates, "pedido com estimativa", "pedidos com estimativa")}</p>}
    {evidence.entries.length > 0 && <div className="mt-2 border-t border-border/70 pt-2 text-xs">
      <p className="mb-1 text-muted-foreground">{(evidence.orders ?? 0) > evidence.entries.length ? "Maiores valores do mês" : "Pedidos deste mês"}</p>
      <ul className="space-y-1">
        {evidence.entries.map(r => <li key={r.branch + "/" + r.id} className="flex flex-wrap justify-end gap-x-2">
          <span>{origin === "web" ? "Web #" + r.id : (r.branch ? r.branch + " · " : "") + "#" + r.id}</span>
          <span className="whitespace-nowrap font-medium tabular-nums">{money.format(r.amount / 100)}</span>
        </li>)}
      </ul>
    </div>}
  </td>
}

export function readBuyerOrderProjection(start: string, data: unknown) {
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
    return { key, label: monthLabel.format(new Date(key + "T12:00:00Z")), siscom, web, siscomEvidence:orderEvidence(row,"siscom"), webEvidence:orderEvidence(row,"web"),
      total: siscom === null || web === null ? null : siscom + web }
  })
  return {months,hasSiscom,stamp}
}

export function BuyerOrderProjection({ start, data, loading = false }: { start: string; data?: unknown; loading?: boolean }) {
  if (!/^20\d{2}-(0[1-9]|1[0-2])-01$/.test(start)) return <p role="status">Competência de compra indisponível.</p>
  const {months,hasSiscom,stamp} = readBuyerOrderProjection(start,data)
  const display = (value: number | null) => value === null
    ? <span className="text-xs font-normal text-muted-foreground">{loading ? "—" : "Indisponível"}</span>
    : money.format(value / 100)
  return <section className="erp-surface rounded-2xl p-5 sm:p-6" aria-labelledby="buyer-order-projection-title">
    <h2 id="buyer-order-projection-title" className="text-lg font-bold">Projeção de vencimentos dos pedidos</h2>
    <p className="mt-1 text-sm text-muted-foreground">Parcelas previstas no mês de vencimento, mesmo quando o pedido foi criado antes.</p>
    {loading && <p role="status" className="mt-3 flex items-center gap-2 text-sm text-muted-foreground"><LoaderCircle className="size-4 text-primary motion-safe:animate-spin" aria-hidden/>Carregando projeção de pedidos…</p>}
    {!loading && months.some(m => m.total === null) && <p role="status" className="mt-3 rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-sm">Sem as duas fontes confirmadas, o total do mês fica indisponível.</p>}
    <div className="mt-4 overflow-x-auto rounded-xl border" role="region" aria-label="Comparação de pedidos por mês" tabIndex={0}>
      <table className="erp-table w-full min-w-[590px] text-sm" aria-labelledby="buyer-order-projection-title">
        <thead className="bg-muted/50"><tr><th scope="col" className="p-3 text-left">Origem do pedido</th>{months.map(m => <th key={m.key} scope="col" className="whitespace-nowrap p-3 text-right">{m.label}</th>)}</tr></thead>
        <tbody className="divide-y divide-border">
          <tr>
            <th scope="row" className="p-3 align-top text-left font-medium">
              <span className="rounded-md bg-primary/10 px-2 py-1 font-semibold text-primary">SISCOM</span>
              <p className="mt-2 max-w-[240px] text-xs text-muted-foreground">Parcelas dos pedidos em aberto na carteira importada.</p>
            </th>
            {months.map(m => <EvidenceCell key={m.key} amount={m.siscom} evidence={m.siscomEvidence} origin="siscom" loading={loading}/>)}
          </tr>
          <tr>
            <th scope="row" className="p-3 align-top text-left font-medium">
              <span className="rounded-md bg-emerald-500/10 px-2 py-1 font-semibold text-emerald-800 dark:text-emerald-200">Pedidos web</span>
              <p className="mt-2 max-w-[240px] text-xs text-muted-foreground">Parcelas de pedidos internos na agenda, ainda não vinculados ao SISCOM.</p>
            </th>
            {months.map(m => <EvidenceCell key={m.key} amount={m.web} evidence={m.webEvidence} origin="web" loading={loading}/>)}
          </tr>
        </tbody>
        <tfoot className="border-t bg-primary/5"><tr><th scope="row" className="p-3 text-left">Total previsto</th>{months.map(m => <td key={m.key} className="whitespace-nowrap p-3 text-right font-bold tabular-nums">{display(m.total)}</td>)}</tr></tfoot>
      </table>
    </div>
    <p className="mt-4 text-xs text-muted-foreground">Pedidos web vinculados não entram duas vezes. A agenda usa estimativas quando faltam datas ou condições confirmadas. O total não é verba disponível nem autorização de compra.</p>
    {hasSiscom && stamp && <p className="mt-1 text-xs text-muted-foreground">Carteira SISCOM atualizada em {sourceDate.format(stamp)}.</p>}
  </section>
}
