"use server"

import {createSupabaseServerClient} from "@/lib/supabase/server"
import {loadPurchaseNeeds,needDates} from "@/domains/compras/server/load-purchase-needs"

export async function readNetworkAllocationTargets(codes:string[]):Promise<Record<string,number>|null>{
 if(!Array.isArray(codes)||codes.length<1||codes.length>40||new Set(codes).size!==codes.length||codes.some(code=>typeof code!=="string"||!/^[-A-Za-z0-9._]{1,60}$/.test(code)))return null
 try{
  const client=await createSupabaseServerClient()
  if(!client)return null
  const {data:{user},error}=await client.auth.getUser()
  if(error||!user)return null
  const access=await client.rpc("erp_acesso_estado")
  if(access.error||access.data?.master!==true)return null
  const {base}=needDates()
  const month=new Date(base+"T00:00:00Z")
  month.setUTCDate(1)
  month.setUTCMonth(month.getUTCMonth()+1)
  const result=await loadPurchaseNeeds(client,"REDE",base,month.toISOString().slice(0,10),codes,undefined,AbortSignal.timeout(6500))
  if(result.state!=="ready")return null
  return Object.fromEntries(result.rows.flatMap(r=>r.target===null?[]:[[r.product.produto_cod,r.target]]))
 }catch{return null}
}
