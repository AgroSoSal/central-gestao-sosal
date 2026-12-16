"use client"

import {useEffect,useState} from "react"
import {createSupabaseBrowserClient} from "@/lib/supabase/client"
import {purchasePortalNumbers} from "@/domains/compras/domain/purchase-portal-number"

export function PurchasePortalNumber({id}: {id:number|null}) {
 const [found,setFound]=useState<{id:number;number:number}|null>(null)
 useEffect(()=>{
  if(id===null)return
  const client=createSupabaseBrowserClient()
  if(!client)return
  const controller=new AbortController()
  void (async()=>{
   try{
    const {data,error}=await client.rpc("compras_numeros_portal",{p_ids:[id]}).abortSignal(controller.signal)
    const number=!error?purchasePortalNumbers(data).get(id):undefined
    if(number!==undefined&&!controller.signal.aborted)setFound({id,number})
   }catch{/* Confirmation keeps the internal protocol even when number lookup is unavailable. */}
  })()
  return ()=>controller.abort()
 },[id])
 return found&&found.id===id?<p className="mt-1 text-sm font-semibold">Nº do pedido no portal: {found.number}</p>:null
}
