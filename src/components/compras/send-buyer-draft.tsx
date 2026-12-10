"use client"
import { useState } from "react"
import { useRouter } from "next/navigation"
import { buyerQuery } from "@/app/compras/novo-pedido/buyer-query"

export function SendBuyerDraft({id}:{id:number}){
 const router=useRouter()
 const [busy,setBusy]=useState(false),[error,setError]=useState(false)
 async function send(){
  setBusy(true);setError(false)
  try{
   const result=await buyerQuery("compras_comprador_enviar_rascunho",{p_id:id})
   if(result.error)throw Error()
   router.refresh()
  }catch{setError(true)}finally{setBusy(false)}
 }
 return <><button className="rounded-lg border px-3 py-2" disabled={busy} onClick={send}>Enviar para análise</button>{error&&<p role="alert">Falha ao enviar o rascunho.</p>}</>
}
