import Link from "next/link"
import {purchaseQuality,type PurchaseCashExposure} from "@/domains/compras/domain/purchase-cash-exposure"
const money=new Intl.NumberFormat("pt-BR",{style:"currency",currency:"BRL"})
const integer=new Intl.NumberFormat("pt-BR")
export function PurchaseQualityPanel({raw}:{raw:unknown}){
 const q=purchaseQuality(raw)
 return <section aria-label="Qualidade da carteira de compras" className="erp-surface rounded-2xl p-5">
  <h2 className="text-lg font-bold">Pendências operacionais · rede</h2>
  <p className="mt-1 text-xs text-slate-400">Carteira conciliada da rede, independente dos filtros da consulta. Os alertas podem se sobrepor.</p>
  {!q?<p className="mt-4 text-xs text-amber-200">Indicadores indisponíveis. Nenhum total presumido.</p>:<>
  <p className="mt-3 text-sm font-semibold">{integer.format(q.orders)} pedidos · {integer.format(q.items)} itens · {money.format(q.pending)} pendentes</p>
  <div className="mt-4 grid gap-3 sm:grid-cols-3">{[{label:"Sem previsão de entrega",n:q.missingArrival,href:"/compras/follow-up",action:"Conferir entregas"},{label:"Sem classificação de linha 1–4",n:q.missingGroup,href:"/compras/previsao",action:"Conferir classificação"},{label:"Sem condição de pagamento",n:q.missingTerms,href:"/compras/previsao",action:"Conferir condições"}].map(x=><article className="rounded-xl border border-slate-700 p-4" key={x.label}><p className="text-xs text-slate-400">{x.label}</p><p className="mt-2 text-xl font-bold text-amber-200">{integer.format(x.n)}</p><Link className="mt-2 inline-block text-xs font-bold text-cyan-300 underline" href={x.href}>{x.action}</Link></article>)}</div>
  <p className="mt-3 text-xs text-slate-400">Sem classificação de linha 1–4: {money.format(q.missingGroupValue)}. Inclui possíveis despesas e investimentos fora das linhas de mercadorias; revisar, não reclassificar automaticamente. Última conciliação: {q.updated?new Date(q.updated).toLocaleString("pt-BR",{timeZone:"America/Campo_Grande"}):"—"}.</p></>}
 </section>
}
export function PurchaseCashExposurePanel({exposure}:{exposure:PurchaseCashExposure}){
 return <section aria-label="Pressão financeira dos pedidos" className="erp-surface rounded-2xl p-5">
  <h2 className="text-xl font-bold">Pedidos em trânsito × títulos a pagar · 12M</h2>
  <p className="mt-2 text-xs leading-6 text-slate-400">Visão consolidada da rede. Títulos identificados e parcelas indicativas de pedidos são fontes distintas, com possíveis sobreposições. O cenário de pressão soma ambos sem abatimentos apenas para testar exposição, não para afirmar dívida ou saldo de caixa.</p>
  {exposure.state==="indisponivel"?<p className="mt-3 text-xs text-amber-200">{exposure.reason}</p>:<>
  <div className="mt-4 grid gap-3 sm:grid-cols-3">{[["Títulos a pagar identificados",exposure.payableTotal],["Parcelas indicativas dos pedidos",exposure.orderDueTotal],["Resultado sob pressão · somente essas fontes",exposure.stressNetTotal]].map(([label,v])=><div key={label} className="rounded-xl border border-slate-700 p-4"><p className="text-xs text-slate-400">{label}</p><p className="mt-2 text-lg font-bold">{money.format(Number(v))}</p></div>)}</div>
  <div className="mt-4 overflow-x-auto"><table className="erp-table w-full min-w-[960px] text-left text-xs"><thead><tr>{["Mês","Receber identificado","Pagar identificado","Parcelas pedidos","Variação títulos","Variação sob pressão","Pressão acumulada (sem saldo inicial)"].map(h=><th key={h} className="p-3">{h}</th>)}</tr></thead><tbody>{exposure.rows.map(r=><tr key={r.month}><td className="p-3 font-semibold">{r.month.slice(5,7)}/{r.month.slice(0,4)}</td>{[r.receivable,r.payable,r.orderDue,r.identifiedNet,r.stressNet,r.accumulatedStress].map((v,i)=><td key={i} className="p-3 tabular-nums">{money.format(v)}</td>)}</tr>)}</tbody></table></div>
  <p className="mt-3 text-xs text-amber-200">Pode haver dupla contagem no cenário de pressão. Não representa projeção integral, saldo disponível ou limite OTB. Não altera a carteira contratada.</p></>}
  <div className="mt-4 flex flex-wrap gap-4 text-xs font-semibold text-cyan-300"><Link href="/compras/otb">Auditoria de pedidos × títulos na OTB</Link><Link href="/compras/follow-up">Atualizar previsões de entrega</Link></div>
 </section>
}
