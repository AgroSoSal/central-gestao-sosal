"use client"
import {useActionState} from "react"
import {registerQuoteReview,type ReviewState} from "@/app/compras/atendimento/rascunho/revisao-actions"
export type QuoteReview={id:number;estado:string;motivo:string;registrado_em:string}
const initial:ReviewState={status:"idle",message:""}
const labels:Record<string,string>={RASCUNHO:"Rascunho",EM_REVISAO:"Em revisão comercial",DEVOLVIDO:"Devolvido para conferência",CANCELADO:"Cancelado internamente",AGUARDANDO_VERBA:"Revisado · aguardando autorização de verba"}
const options:Record<string,{value:string;label:string}[]>={RASCUNHO:[{value:"ENVIAR",label:"Enviar para revisão"},{value:"CANCELAR",label:"Cancelar internamente"}],EM_REVISAO:[{value:"VALIDAR",label:"Validar dados comerciais"},{value:"DEVOLVER",label:"Devolver para conferência"},{value:"CANCELAR",label:"Cancelar internamente"}],DEVOLVIDO:[{value:"ENVIAR",label:"Reenviar para revisão"},{value:"CANCELAR",label:"Cancelar internamente"}],AGUARDANDO_VERBA:[{value:"DEVOLVER",label:"Devolver para conferência"},{value:"CANCELAR",label:"Cancelar internamente"}]}
export function QuoteReviewPanel({id,records,enabled}:{id:number;records:QuoteReview[];enabled:boolean}){
 const [state,action,pending]=useActionState(registerQuoteReview,initial)
 const latest=records[0],current=latest?.estado??"RASCUNHO",choices=options[current]??[]
 return <section className="erp-surface space-y-4 rounded-2xl p-6" aria-label="Revisão comercial do pedido">
 <div><p className="text-xs font-bold uppercase tracking-widest text-cyan-300">Fluxo interno · Master</p><h2 className="mt-2 text-xl font-bold">Revisão do pedido</h2><p className="mt-2 text-sm text-slate-400">Confirme fornecedor, condições de pagamento, frete, prazo e itens. A revisão não compromete verba nem envia pedido ao SISCOM.</p></div>
 {!enabled?<p role="status" className="text-amber-200">Histórico indisponível; alterações bloqueadas.</p>:<>
 <p className="font-semibold text-cyan-200">{labels[current]??"Estado desconhecido"}</p>
 {choices.length>0&&<form key={latest?.id??0} action={action} className="grid gap-3 rounded-xl border border-slate-700 p-4"><input type="hidden" name="id" value={id}/><input type="hidden" name="expected" value={latest?.id??0}/>
 <label className="grid gap-2 text-sm">Ação<select name="action" required className="erp-field px-3" disabled={pending}>{choices.map(c=><option key={c.value} value={c.value}>{c.label}</option>)}</select></label>
 <label className="grid gap-2 text-sm">Justificativa<textarea name="motivo" required minLength={5} maxLength={500} className="erp-field min-h-20 p-3" disabled={pending}/></label>
 <button type="submit" disabled={pending} className="rounded-xl bg-cyan-700 px-4 py-3 text-sm font-bold text-white disabled:opacity-40">{pending?"Registrando...":"Registrar ação interna"}</button></form>}
 {state.status!=="idle"&&<p role="status" className={state.status==="success"?"text-emerald-200":"text-rose-200"}>{state.message}</p>}
 {records.length>0&&<details className="rounded-lg border border-slate-700 p-3"><summary className="cursor-pointer font-semibold text-sm">Histórico de revisão</summary><div className="mt-3 space-y-2">{records.map(r=><p key={r.id} className="text-xs text-slate-300"><strong>{labels[r.estado]??r.estado}</strong> · {new Date(r.registrado_em).toLocaleString("pt-BR",{timeZone:"America/Campo_Grande"})} · {r.motivo}</p>)}</div></details>}
 </>}
 <p className="rounded-lg border border-amber-400/20 p-3 text-xs text-amber-200">A emissão definitiva depende da homologação financeira, da reserva atômica de verba e do procedimento oficial de emissão SISCOM. Nenhuma dessas etapas é simulada como aprovada.</p>
 </section>
}
