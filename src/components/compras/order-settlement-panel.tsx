"use client"
import {useActionState,useState} from "react"
import {settleOrder,type SettlementState} from "@/app/compras/atendimento/rascunho/baixa-actions"
type Candidate={chave:string;titulo:string;parcela:string;data_baixa:string;valor_pago:number|string}
export type Settlement={baixada:boolean;valor:number|string;registrado_em?:string;candidatos:Candidate[]}
const initial:SettlementState={status:"idle",message:""}
const brl=(v:number)=>v.toLocaleString("pt-BR",{style:"currency",currency:"BRL"})
export function OrderSettlementPanel({id,status}:{id:number;status:Settlement}){
 const [state,action,pending]=useActionState(settleOrder,initial)
 const [selected,setSelected]=useState<string[]>([])
 const total=status.candidatos.filter(r=>selected.includes(r.chave)).reduce((n,r)=>n+Math.round(Number(r.valor_pago)*100),0)
 return <section className="erp-surface space-y-4 rounded-2xl p-6"><h2 className="text-xl font-bold">Baixa financeira · pedido emitido</h2>
 {status.baixada?<p className="font-semibold text-emerald-300">Baixa documentada de {brl(Number(status.valor))}. O valor comprado permanece no histórico da verba.</p>:<>
 <p className="text-sm text-slate-400">Títulos pagos do fornecedor no último relatório. Correspondência de nome e valor é somente candidata; confirme o documento do pedido. Valor integral: {brl(Number(status.valor))}.</p>
 {status.candidatos.length===0?<p className="text-amber-200">Nenhum título pago compatível no último arquivo. Não há baixa automática.</p>:<form action={action} className="grid gap-3"><input type="hidden" name="id" value={id}/><div className="max-h-64 space-y-2 overflow-y-auto">{status.candidatos.map(r=><label key={r.chave} className="flex items-center gap-3 rounded-lg border border-slate-700 p-3 text-sm"><input type="checkbox" name="titulo" value={r.chave} checked={selected.includes(r.chave)} disabled={pending} onChange={e=>setSelected(old=>e.target.checked?[...old,r.chave]:old.filter(k=>k!==r.chave))}/><span className="flex-1">Título {r.titulo} / {r.parcela} · {r.data_baixa}</span><strong>{brl(Number(r.valor_pago))}</strong></label>)}</div>
 <p className="font-semibold">Selecionado: {brl(total/100)}</p><label className="grid gap-1 text-sm">Evidência do vínculo entre títulos e pedido<textarea name="evidencia" minLength={10} maxLength={500} required disabled={pending} className="erp-field p-3"/></label>
 <label className="flex items-start gap-2 text-xs"><input type="checkbox" name="confirmacao" required disabled={pending}/> Confirmei a relação documental dos títulos selecionados com este pedido e seu pagamento integral.</label>
 <button type="submit" disabled={pending||total!==Math.round(Number(status.valor)*100)||selected.length===0||selected.length>40} className="rounded-xl bg-cyan-700 px-4 py-3 font-bold text-white disabled:opacity-40">{pending?"Conferindo...":"Registrar baixa integral"}</button></form>}
 <p className="text-xs text-slate-400">Pagamentos parciais ou com divergências de juros/descontos exigem conferência adicional; não são baixados como pagamento integral.</p></>}
 {state.status!=="idle"&&<p role="status" className={state.status==="error"?"text-rose-200":"text-emerald-200"}>{state.message}</p>}</section>
}
