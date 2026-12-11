"use client"

import { useActionState } from "react"
import { submitBranchRequest, updateBranchRequest } from "./actions"

const field = "w-full rounded-lg border bg-background px-3 py-2 text-sm"
const button = "rounded-lg border px-3 py-2 text-sm font-semibold disabled:opacity-50"
const initial = {message:"",ok:false}

export function BranchRequestForm({products,requestId}:{products:{codigo:string;nome:string}[];requestId:string}) {
 const [state,action,pending] = useActionState(submitBranchRequest,initial)
 return <form action={action} className="mt-4 space-y-4">
  <input type="hidden" name="id" value={requestId}/>
  <div className="grid gap-4 sm:grid-cols-[2fr_1fr]">
   <label className="space-y-1 text-sm font-semibold"><span>Produto</span><select required name="produto" className={field} defaultValue={products.length===1?products[0].codigo:""}><option value="">Selecione o produto</option>{products.map(p=><option key={p.codigo} value={p.codigo}>{p.codigo} · {p.nome}</option>)}</select></label>
   <label className="space-y-1 text-sm font-semibold"><span>Quantidade</span><input required name="quantidade" inputMode="decimal" placeholder="Ex.: 12" className={field} maxLength={11}/></label>
  </div>
  <label className="block space-y-1 text-sm font-semibold"><span>Motivo</span><textarea required name="motivo" rows={2} maxLength={500} placeholder="Ex.: estoque baixo e demanda já confirmada" className={field}/></label>
  <button disabled={pending||state.ok} className={button+" bg-primary text-primary-foreground"}>{pending?"Enviando…":state.ok?"Enviada":"Enviar ao comprador"}</button>
  {state.message&&<p role={state.ok?"status":"alert"} className="text-sm">{state.message}</p>}
 </form>
}

export function BranchRequestStatusForm({id,status}:{id:string;status:string}) {
 const [state,action,pending]=useActionState(updateBranchRequest,initial)
 if(status==="ATENDIDA") return null
 return <form action={action} className="min-w-44 space-y-2">
  <input type="hidden" name="id" value={id}/>
  {status==="NOVA"&&<button disabled={pending} name="situacao" value="EM_ANALISE" className={button+" mr-2 mb-1"}>Em análise</button>}
  <button disabled={pending} name="situacao" value="ATENDIDA" className={button}>Marcar atendida</button>
  {state.message&&<p role={state.ok?"status":"alert"} className="text-xs">{state.message}</p>}
 </form>
}
