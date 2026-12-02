"use client"
import {useActionState} from "react"
import Link from "next/link"
import {linkSiscomOrder,type LinkState} from "@/app/compras/atendimento/rascunho/vinculo-actions"
export type SiscomOrderLink={loja:string;pedido:string;data_pedido:string;fornecedor:string;valor_calculado:number|string;registrado_em:string}
const initial:LinkState={status:"idle",message:""}
export function SiscomOrderLinkPanel({id,linked,enabled,ready,branch}:{id:number;linked:SiscomOrderLink|null;enabled:boolean;ready:boolean;branch:string}){
 const [state,action,pending]=useActionState(linkSiscomOrder,initial)
 return <section className="erp-surface space-y-4 rounded-2xl p-6" aria-label="Conferência de pedido SISCOM">
 <h2 className="text-xl font-bold">Vínculo com pedido já emitido no SISCOM</h2>
 <p className="text-sm text-slate-400">Conferência documental por filial, fornecedor, data, produtos, quantidades e valores calculados do último arquivo completo. Não cria pedido nem concede aprovação financeira.</p>
 {!enabled?<p role="status" className="text-amber-200">Fonte do vínculo indisponível.</p>:linked?<><p className="font-bold text-emerald-200">Pedido {linked.pedido} · {linked.loja}</p><p className="text-sm">{linked.fornecedor} · {linked.data_pedido} · {Number(linked.valor_calculado).toLocaleString("pt-BR",{style:"currency",currency:"BRL"})}</p><Link href="/compras" className="text-sm font-semibold text-cyan-300 underline">Consultar pedidos e acompanhar recebimentos</Link></>:branch==="REDE"?<p className="text-amber-200">A vinculação por rateio da rede ainda exige conferência específica por filial.</p>:!ready?<p className="text-amber-200">Conclua a revisão comercial antes de vincular.</p>:<form action={action} className="grid gap-3 rounded-xl border border-slate-700 p-4">
 <input type="hidden" name="id" value={id}/>
 <label className="grid gap-1 text-sm">Número do pedido SISCOM<input name="pedido" className="erp-field px-3" maxLength={100} required disabled={pending}/></label>
 <label className="flex gap-2 text-xs"><input type="checkbox" name="confirmacao" required disabled={pending}/> O pedido já foi emitido pelo procedimento oficial no SISCOM. Quero somente registrar o vínculo.</label>
 <button type="submit" disabled={pending} className="rounded-xl bg-cyan-700 px-4 py-3 text-sm font-bold text-white disabled:opacity-40">{pending?"Conferindo...":"Conferir e vincular"}</button>
 {state.status!=="idle"&&<p role="status" className={state.status==="error"?"text-rose-200":"text-emerald-200"}>{state.message}</p>}
 </form>}
 <p className="text-xs text-amber-200">O vínculo não libera verba OTB, não altera o SISCOM e não substitui a aprovação financeira.</p>
 </section>
}
