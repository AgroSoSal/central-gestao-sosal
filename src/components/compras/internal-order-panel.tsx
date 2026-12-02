"use client"
import {useActionState} from "react"
import Link from "next/link"
import {saveInternalOrder,type InternalOrderState} from "@/app/compras/atendimento/rascunho/pedido-interno-actions"
export type InternalOrder={id:number;competencia:string;total:number|string;ativo:boolean;registrado_em:string}
const initial:InternalOrderState={status:"idle",message:""}
export function InternalOrderPanel({id,review,record,enabled,linked}:{id:number;review:number|null;record:InternalOrder|null;enabled:boolean;linked:boolean}){
 const [state,action,pending]=useActionState(saveInternalOrder,initial)
 return <section className="erp-surface space-y-4 rounded-2xl p-6" aria-label="Gravação do pedido interno">
 <h2 className="text-xl font-bold">Pedido interno · planejamento de compras</h2>
 <p className="text-sm text-slate-400">Grava a negociação revisada com número próprio e compromete a prévia da verba por linha/subgrupo. Não é autorização financeira nem emissão SISCOM.</p>
 {!enabled?<p className="text-amber-200">Consulta indisponível.</p>:record?.ativo?<><p className="font-bold text-cyan-200">Pedido interno #{record.id} · {record.competencia.slice(0,7)} · {Number(record.total).toLocaleString("pt-BR",{style:"currency",currency:"BRL"})}</p><p className="text-sm text-amber-200">Registrado no planejamento · aguardando autorização financeira.</p><Link href="/compras/otb" className="text-sm font-semibold text-cyan-300 underline">Consultar compromissos na OTB</Link></>:linked?<p className="text-sm">Pedido já vinculado ao SISCOM. Não será comprometido novamente.</p>:review===null?<p className="text-sm text-amber-200">Conclua a revisão comercial antes de gravar.</p>:<form action={action} className="grid gap-3 rounded-xl border border-slate-700 p-4">
 <input type="hidden" name="id" value={id}/><input type="hidden" name="review" value={review}/>
 <label className="grid gap-1 text-sm">Justificativa<textarea name="motivo" className="erp-field min-h-20 p-3" minLength={5} maxLength={500} required disabled={pending}/></label>
 <label className="flex gap-2 text-xs"><input type="checkbox" name="confirmacao" required disabled={pending}/> Registrar o pedido no planejamento interno, sem autorização para emissão ou pagamento.</label>
 <button type="submit" disabled={pending} className="rounded-xl bg-cyan-700 px-4 py-3 text-sm font-bold text-white disabled:opacity-40">{pending?"Gravando...":"Gravar pedido interno"}</button>
 </form>}
 {state.status!=="idle"&&<p role="status" className={state.status==="error"?"text-rose-200":"text-emerald-200"}>{state.message}</p>}
 </section>
}
