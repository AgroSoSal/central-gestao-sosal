"use client"
import {useActionState,useState} from "react"
import {reviewDirectSale} from "./actions"

export function ReviewForm({filial,codigo,dia,max}:{filial:string;codigo:string;dia:string;max:number}){
 const [open,setOpen]=useState(false)
 const [state,submit,pending]=useActionState(reviewDirectSale,{ok:false,message:""})
 if(state.ok)return <p role="status" className="text-sm text-emerald-700 dark:text-emerald-300">{state.message}</p>
 return <div className="mt-3">
  <button type="button" onClick={()=>setOpen(v=>!v)} aria-expanded={open} className="min-h-10 rounded-lg border px-3 text-sm font-semibold text-primary">{open?"Fechar revisão":"Revisar suspeita"}</button>
  {open&&<form action={submit} className="mt-3 space-y-3 rounded-lg border bg-background p-3">
   <input type="hidden" name="filial" value={filial}/><input type="hidden" name="codigo" value={codigo}/><input type="hidden" name="data" value={dia}/>
   <label className="block text-xs font-semibold">Quantidade casada
    <input className="erp-field mt-1 block w-full max-w-56 px-3" name="quantidade" inputMode="decimal" maxLength={14} placeholder="Só a parte sob encomenda"/>
   </label>
   <p className="text-xs text-muted-foreground">Até {new Intl.NumberFormat("pt-BR",{maximumFractionDigits:3}).format(max)} un. vendidas no dia. Para descartar, deixe em branco.</p>
   <label className="block text-xs font-semibold">Observação opcional<textarea name="motivo" rows={2} maxLength={500} className="mt-1 w-full rounded-lg border px-2 py-2 text-sm"/></label>
   <div className="flex flex-wrap gap-2">
    <button disabled={pending} name="decisao" value="CONFIRMADA" className="min-h-10 rounded-lg bg-primary px-3 py-2 text-xs font-bold text-primary-foreground disabled:opacity-60">Confirmar venda casada</button>
    <button disabled={pending} name="decisao" value="DESCARTADA" className="min-h-10 rounded-lg border px-3 py-2 text-xs font-bold">Não é venda casada</button>
   </div>
   {state.message&&<p role="alert" className="text-sm">{state.message}</p>}
  </form>}
 </div>
}
