"use client"

import {useEffect,useState} from "react"
import {createSupabaseBrowserClient} from "@/lib/supabase/client"
import {purchasePortalNumbers} from "@/domains/compras/domain/purchase-portal-number"
import {PurchaseOrderReference} from "./purchase-order-reference"

export function PurchasePortalNumber({id,internalId}: {id:number|null;internalId?:number|null}) {
 const [result,setResult]=useState<{id:number;number?:number;status:"ready"|"error"}|null>(null)
 useEffect(()=>{
  if(id===null)return
  const controller=new AbortController()
  void (async()=>{
   try {
    const client=createSupabaseBrowserClient()
    if(!client)throw Error()
    const {data,error}=await client.rpc("compras_numeros_portal",{p_ids:[id]}).abortSignal(controller.signal)
    if(error)throw error
    if(!controller.signal.aborted)setResult({id,number:purchasePortalNumbers(data).get(id),status:"ready"})
   }catch{if(!controller.signal.aborted)setResult({id,status:"error"})}
  })()
  return ()=>controller.abort()
 },[id])
 const found=result?.id===id?result:null
 return <PurchaseOrderReference id={id} internalId={internalId} number={found?.number} status={id===null?"ready":found?.status??"loading"} confirmation/>
}
