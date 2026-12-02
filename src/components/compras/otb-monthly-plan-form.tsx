"use client"
import {useActionState,useRef} from "react"
import {saveMonthlyPlan,type PremisesSaveState} from "@/app/compras/otb/premissas/actions"
import {monthlyFields,type MonthlyPlan} from "@/domains/compras/domain/otb-monthly-plan"
import {dashboardReference,type DashboardReferenceRow} from "@/domains/compras/domain/dashboard-zacarini-237"
const initial:PremisesSaveState={status:"idle",message:""}
const groups:Record<string,string>={noventa:"Cenário 90%",plano:"Cenário plano",historico:"Cenário histórico"}
export function OtbMonthlyPlanForm({month,versions,references,enabled,googleMeta}:{month:string;versions:MonthlyPlan[];references:DashboardReferenceRow[];enabled:boolean;googleMeta?:{recorded:number|null;target:number|null;missing:string[];review:boolean}|null}){
 const [state,action,pending]=useActionState(saveMonthlyPlan,initial)
 const latest=versions[0]
 const commercialInput=useRef<HTMLInputElement>(null)
 const format=(v:number|null)=>v===null?"—":v.toLocaleString("pt-BR",{style:"currency",currency:"BRL"})
 return <section className="erp-surface mx-auto max-w-5xl space-y-5 rounded-3xl p-6 text-slate-100 sm:p-8">
 <header><p className="text-xs font-bold uppercase tracking-widest text-cyan-300">Planejamento mensal · {month}</p><h2 className="mt-2 text-2xl font-bold">Premissas da previsão móvel</h2><p className="mt-2 text-sm text-slate-400">Edite todos os valores da competência e registre a origem. A versão mais recente substitui apenas as 21 premissas mensais da simulação, preservando a planilha original. Use o seletor de competência acima para manter os meses seguintes.</p></header>
 {!enabled&&<p role="alert" className="text-amber-200">Fonte indisponível. Salvamento bloqueado.</p>}
 {googleMeta?<div className="rounded-xl border border-cyan-300/20 bg-cyan-400/5 p-4 text-xs leading-6"><p className="font-bold text-cyan-200">Metas Google Sheets · competência {month}</p><p>Subtotal registrado: {format(googleMeta.recorded)} · Meta consolidada: {format(googleMeta.target)}</p>{googleMeta.target!==null?<><p className="text-slate-300">Confira se o mês comercial coincide com o período da premissa. Utilize como sugestão apenas quando a regra estiver confirmada; não altera entregas, CMV nem os cenários.</p><button type="button" disabled={!enabled||pending} className="mt-2 rounded-lg border border-cyan-400/40 px-3 py-2 font-semibold text-cyan-200 disabled:opacity-40" onClick={()=>{if(commercialInput.current&&googleMeta.target!==null)commercialInput.current.value=String(googleMeta.target)}}>Preencher meta comercial com este valor</button></>:<p className="text-amber-200">Cobertura incompleta: {googleMeta.missing.join(", ")||"revisar valores"}{googleMeta.review?" · há inconsistências":""}. Nenhuma meta parcial será copiada.</p>}</div>:<p className="text-xs text-amber-200">Fonte Google indisponível; não foi sugerida uma meta.</p>}
 <form action={action} className="space-y-4"><input type="hidden" name="mes" value={month}/>{Array.from(new Set(monthlyFields.map(f=>f.group))).map(group=><fieldset key={group} className="rounded-xl border border-slate-700 p-4"><legend className="px-2 text-sm font-bold text-cyan-200">{groups[group]??group}</legend><div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{monthlyFields.filter(f=>f.group===group).map(f=>{
 const ref=dashboardReference(references,f.key,month+"-01"),value=latest?latest.valores[f.key]:ref.valor
 return <label key={f.key} className="grid gap-1 text-xs">{f.label} (R$)<input className="erp-field w-full px-3" name={f.key} ref={f.key==="fluxo_meta_comercial_mes"?commercialInput:undefined} type="number" step="any" min={f.key.startsWith("proj_entrega_noventa_")?"0.000001":"0"} max="1000000000000" defaultValue={value??""} required disabled={!enabled||pending}/><span className="text-slate-400">{latest?"Versão #"+latest.id:ref.origem??"Sem referência — preencher"}</span></label>
 })}</div></fieldset>)}
 <label className="grid gap-2 text-sm">Justificativa / origem da previsão<textarea name="justificativa" required minLength={5} maxLength={500} className="erp-field min-h-20 p-3" disabled={!enabled||pending}/></label>
 <button type="submit" disabled={!enabled||pending} className="rounded-xl bg-cyan-700 px-5 py-3 font-semibold text-white disabled:opacity-40">{pending?"Salvando...":"Salvar versão mensal"}</button>
 {state.status!=="idle"&&<p role="status" className={state.status==="success"?"text-emerald-300":"text-rose-300"}>{state.message}</p>}</form>
 <h3 className="font-semibold">Últimas versões</h3>{versions.length?versions.map(v=><details key={v.id} className="rounded-lg border border-slate-700 p-3"><summary className="cursor-pointer text-sm">#{v.id} · {new Date(v.registrado_em).toLocaleString("pt-BR",{timeZone:"America/Campo_Grande"})} · {v.justificativa}</summary><dl className="mt-3 grid gap-2 text-xs sm:grid-cols-2">{monthlyFields.map(f=><div key={f.key}><dt className="text-slate-400">{groups[f.group]??f.group} · {f.label}</dt><dd>{Number(v.valores[f.key]).toLocaleString("pt-BR",{style:"currency",currency:"BRL"})}</dd></div>)}</dl></details>):<p className="text-xs text-slate-400">Nenhuma versão manual registrada. A simulação utiliza a referência disponível.</p>}
 <p className="text-xs text-amber-200">Não autoriza compra nem transforma valores em premissas homologadas. Campos sem dados permanecem indisponíveis até registro explícito.</p>
 </section>
}
