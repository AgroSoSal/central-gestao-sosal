"use client"

import {useEffect,useState} from "react"
import {Dialog,DialogContent,DialogDescription,DialogTitle} from "@/components/ui/dialog"
import {createSupabaseBrowserClient} from "@/lib/supabase/client"
import {parseNetworkPurchaseReferences,type NetworkPurchaseReference} from "@/domains/compras/domain/purchase-network-reference"

export function useNetworkPurchaseReferences(branch:string,codesKey:string){
 const [resolved,setResolved]=useState<{key:string;references:Record<string,NetworkPurchaseReference|null>|null}>()
 const [attempt,setAttempt]=useState(0)
 const key=branch+"|"+codesKey+"|"+attempt
 useEffect(()=>{
  if(!codesKey)return
  const controller=new AbortController()
  let current=true
  const timer=window.setTimeout(()=>controller.abort(),6500)
  void (async()=>{
   try{
    const codes=codesKey.split("\u001f")
    const client=createSupabaseBrowserClient()
    if(!client)throw Error()
    const {data,error}=await client.rpc("compras_ultimas_compras_rede",{p_filial:branch,p_codigos:codes}).abortSignal(controller.signal)
    if(error)throw Error()
    const references=parseNetworkPurchaseReferences(data,codes)
    if(current)setResolved({key,references})
   }catch{if(current)setResolved({key,references:null})}
   finally{window.clearTimeout(timer)}
  })()
  return()=>{current=false;window.clearTimeout(timer);controller.abort()}
 },[key,branch,codesKey])
 const value=resolved?.key===key?resolved.references:undefined
 return {references:value,loading:!!codesKey&&value===undefined,failed:!!codesKey&&value===null,retry:()=>setAttempt(n=>n+1)}
}

export type PurchasePriceWarning={code:string;description:string;price:number;last:number;deviation:number;date:string;unit:string;signature:string}
const money=new Intl.NumberFormat("pt-BR",{style:"currency",currency:"BRL",minimumFractionDigits:2,maximumFractionDigits:4})
const pct=new Intl.NumberFormat("pt-BR",{maximumFractionDigits:2})
export function PurchasePriceWarningDialog({rows,onClose}:{rows:readonly PurchasePriceWarning[];onClose:(accept:boolean)=>void}){
 return <Dialog open={rows.length>0} onOpenChange={open=>{if(!open)onClose(false)}}>
  <DialogContent className="max-h-[85dvh] overflow-y-auto">
   <DialogTitle>Confira a variação de preço</DialogTitle>
   <DialogDescription>O preço unitário informado está pelo menos 10% acima ou abaixo da última compra registrada na rede. Confira se a unidade da negociação é a mesma da compra anterior.</DialogDescription>
   <ul className="grid gap-2">{rows.map(r=><li className="rounded-md border p-3 text-sm" key={r.code}>
    <p className="font-bold">{r.code} · {r.description}</p>
    <p>Última compra da rede ({r.date.split("-").reverse().join("/")}): <strong>{money.format(r.last)}</strong></p>
    <p>Preço digitado: <strong>{money.format(r.price)}{r.unit?" / "+r.unit:""}</strong></p>
    <p className={r.deviation>0?"font-bold text-red-800":"font-bold text-amber-800"}>{pct.format(Math.abs(r.deviation))}% {r.deviation>0?"acima":"abaixo"}</p>
   </li>)}</ul>
   <div className="flex flex-wrap justify-end gap-2">
    <button type="button" className="rounded-md border px-3 py-2 text-sm font-semibold" onClick={()=>onClose(false)}>Revisar preço</button>
    <button type="button" className="rounded-md bg-primary px-3 py-2 text-sm font-semibold text-primary-foreground" onClick={()=>onClose(true)}>Manter valor informado</button>
   </div>
  </DialogContent>
 </Dialog>
}
