"use client"

import {useActionState} from "react"
import {decideCommercialOrder,type CommercialResult} from "@/app/compras/pedidos-web/revisao/actions"

const initial:CommercialResult={status:"idle",message:""}

export function CommercialDecisionForm({id,revision}:{id:number;revision:number}){
 const [state,submit,busy]=useActionState(decideCommercialOrder,initial)
 return <form action={submit} className="mobile-review-decision erp-surface grid gap-3 rounded-xl border p-4">
  <h2 className="font-bold">Decisão manual</h2>
  <p className="text-sm text-muted-foreground">Aprovar autoriza a equipe a lançar o pedido no SISCOM. Nada é lançado automaticamente e não há desconto de verba.</p>
  <input type="hidden" name="id" value={id}/><input type="hidden" name="revision" value={revision}/>
  <label className="grid gap-1 text-sm font-semibold">Observação (opcional)<textarea className="erp-field min-h-16 px-3 py-2 text-sm" name="reason" minLength={5} maxLength={500} placeholder="Se quiser, registre o motivo da decisão"/></label>
  <div className="flex flex-wrap gap-2">
   <button name="decision" value="APROVAR" disabled={busy||state.status==="success"} className="rounded-lg bg-emerald-700 px-4 py-2 text-sm font-bold text-white disabled:opacity-50">Aprovar pedido</button>
   <button name="decision" value="REPROVAR" disabled={busy||state.status==="success"} className="rounded-lg border border-red-300 px-4 py-2 text-sm font-bold text-red-800 disabled:opacity-50">Reprovar pedido</button>
  </div>
  {state.message&&<p role={state.status==="error"?"alert":"status"} className="text-sm">{state.message}</p>}
 </form>
}
