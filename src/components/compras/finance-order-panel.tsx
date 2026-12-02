"use client"
import {useActionState} from "react"
import Link from "next/link"
import {approveOrderFinance,reverseOrderFinance,type FinanceState} from "@/app/compras/atendimento/rascunho/financeiro-actions"
export type FinanceStatus={reserva:{id:number;total:number|string;aprovado_em:string;estornada?:boolean}|null;caixa:boolean;projecao:boolean;limite:boolean}
const initial:FinanceState={status:"idle",message:""}
export function FinanceOrderPanel({id,finance,active,linked}:{id:number;finance:FinanceStatus|null;active:boolean;linked:boolean}){
 const [state,action,pending]=useActionState(approveOrderFinance,initial)
 const [reverseState,reverseAction,reversing]=useActionState(reverseOrderFinance,initial)
 const ready=!!finance?.caixa&&!!finance?.projecao&&!!finance?.limite&&active&&!linked
 return <section className="erp-surface space-y-4 rounded-2xl p-6" aria-label="Autorização financeira">
 <h2 className="text-xl font-bold">Autorização financeira · OTB</h2>
 <p className="text-sm text-slate-400">A aprovação confere giro, vencimentos, limites acumulados e verba das linhas novamente no banco. Reserva única por pedido, sem emissão automática no SISCOM.</p>
 {finance?.reserva?.estornada?<p className="font-bold text-slate-300">Reserva #{finance.reserva.id} estornada · pedido cancelado.</p>:finance?.reserva?<><p className="font-bold text-emerald-300">Reserva #{finance.reserva.id} · {Number(finance.reserva.total).toLocaleString("pt-BR",{style:"currency",currency:"BRL"})} · aprovada.</p>{linked?<p className="text-sm text-amber-200">Pedido emitido: baixa exige conciliação fiscal e financeira.</p>:<form action={reverseAction} className="grid gap-3 rounded-xl border border-amber-400/25 p-4"><input type="hidden" name="id" value={id}/><label className="grid gap-1 text-sm">Evidência de cancelamento<textarea name="evidencia" className="erp-field p-3" minLength={10} maxLength={500} required disabled={reversing}/></label><label className="flex gap-2 text-xs"><input type="checkbox" name="nao_emitido" required disabled={reversing}/> Confirmo que o pedido não foi emitido e não há obrigação com o fornecedor.</label><button type="submit" disabled={reversing} className="rounded-xl border border-amber-400/40 px-4 py-3 font-bold text-amber-200">{reversing?"Estornando...":"Estornar reserva e cancelar pedido"}</button></form>}{reverseState.status!=="idle"&&<p role="status" className={reverseState.status==="error"?"text-rose-200":"text-emerald-200"}>{reverseState.message}</p>}</>:<>
 <div className="grid gap-2 text-sm sm:grid-cols-3">{[["Caixa conciliado",finance?.caixa],["Projeção homologada",finance?.projecao],["Limite certificado vigente",finance?.limite]].map(([label,ok])=><div key={String(label)} className="rounded-xl border border-slate-700 p-3"><p>{label}</p><p className={ok?"text-emerald-300":"text-amber-200"}>{ok?"Disponível":"Pendente"}</p></div>)}</div>
 {!active&&<p className="text-sm text-amber-200">Grave primeiro o pedido interno vigente.</p>}
 {linked&&<p className="text-sm text-amber-200">Pedido já emitido: não criar nova autorização.</p>}
 {ready?<form action={action} className="grid gap-3"><input type="hidden" name="id" value={id}/><label className="grid gap-1 text-sm">Justificativa<textarea name="motivo" className="erp-field p-3" minLength={5} maxLength={500} required disabled={pending}/></label><label className="flex gap-2 text-xs"><input type="checkbox" name="confirmacao" required disabled={pending}/> Confirmo a aprovação financeira e a reserva de verba.</label><button type="submit" disabled={pending} className="rounded-xl bg-emerald-700 px-4 py-3 font-bold text-white disabled:opacity-40">{pending?"Validando...":"Aprovar e reservar verba"}</button></form>:<Link href="/compras/otb" className="text-sm font-semibold text-cyan-300 underline">Conferir homologação financeira</Link>}
 {state.status!=="idle"&&<p role="status" className={state.status==="error"?"text-rose-200":"text-emerald-200"}>{state.message}</p>}
 </>}
 </section>
}
