"use client"
import {useActionState} from "react"
import Link from "next/link"
import {reverseOrderFinance,type FinanceState} from "@/app/compras/atendimento/rascunho/financeiro-actions"
export type FinanceStatus={reserva:{id:number;total:number|string;aprovado_em:string;estornada?:boolean}|null;caixa:boolean;projecao:boolean;limite:boolean}
const initial:FinanceState={status:"idle",message:""}
export function FinanceOrderPanel({id,finance,active,linked}:{id:number;finance:FinanceStatus|null;active:boolean;linked:boolean}){
 const [reverseState,reverseAction,reversing]=useActionState(reverseOrderFinance,initial)
 return <section className="erp-surface space-y-4 rounded-2xl p-6" aria-label="Compromissos financeiros">
 <h2 className="text-xl font-bold">Compromissos financeiros · OTB</h2>
 <p className="text-sm text-slate-400">Giro, caixa, vencimentos e verba são calculados no Atendimento Fornecedor. Reservas antigas permanecem consultáveis e estornáveis; os novos pedidos gravados entram diretamente no planejamento.</p>
 {finance?.reserva?.estornada?<p className="font-bold text-slate-300">Reserva #{finance.reserva.id} estornada · pedido cancelado.</p>:finance?.reserva?<><p className="font-bold text-emerald-300">Reserva #{finance.reserva.id} · {Number(finance.reserva.total).toLocaleString("pt-BR",{style:"currency",currency:"BRL"})} · aprovada.</p>{linked?<p className="text-sm text-amber-200">Pedido emitido: baixa exige conciliação fiscal e financeira.</p>:<form action={reverseAction} className="grid gap-3 rounded-xl border border-amber-400/25 p-4"><input type="hidden" name="id" value={id}/><label className="grid gap-1 text-sm">Evidência de cancelamento<textarea name="evidencia" className="erp-field p-3" minLength={10} maxLength={500} required disabled={reversing}/></label><label className="flex gap-2 text-xs"><input type="checkbox" name="nao_emitido" required disabled={reversing}/> Confirmo que o pedido não foi emitido e não há obrigação com o fornecedor.</label><button type="submit" disabled={reversing} className="rounded-xl border border-amber-400/40 px-4 py-3 font-bold text-amber-200">{reversing?"Estornando...":"Estornar reserva e cancelar pedido"}</button></form>}{reverseState.status!=="idle"&&<p role="status" className={reverseState.status==="error"?"text-rose-200":"text-emerald-200"}>{reverseState.message}</p>}</>:<>
 <p className="text-sm text-slate-300">{linked?"Pedido vinculado ao SISCOM.":active?"Pedido gravado: seu valor já compõe os compromissos do planejamento da OTB. Não é necessária homologação adicional.":"Grave o pedido interno para comprometer o saldo da OTB."}</p>
 <Link href="/compras/otb" className="text-sm font-semibold text-cyan-300 underline">Consultar cálculo e saldo da OTB</Link>

 </>}
 </section>
}
