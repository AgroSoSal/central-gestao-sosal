import { CalendarDays, CircleAlert } from "lucide-react"
import { buyerBudgetForMonth238, buyerDecisionReference, type BuyerCommitment } from "@/domains/compras/domain/automatic-purchase-preview"
import type { OtbMonth } from "@/domains/compras/domain/otb-calculation"
import { addPlanMonths } from "@/domains/compras/domain/otb-monthly-plan"

const money = new Intl.NumberFormat("pt-BR", { style:"currency", currency:"BRL" })
const period = new Intl.DateTimeFormat("pt-BR", { month:"short",year:"numeric",timeZone:"UTC" })
const monthPattern = /^20\d{2}-(0[1-9]|1[0-2])-01$/
const cents = (amount:number) => Math.round(amount * 100)
const add = (amounts: number[]) => amounts.reduce((sum, amount) => sum + cents(amount), 0) / 100

export function monthlyBuyerBalance(month:OtbMonth, commitments:BuyerCommitment[]|null) {
  try {
    const budget = buyerBudgetForMonth238(month)
    const decision = buyerDecisionReference(month,commitments,true)
    return {budget:budget.buyerTotal, recorded:add([month.recorded,month.mpRecorded]), web:decision ? add(decision.lines.map(l=>l.committed)) : null,
      balance:decision ? add(decision.lines.map(l=>l.available)) : null,
      review:budget.protectedAboveCashCap || (month.mpNeed>0&&!month.materialBuyer)}
  } catch {
    return {budget:null,recorded:null,web:null,balance:null,review:false}
  }
}

export function BuyerMonthlyBalances({start,months,commitments,loading=false}:{
  start:string; months:readonly OtbMonth[]; commitments:BuyerCommitment[]|null; loading?:boolean
}) {
  if(!monthPattern.test(start))return null
  const display = (amount:number|null|undefined) => amount === null || amount === undefined ? (loading?"—":"Indisponível") : money.format(amount)
  return <section aria-labelledby="compras-saldos-titulo" className="space-y-3">
    <div>
      <h2 id="compras-saldos-titulo" className="text-xl font-bold">Saldo indicativo de compras</h2>
      <p className="mt-1 text-sm text-muted-foreground">A verba da OTB já considera o SISCOM. Para calcular o saldo, descontamos dela apenas os pedidos web ainda não vinculados, pela competência de compra.</p>
    </div>
    {loading&&<p role="status" className="text-sm text-muted-foreground">Calculando saldos projetados…</p>}
    <div className="grid gap-3 md:grid-cols-3">
      {[0,1,2].map(offset=>{
        const key=addPlanMonths(start,offset)
        const month=months.find(m=>m.month===key)
        const value=month?monthlyBuyerBalance(month,commitments?.filter(c=>c.competencia===key)??null):null
        const tone=value?.balance===undefined||value.balance===null||value.balance===0?"text-foreground":
          value.balance<0?"text-red-700 dark:text-red-300":value.review?"text-amber-800 dark:text-amber-200":"text-emerald-800 dark:text-emerald-300"
        return <article key={key} className="erp-surface min-w-0 rounded-2xl border border-border p-5">
          <h3 className="flex items-center gap-2 text-sm font-bold text-foreground"><CalendarDays size={16} aria-hidden className="text-primary"/>{period.format(new Date(key+"T12:00:00Z"))}</h3>
          <p className="mt-3 text-xs font-semibold text-muted-foreground">Saldo indicativo</p>
          <p className={`mt-1 break-words text-2xl font-bold tabular-nums ${tone}`}>{display(value?.balance)}</p>
          {value?.review&&<p className="mt-2 flex items-center gap-1 text-xs font-semibold text-amber-800 dark:text-amber-200"><CircleAlert size={14} aria-hidden/>Requer revisão da OTB</p>}
          <dl className="mt-4 space-y-2 border-t pt-3 text-xs">
            <div className="flex flex-wrap items-baseline justify-between gap-x-2"><dt>Verba após SISCOM</dt><dd className="font-semibold tabular-nums">{display(value?.budget)}</dd></div>
            <div className="flex flex-wrap items-baseline justify-between gap-x-2"><dt>Pedidos web a descontar</dt><dd className="font-semibold tabular-nums">{display(value?.web)}</dd></div>
            <div className="flex flex-wrap items-baseline justify-between gap-x-2 text-muted-foreground"><dt>SISCOM já refletido na OTB</dt><dd className="font-semibold tabular-nums">{display(value?.recorded)}</dd></div>
          </dl>
        </article>
      })}
    </div>
    <p className="text-xs text-muted-foreground">O saldo não é caixa disponível e não autoriza compras. Os vencimentos da tabela abaixo seguem a data de pagamento prevista e não são abatidos novamente.</p>
  </section>
}
