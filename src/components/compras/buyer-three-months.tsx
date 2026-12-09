import {LoaderCircle} from "lucide-react"
import {buyerBudgetForMonth238} from "@/domains/compras/domain/automatic-purchase-preview"
import type {OtbMonth} from "@/domains/compras/domain/otb-calculation"
import {addPlanMonths} from "@/domains/compras/domain/otb-monthly-plan"

import {BuyerOtbFreshnessNotice,type BuyerOtbFreshness} from "./buyer-otb-freshness"

const money=new Intl.NumberFormat("pt-BR",{style:"currency",currency:"BRL"})
const monthsPt=new Intl.DateTimeFormat("pt-BR",{month:"short",year:"numeric",timeZone:"UTC"})
const lines=[
 ["Linha 1","Nutrição"],["Linha 2","Saúde"],["Linha 3","Outros"],["Linha 4","Pastagem"],
] as const

export function BuyerThreeMonths({months,start=months[0]?.month,status="ready",notice,freshness}:{months:readonly OtbMonth[];start?:string;status?:"ready"|"loading"|"unavailable";notice?:string;freshness?:BuyerOtbFreshness}){
 if(!start||!/^20\d{2}-(0[1-9]|1[0-2])-01$/.test(start))return <p role="status">Competência de compra indisponível.</p>
 const projection=Array.from({length:3},(_,i)=>{
  const key=addPlanMonths(start,i)
  const source=months.find(month=>month.month===key)
  const label=monthsPt.format(new Date(key+"T12:00:00Z"))
  if(!source)return {key,label,source:null,budget:null}
  try{return {key,label,source,budget:buyerBudgetForMonth238(source)}}catch{return {key,label,source,budget:null}}
 })
 const cell=(amount:number|undefined)=>amount===undefined?<span className="text-xs font-normal text-muted-foreground">{status==="loading"?"—":"Indisponível"}</span>:money.format(amount)
 return <section className="erp-surface rounded-2xl p-5 sm:p-6" aria-labelledby="buyer-projection-title">
  <h2 id="buyer-projection-title" className="text-lg font-bold">Verba indicativa do comprador</h2>
  <p className="mt-1 text-sm text-muted-foreground">Projeção dos próximos três meses, por linha.</p>
  {freshness&&<BuyerOtbFreshnessNotice {...freshness}/>}
  {status==="loading"&&<p role="status" className="mt-3 flex items-center gap-2 text-sm text-muted-foreground"><LoaderCircle className="size-4 text-primary motion-safe:animate-spin" aria-hidden/>Calculando verba indicativa…</p>}
  {status==="unavailable"&&<p role="status" className="mt-3 rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-sm text-foreground"><strong>Verba indisponível. </strong>{notice}</p>}
  <div className="mt-4 overflow-x-auto rounded-xl border" role="region" aria-label="Comparação da verba por mês" tabIndex={0}>
   <table className="erp-table w-full min-w-[590px] text-sm">
    <thead className="bg-muted/50"><tr><th scope="col" className="p-3 text-left">Linha de produto</th>{projection.map(m=><th key={m.key} scope="col" className="whitespace-nowrap p-3 text-right">{m.label}</th>)}</tr></thead>
    <tbody className="divide-y divide-border">
     {lines.map(([key,label])=><tr key={key}><th scope="row" className="p-3 text-left font-medium">{label}</th>{projection.map(m=><td key={m.key} className="whitespace-nowrap p-3 text-right tabular-nums">{cell(m.budget?.lines.find(l=>l.line===key)?.buyer)}</td>)}</tr>)}
    </tbody>
    <tfoot className="border-t bg-primary/5"><tr><th scope="row" className="p-3 text-left">Total indicativo</th>{projection.map(m=><td key={m.key} className="whitespace-nowrap p-3 text-right font-bold tabular-nums">{cell(m.budget?.buyerTotal)}</td>)}</tr></tfoot>
   </table>
  </div>
  <p className="mt-4 text-xs text-muted-foreground">Referência da OTB antes de descontar os compromissos internos. Não é saldo disponível nem autorização financeira.</p>
  {projection.some(m=>m.budget?.protectedAboveCashCap||m.source&&m.source.mpNeed>0&&!m.source.materialBuyer)&&<ul className="mt-2 space-y-1 text-xs text-amber-700 dark:text-amber-200">
   {projection.flatMap(m=>[
    m.budget?.protectedAboveCashCap&&<li key={m.key+"-cap"}>{m.label}: teto de caixa excedido. Requer revisão.</li>,
    m.source&&m.source.mpNeed>0&&!m.source.materialBuyer&&<li key={m.key+"-material"}>{m.label}: matéria-prima pendente de conciliação.</li>,
   ].filter(Boolean))}
  </ul>}
 </section>
}
