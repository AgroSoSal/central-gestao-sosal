import { CalendarDays, CircleAlert } from "lucide-react"
import { buyerBudgetForMonth238 } from "@/domains/compras/domain/automatic-purchase-preview"
import type { OtbMonth } from "@/domains/compras/domain/otb-calculation"
import { readBuyerOrderProjection } from "./buyer-order-projection"

const money = new Intl.NumberFormat("pt-BR", { style:"currency", currency:"BRL" })
const compact = new Intl.NumberFormat("pt-BR", { notation:"compact", maximumFractionDigits:1 })
const shortMonth = new Intl.DateTimeFormat("pt-BR", {month:"short",timeZone:"UTC"})
type ProjectionMonth = ReturnType<typeof readBuyerOrderProjection>["months"][number]

export function monthlyBuyerBalance(month:OtbMonth|undefined, {siscom,web,total}:ProjectionMonth) {
  let budget: number|null=null
  let review=false
  if(month) {
    try {
      const reference=buyerBudgetForMonth238(month)
      const cents=Math.round(reference.buyerTotal*100)
      budget=Number.isSafeInteger(cents)?cents:null
      review=reference.protectedAboveCashCap || (month.mpNeed>0&&!month.materialBuyer)
    }catch{/* Keep valid order sources visible even when the budget is unavailable. */}
  }
  return {budget,siscom,web,total,balance:budget===null||total===null?null:budget-total,review}
}
type BalanceRow = ReturnType<typeof monthlyBuyerBalance> & {key:string; label:string}
const series=[
  {id:"budget",name:"Verba indicativa",tone:"text-sky-700 dark:text-sky-300"},
  {id:"total",name:"Pedidos SISCOM + Web",tone:"text-amber-700 dark:text-amber-300",dash:"7 4"},
  {id:"balance",name:"Saldo projetado",tone:"text-teal-700 dark:text-teal-300"},
] as const

function BalanceChart({rows}:{rows:BalanceRow[]}) {
  const amounts=series.flatMap(s=>rows.map(r=>r[s.id])).filter((value):value is number=>value!==null)
  if(!amounts.length)return null
  const min=Math.min(0,...amounts), max=Math.max(0,...amounts)
  const pad=Math.max((max-min)*.10,100)
  const low=min<0?min-pad:0
  const high=max+pad
  const width=600, height=216, left=83, right=width-43, top=20, bottom=height-39
  const x=(i:number)=>left+i*(right-left)/2
  const y=(amount:number)=>bottom-(amount-low)/(high-low)*(bottom-top)
  const ticks=[max>0?max:null,0,min<0?min:null].filter((v):v is number=>v!==null)
  return <figure className="erp-surface rounded-2xl border border-border p-4 sm:p-5">
    <figcaption className="flex flex-wrap items-baseline justify-between gap-2">
      <h3 className="text-sm font-bold">Evolução nos três meses</h3>
      <p className="text-xs text-muted-foreground">Valores em reais</p>
    </figcaption>
    <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1.5 text-xs">
      {series.map(s=><li key={s.id} className="inline-flex items-center gap-1.5"><span aria-hidden className={`w-5 border-t-2 border-current ${s.tone} ${"dash" in s?"border-dashed":""}`}/>{s.name}</li>)}
    </ul>
    <svg viewBox={`0 0 ${width} ${height}`} className="mt-2 block h-auto w-full sm:h-[225px]" role="img" aria-label="Gráfico de linhas da verba, dos pedidos e do saldo nos três meses. Os valores exatos estão nos cartões abaixo.">
      {ticks.map(v=><g key={v} className="text-muted-foreground" data-line={v===0?"zero":"guide"}>
        <line x1={left-3} x2={right+15} y1={y(v)} y2={y(v)} stroke="currentColor" opacity={v===0?.65:.30} strokeDasharray={v===0?"4 4":undefined}>{v===0&&<title>Linha de zero</title>}</line>
        <text x={left-10} y={y(v)+4} textAnchor="end" fill="currentColor" fontSize="16">{v===0?"R$ 0":compact.format(v/100)}</text>
      </g>)}
      {series.map(s=><g key={s.id} className={s.tone} data-series={s.id}>
        {rows.slice(1).map((r,i)=>{
          const before=rows[i][s.id], after=r[s.id]
          return before===null||after===null?null:<line key={r.key} x1={x(i)} y1={y(before)} x2={x(i+1)} y2={y(after)} stroke="currentColor" strokeWidth={3} strokeDasharray={"dash" in s?s.dash:undefined}/>
        })}
        {rows.map((r,i)=>{
          const amount=r[s.id]
          return amount===null?null:<circle key={r.key} cx={x(i)} cy={y(amount)} r={4.5} fill="currentColor" stroke="var(--background)" strokeWidth={1}><title>{s.name} · {r.label}: {money.format(amount/100)}</title></circle>
        })}
      </g>)}
      {rows.map((r,i)=><text key={r.key} x={x(i)} y={height-10} textAnchor="middle" fill="currentColor" className="text-muted-foreground" fontSize="17">{shortMonth.format(new Date(r.key+"T12:00:00Z"))}</text>)}
    </svg>
    <p className="text-xs text-muted-foreground">A linha de zero separa saldo positivo de negativo. Mês sem dados aparece sem ponto na série correspondente.</p>
  </figure>
}

export function BuyerMonthlyBalances({start,months,projection,loading=false}:{
  start:string; months:readonly OtbMonth[]; projection?:unknown; loading?:boolean
}) {
  if(!/^20\d{2}-(0[1-9]|1[0-2])-01$/.test(start))return null
  const rows=readBuyerOrderProjection(start,projection).months.map(due=>({
    key:due.key,label:due.label,...monthlyBuyerBalance(months.find(m=>m.month===due.key),due),
  }))
  const display=(cents:number|null)=>cents===null?(loading?"—":"Indisponível"):money.format(cents/100)
  return <section aria-labelledby="compras-saldos-titulo" className="space-y-3">
    <div>
      <h2 id="compras-saldos-titulo" className="text-xl font-bold">Saldo projetado de compras</h2>
      <p className="mt-1 text-sm text-muted-foreground">Verba indicativa do mês menos os vencimentos projetados de SISCOM + Web no mesmo mês. A base dos pedidos é a mesma da tabela de vencimentos.</p>
    </div>
    {loading&&<p role="status" className="text-sm text-muted-foreground">Calculando saldos projetados…</p>}
    <BalanceChart rows={rows}/>
    <div className="grid gap-3 md:grid-cols-3">
      {rows.map(r=>{
        const tone=r.balance===null||r.balance===0?"text-foreground":r.balance<0?"text-red-700 dark:text-red-300":"text-emerald-800 dark:text-emerald-300"
        return <article key={r.key} className="erp-surface min-w-0 rounded-2xl border border-border p-5">
          <h3 className="flex items-center gap-2 text-sm font-bold text-foreground"><CalendarDays size={16} aria-hidden className="text-primary"/>{r.label}</h3>
          <p className="mt-3 text-xs font-semibold text-muted-foreground">Saldo projetado</p>
          <p className={`mt-1 break-words text-2xl font-bold tabular-nums ${tone}`}>{display(r.balance)}</p>
          {r.balance!==null&&r.balance<0&&<p className="mt-1 text-xs font-semibold text-red-700 dark:text-red-300">Vencimentos acima da verba</p>}
          {r.review&&<p className="mt-2 flex items-center gap-1 text-xs font-semibold text-amber-800 dark:text-amber-200"><CircleAlert size={14} aria-hidden/>Requer revisão da OTB</p>}
          <dl className="mt-4 space-y-2 border-t pt-3 text-xs">
            {([
              ["Verba indicativa",r.budget],
              ["SISCOM",r.siscom],
              ["Pedidos Web sem vínculo",r.web],
              ["Total a descontar · SISCOM + Web",r.total],
            ] as const).map(([label,value],i)=><div key={label} className={`flex flex-wrap items-baseline justify-between gap-x-2 ${i===3?"border-t pt-2 font-bold":""}`}><dt>{label}</dt><dd className="font-semibold tabular-nums">{display(value)}</dd></div>)}
          </dl>
        </article>
      })}
    </div>
    <p className="text-xs text-muted-foreground">Comparação de planejamento, não saldo financeiro aprovado. A verba segue a competência da OTB e pode considerar pedidos já registrados; a agenda abaixo segue o vencimento. Pedidos Web vinculados ao SISCOM não entram duas vezes na agenda.</p>
  </section>
}
