"use client"
import { useState } from "react"
import { useRouter } from "next/navigation"
import { buyerQuery } from "@/app/compras/novo-pedido/buyer-query"

import { buyerOrderNotice, readBuyerOrderOutcome } from "@/domains/compras/domain/buyer-order-outcome"

export function SendBuyerDraft({id}:{id:number}){
 const router=useRouter()
 const [busy,setBusy]=useState(false),[error,setError]=useState(false),[outcome,setOutcome]=useState("")
 async function send(){
  setBusy(true);setError(false)
  try{
   const result=await buyerQuery("compras_comprador_enviar_avaliar",{p_id:id})
   const decision=readBuyerOrderOutcome(result.data)
   if(result.error||!decision)throw Error()
   setOutcome(buyerOrderNotice(decision))
   router.refresh()
  }catch{setError(true)}finally{setBusy(false)}
 }
 return <><button className="rounded-lg border px-3 py-2" disabled={busy} onClick={send}>Enviar e avaliar pelo OTB</button>{outcome&&<p role="status">{outcome}</p>}{error&&<p role="alert">Falha ao enviar o rascunho.</p>}</>
}
