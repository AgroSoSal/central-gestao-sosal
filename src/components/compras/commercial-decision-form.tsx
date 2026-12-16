"use client"

import {useActionState} from "react"
import {decideCommercialOrder,type CommercialResult} from "@/app/compras/pedidos-web/revisao/actions"

const initial:CommercialResult={status:"idle",message:""}

export function CommercialDecisionForm({id,revision,returnQuery}:{id:number;revision:number;returnQuery:string}){
 const returnFilters=new URLSearchParams(returnQuery)
 const [state,submit,busy]=useActionState(decideCommercialOrder,initial)
 return <form action={submit} className="mobile-review-decision erp-surface grid gap-2 rounded-lg border px-3 py-2 md:sticky md:bottom-0 md:z-[2] md:grid-cols-[minmax(0,1fr)_minmax(11rem,1fr)_auto] md:items-end">
  <div><h2 className="font-bold">Decisão manual</h2><p className="text-xs text-muted-foreground">A aprovação autoriza o lançamento manual no SISCOM.</p></div>
  <input type="hidden" name="id" value={id}/><input type="hidden" name="revision" value={revision}/>
  {["situacao","filial","busca"].map(name=><input type="hidden" key={name} name={name} value={returnFilters.get(name)??""}/>)}
  <label className="grid gap-1 text-sm font-semibold">Observação (opcional)<textarea className="erp-field min-h-9 px-2 py-1 text-sm" name="reason" maxLength={500} rows={1} placeholder="Pode deixar em branco"/></label>
  <div className="flex flex-wrap gap-2">
   <button name="decision" value="APROVAR" disabled={busy||state.status==="success"} className="rounded-lg bg-emerald-700 px-4 py-2 text-sm font-bold text-white disabled:opacity-50">Aprovar pedido</button>
   <button name="decision" value="REPROVAR" disabled={busy||state.status==="success"} className="rounded-lg border border-red-300 px-4 py-2 text-sm font-bold text-red-800 disabled:opacity-50">Reprovar pedido</button>
  </div>
  {state.message&&<p role={state.status==="error"?"alert":"status"} className="text-sm md:col-span-3">{state.message}</p>}
 </form>
}
