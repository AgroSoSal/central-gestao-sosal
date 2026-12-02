"use client"
import {useActionState} from "react"
import Link from "next/link"
import {certifyOtb,type CertificationState} from "@/app/compras/otb/homologacao-actions"
import type {CertificationCandidate} from "@/domains/compras/server/otb-certification"
const money=(n:number)=>n.toLocaleString("pt-BR",{style:"currency",currency:"BRL"})
const initial:CertificationState={status:"idle",message:""}
export function OtbCertificationPanel({candidate,blockers,digest,certified}:{candidate:CertificationCandidate|null;blockers:string[];digest:string|null;certified:{id:number;vigente:boolean;aprovado_em:string}|null}){
 const [state,action,pending]=useActionState(certifyOtb,initial)
 return <section className="erp-surface mx-auto mb-5 max-w-[1600px] space-y-4 rounded-2xl p-5 sm:p-7" aria-label="Homologação do cálculo OTB">
 <h2 className="text-xl font-bold">Homologação · cálculo OTB e Projeção 12M</h2><p className="text-sm text-slate-400">Revisão da proposta calculada automaticamente pelo Supabase e regras Zacarini 2.3.14. Somente a confirmação explícita do Master certifica a verba. O pedido interno continua disponível sem essa etapa.</p>
 {certified&&<p className={certified.vigente?"text-emerald-300":"text-amber-200"}>Certificado #{certified.id} · {certified.vigente?"vigente":"invalidado por alteração das fontes de caixa"}.</p>}
 {blockers.length>0&&<div className="rounded-xl border border-amber-400/25 p-4 text-sm text-amber-200">{blockers.map(b=><p key={b}>{b}</p>)}<Link href="/compras/otb/fluxo-caixa" className="mt-2 inline-block font-bold underline">Conferir caixa atual</Link></div>}
 {candidate&&<><div className="grid gap-3 sm:grid-cols-2"><div className="rounded-xl border border-slate-700 p-4">Abertura: {money(candidate.opening)}</div><div className="rounded-xl border border-slate-700 p-4">Piso: {money(candidate.floor)}</div></div>
 <div className="overflow-x-auto"><table className="erp-table w-full text-xs"><thead><tr><th className="p-3 text-left">Competência</th><th className="p-3 text-left">Teto calculado</th></tr></thead><tbody>{candidate.caps.map(c=><tr key={c.mes}><td className="p-3">{c.mes.slice(0,7)}</td><td className="p-3">{money(c.teto)}</td></tr>)}</tbody></table></div>
 <div className="grid gap-2 sm:grid-cols-4">{candidate.lines.map(l=><div key={l.linha} className="rounded-lg border border-slate-700 p-3 text-xs">Linha {l.linha}<p className="mt-1 font-bold">{money(l.saldo)}</p></div>)}</div>
 <details className="rounded-xl border border-slate-700 p-4 text-sm"><summary className="cursor-pointer">Revisar os 12 meses, 26 semanas e ressalvas</summary><div className="mt-3 space-y-2 text-xs">{candidate.projection.map(r=><p key={r.mes}>{r.mes} · caixa livre {money(r.pior_caixa_livre)} · limite acumulado {money(r.limite_acumulado)}</p>)}{candidate.weeks.map(w=><p key={w.data}>{w.data} · {money(w.limite)}</p>)}{candidate.warnings.map((w,i)=><p key={i} className="text-amber-200">{w}</p>)}</div></details>
 {!certified&&blockers.length===0&&digest&&<form action={action} className="grid gap-3"><input type="hidden" name="digest" value={digest}/><label className="grid gap-1 text-sm">Evidência da aprovação financeira<textarea name="evidencia" required minLength={10} maxLength={500} className="erp-field p-3" disabled={pending}/></label><label className="flex gap-2 text-xs"><input type="checkbox" name="confirmacao" required disabled={pending}/> Revisei as premissas, os limites, o calendário, as ressalvas e autorizo este cálculo para a competência indicada.</label><button type="submit" disabled={pending} className="rounded-xl bg-emerald-700 px-4 py-3 font-bold text-white disabled:opacity-40">{pending?"Homologando...":"Homologar cálculo e limites"}</button></form>}</>}
 {state.status!=="idle"&&<p role="status" className={state.status==="error"?"text-rose-200":"text-emerald-200"}>{state.message}</p>}
 </section>
}
