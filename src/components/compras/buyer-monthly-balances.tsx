import { CalendarDays, CircleAlert } from "lucide-react"
import { workbookBuyerMonthBalance } from "@/domains/compras/domain/automatic-purchase-preview"
import type { OtbMonth } from "@/domains/compras/domain/otb-calculation"
import { BuyerOtbFreshnessNotice, type BuyerOtbFreshness } from "./buyer-otb-freshness"
import { readBuyerOrderProjection } from "./buyer-order-projection"

const money = new Intl.NumberFormat("pt-BR", { style:"currency", currency:"BRL" })
const compact = new Intl.NumberFormat("pt-BR", { notation:"compact", maximumFractionDigits:1 })
const shortMonth = new Intl.DateTimeFormat("pt-BR", {month:"short",timeZone:"UTC"})
type ProjectionMonth = ReturnType<typeof readBuyerOrderProjection>["months"][number]

export function monthlyBuyerBalance(month:OtbMonth|undefined, {siscom,web,total}:ProjectionMonth) {
  let budget: number|null=null
  let recorded: number|null=null
  let balance: number|null=null
  let review=false
  let repeatsRecorded=false
  if(month) {
    try {
      const reference=workbookBuyerMonthBalance(month)
      budget=reference.budgetCents
      recorded=reference.recordedCents
      balance=reference.balanceCents
      review=reference.review
      repeatsRecorded=reference.repeatsRecorded
    }catch{/* Keep valid order sources visible even when the budget is unavailable. */}
  }
  return {budget,siscom,web,total,recorded,balance,review,repeatsRecorded}
}
type BalanceRow = ReturnType<typeof monthlyBuyerBalance> & {key:string; label:string}
const series=[
  {id:"budget",name:"OTB",tone:"text-sky-700 dark:text-sky-300",mark:"rounded-full"},
  {id:"recorded",name:"Gravado na competência",tone:"text-amber-700 dark:text-amber-300",mark:"rounded-[2px]",dash:"6 5"},
  {id:"balance",name:"Saldo de referência",tone:"text-teal-700 dark:text-teal-300",mark:"rounded-[2px] rotate-45"},
] as const

export function balanceChartScale(amounts:readonly number[]) {
  const min=Math.min(0,...amounts), max=Math.max(0,...amounts)
  const rough=Math.max(1,(max-min)/4)
  const power=10**Math.floor(Math.log10(rough))
  const step=Math.max(1,Math.ceil(power*([1,2,2.5,5,10].find(n=>n*power>=rough)??10)))
  const high=Math.max(step,Math.ceil(max/step)*step),low=Math.floor(min/step)*step
  const top=(value:number)=>100*(high-value)/(high-low)
  const ticks=Array.from({length:1+(high-low)/step},(_,i)=>high-i*step)
  return {ticks,ticksTop:ticks.map(top),top,hasNegative:min<0}
}

const monthAxisX=[5,50,95]
const smallMoney=new Intl.NumberFormat("pt-BR",{maximumFractionDigits:2})

function BalanceChart({rows}:{rows:BalanceRow[]}) {
  const amounts=series.flatMap(s=>rows.map(r=>r[s.id])).filter((value):value is number=>value!==null)
  if(!amounts.length)return null
  const {ticks,ticksTop,top,hasNegative}=balanceChartScale(amounts)
  return <figure className="erp-surface overflow-hidden rounded-2xl border border-border">
    <figcaption className="flex flex-wrap items-center justify-between gap-x-5 gap-y-3 border-b border-border/80 px-4 py-3.5 sm:px-6">
      <div>
        <h3 className="text-base font-bold tracking-tight">Evolução nos três meses</h3>
        <p className="mt-0.5 text-xs text-muted-foreground">OTB, pedidos gravados e saldo por competência · valores em R$</p>
      </div>
      <ul className="flex flex-wrap gap-1.5 text-xs font-medium">
        {series.map(s=><li key={s.id} className="inline-flex items-center gap-1.5 rounded-md border border-border bg-muted/35 px-2.5 py-1.5">
          <span aria-hidden className={`inline-block size-2 shrink-0 bg-current ${s.mark} ${s.tone}`}/>{s.name}
        </li>)}
      </ul>
    </figcaption>
    <div className="mx-3 mb-3 mt-6 grid grid-cols-[3.25rem_minmax(0,1fr)] grid-rows-[9.25rem_1.75rem] gap-x-2 sm:mx-6 sm:grid-cols-[4rem_minmax(0,1fr)] sm:grid-rows-[10.75rem_1.75rem] sm:gap-x-3"
      role="img" aria-label="Gráfico de linhas da verba, dos pedidos e do saldo nos três meses. Os valores exatos estão nos cartões abaixo.">
      <div aria-hidden className="relative text-right text-[11px] font-medium tabular-nums text-muted-foreground sm:text-xs">
        {ticks.map((v,i)=><span key={v} className={`absolute right-0 -translate-y-1/2 whitespace-nowrap ${v===0?"font-bold text-foreground":""}`} style={{top:`${ticksTop[i]}%`}}>
          {v===0?"0":Math.abs(v)<100000?smallMoney.format(v/100):compact.format(v/100)}
        </span>)}
      </div>
      <div data-plot aria-hidden className="relative min-w-0">
        {hasNegative&&<div data-negative-zone className="pointer-events-none absolute inset-x-0 bottom-0 rounded-b-md bg-rose-500/[0.05] dark:bg-rose-500/10" style={{top:`${top(0)}%`}}/>}
        {ticks.map((v,i)=><div key={v} data-line={v===0?"zero":"guide"} title={v===0?"Linha de zero":undefined} className={`pointer-events-none absolute inset-x-0 border-t ${v===0?"border-dashed border-muted-foreground/65":"border-border/70"}`} style={{top:`${ticksTop[i]}%`}}/>)}
        {rows.map((r,i)=><div key={r.key} className="pointer-events-none absolute inset-y-0 border-l border-border/55" style={{left:`${monthAxisX[i]}%`}}/>)}
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="pointer-events-none absolute inset-0 h-full w-full overflow-visible">
          {series.map(s=><g key={s.id} className={s.tone} data-series={s.id}>
            {rows.slice(1).map((r,i)=>{
              const before=rows[i][s.id], after=r[s.id]
              return before===null||after===null?null:<line key={r.key} x1={monthAxisX[i]} y1={top(before)} x2={monthAxisX[i+1]} y2={top(after)} stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" vectorEffect="non-scaling-stroke" strokeDasharray={"dash" in s?s.dash:undefined}/>
            })}
          </g>)}
        </svg>
        {series.flatMap(s=>rows.map((r,i)=>{
          const amount=r[s.id]
          return amount===null?null:<span key={s.id+r.key} title={s.name+" · "+r.label+": "+money.format(amount/100)} className={`absolute size-2.5 -translate-x-1/2 -translate-y-1/2 border-2 border-background bg-current ${s.mark} ${s.tone}`} style={{left:`${monthAxisX[i]}%`,top:`${top(amount)}%`}}/>
        }))}
      </div>
      <div aria-hidden className="relative col-start-2 flex text-xs font-semibold text-foreground">
        {rows.map((r,i)=><span key={r.key} className="absolute top-2 -translate-x-1/2 whitespace-nowrap" style={{left:`${monthAxisX[i]}%`}}>{shortMonth.format(new Date(r.key+"T12:00:00Z"))}</span>)}
      </div>
    </div>
  </figure>
}


export function BuyerMonthlyBalances({start,months,projection,loading=false,freshness}:{
  start:string; months:readonly OtbMonth[]; projection?:unknown; loading?:boolean; freshness?:BuyerOtbFreshness
}) {
  if(!/^20\d{2}-(0[1-9]|1[0-2])-01$/.test(start))return null
  const rows=readBuyerOrderProjection(start,projection).months.map(due=>({
    key:due.key,label:due.label,...monthlyBuyerBalance(months.find(m=>m.month===due.key),due),
  }))
  const display=(cents:number|null)=>cents===null?(loading?"—":"Indisponível"):money.format(cents/100)
  return <section aria-labelledby="compras-saldos-titulo" className="space-y-3">
    <div>
      <h2 id="compras-saldos-titulo" className="text-xl font-bold">Saldo de referência da OTB</h2>
      <p className="mt-1 text-sm text-muted-foreground">Como na planilha: verba do comprador menos os pedidos gravados na competência da compra.</p>
    </div>
    {loading&&<p role="status" className="text-sm text-muted-foreground">Calculando saldos…</p>}
    {freshness&&<BuyerOtbFreshnessNotice {...freshness} withOrders/>}
    <BalanceChart rows={rows}/>
    <div className="grid gap-3 md:grid-cols-3">
      {rows.map(r=>{
        const tone=r.balance===null||r.balance===0?"text-foreground":r.balance<0?"text-red-700 dark:text-red-300":"text-emerald-800 dark:text-emerald-300"
        return <article key={r.key} className="erp-surface min-w-0 rounded-2xl border border-border p-5">
          <h3 className="flex items-center gap-2 text-sm font-bold text-foreground"><CalendarDays size={16} aria-hidden className="text-primary"/>{r.label}</h3>
          <p className="mt-3 text-xs font-semibold text-muted-foreground">Saldo de referência</p>
          <p className={`mt-1 break-words text-2xl font-bold tabular-nums ${tone}`}>{display(r.balance)}</p>
          {r.balance!==null&&r.balance<0&&<p className="mt-1 text-xs font-semibold text-red-700 dark:text-red-300">Gravados acima da verba do comprador</p>}
          {r.repeatsRecorded&&<p className="mt-1 text-xs text-amber-800 dark:text-amber-200">A fórmula da planilha pode descontar novamente um gravado já considerado no limite de linha. Não use este saldo para aprovar pedidos.</p>}
          {r.review&&<p className="mt-2 flex items-center gap-1 text-xs font-semibold text-amber-800 dark:text-amber-200"><CircleAlert size={14} aria-hidden/>Requer revisão da OTB</p>}
          <dl className="mt-4 space-y-2 border-t pt-3 text-xs">
            {([
              ["Verba do comprador",r.budget],
              ["Já gravado na competência",r.recorded],
              ["Agenda · pedidos SISCOM",r.siscom],
              ["Agenda · pedidos Web sem vínculo",r.web],
              ["Agenda · total SISCOM + Web",r.total],
            ] as const).map(([label,value],i)=><div key={label} className={`flex flex-wrap items-baseline justify-between gap-x-2 ${i===4?"border-t pt-2 font-bold":""}`}><dt>{label}</dt><dd className="font-semibold tabular-nums">{display(value)}</dd></div>)}
          </dl>
        </article>
      })}
    </div>
    <p className="text-xs text-muted-foreground">A agenda não é descontada do saldo de referência: ela segue a data de pagamento. Os pedidos Web vinculados ao SISCOM não aparecem duas vezes na agenda. Nenhum cartão autoriza compras.</p>
  </section>
}
