"use client"

import {useEffect,useId,useRef,useState} from "react"
import {ChevronDown,MapPin} from "lucide-react"
import {CASSILANDIA_PURCHASE_BRANCH,togglePurchaseDestination} from "@/domains/compras/domain/purchase-order-destination"

type Props={
 selection:readonly string[]
 branches:readonly {code:string;name:string}[]
 onApply:(selection:string[])=>boolean
 syncing?:boolean
 outOfDate?:boolean
}

export function NovoPedidoHeader({selection,branches,onApply,syncing=false,outOfDate=false}:Props){
 const [draft,setDraft]=useState<string[]|null>(null)
 const trigger=useRef<HTMLButtonElement>(null)
 const popup=useRef<HTMLDivElement>(null)
 const id=useId()
 const name=(code:string)=>code==="REDE"?"Rede com rateio":branches.find(b=>b.code===code)?.name??code
 const summary=selection.length===1?name(selection[0]):selection.length+" filiais selecionadas"
 const explanation=selection.length>1?"Um pedido separado por filial.":selection[0]==="REDE"?"Um pedido com rateio entre as lojas.":"Um pedido para "+name(selection[0])+"."
 const same=draft?.length===selection.length&&draft.every(code=>selection.includes(code))
 useEffect(()=>{
  if(!draft)return
  const close=(event:PointerEvent)=>{if(event.target instanceof Node&&!popup.current?.contains(event.target)&&!trigger.current?.contains(event.target))setDraft(null)}
  document.addEventListener("pointerdown",close)
  return ()=>document.removeEventListener("pointerdown",close)
 },[draft])
 return <header className="erp-surface relative z-[8] flex shrink-0 flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-lg border px-3 py-2">
  <div>
   <h1 className="text-base font-bold tracking-tight text-foreground">Novo pedido de compra</h1>
   <p className="text-xs text-muted-foreground">Rascunho ou envio para revisão. O lançamento no SISCOM continua separado.</p>
  </div>
  <div className="relative w-full min-w-0 max-w-full sm:w-auto">
   <p className="mb-0.5 text-xs font-semibold">Destino do pedido</p>
   <button ref={trigger} type="button" aria-label={"Selecionar filiais: "+summary} aria-expanded={draft!==null} aria-controls={draft!==null?id:undefined}
    className="erp-field flex min-h-8 w-full max-w-full items-center gap-2 rounded-md px-3 text-sm font-semibold"
    onClick={()=>setDraft(draft?null:[...selection])} disabled={syncing}><MapPin size={14} aria-hidden/><span className="min-w-0">{summary}</span><ChevronDown className="ml-auto shrink-0" size={15} aria-hidden/></button>
   <p className="mt-0.5 text-[11px] text-muted-foreground">{syncing?"Atualizando a consulta da filial…":outOfDate?"Consulta não atualizada. Abra o seletor e aplique novamente.":explanation}</p>
   {draft&&<div ref={popup} id={id} role="group" aria-label="Filiais do pedido" className="mobile-destination-popover absolute top-full z-20 mt-1 w-[min(21rem,calc(100vw-3rem))] rounded-xl border border-border bg-background p-3 shadow-lg sm:right-0"
    onKeyDown={event=>{if(event.key==="Escape"){setDraft(null);trigger.current?.focus()}}}>
    <p className="text-xs text-muted-foreground">Marque uma ou mais lojas. A quantidade de cada loja é definida na grade do pedido.{branches.some(b=>b.code===CASSILANDIA_PURCHASE_BRANCH)?" Cassilândia só pode ser selecionada individualmente.":""}</p>
    <div className="mt-2 grid grid-cols-2 gap-1.5">{branches.filter(b=>b.code!=="REDE").map(({code,name})=><label key={code} className="flex min-w-0 items-center gap-2 rounded-md border px-2 py-1.5 text-xs font-medium">
     <input className="accent-primary" type="checkbox" checked={draft.includes(code)} onChange={()=>setDraft(togglePurchaseDestination(draft,code))}/>{name}
    </label>)}</div>
    {branches.some(b=>b.code==="REDE")&&<button type="button" aria-pressed={draft.includes("REDE")} className="mt-2 block w-full rounded-md border px-2 py-2 text-left text-xs font-semibold aria-pressed:border-primary aria-pressed:bg-primary/10" onClick={()=>setDraft(["REDE"])}>
     Rede com rateio <span className="font-normal text-muted-foreground">· um único pedido web</span>
    </button>}
    <div className="mt-3 flex justify-end gap-2">
     <button type="button" className="rounded-md border px-3 py-1.5 text-xs" onClick={()=>{setDraft(null);trigger.current?.focus()}}>Cancelar</button>
     <button type="button" disabled={!draft.length||same&&!outOfDate} className="rounded-md bg-primary px-3 py-1.5 text-xs font-bold text-primary-foreground disabled:opacity-40" onClick={()=>{if(onApply(draft)){setDraft(null);trigger.current?.focus()}}}>Aplicar destino</button>
    </div>
   </div>}
  </div>
 </header>
}
