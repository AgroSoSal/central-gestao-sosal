"use server"

import {createSupabaseServerClient} from "@/lib/supabase/server"
import {loadOperationalNeeds,loadPurchaseNeeds,needDates} from "@/domains/compras/server/load-purchase-needs"
import type {ItemDdeSuggestion} from "@/domains/compras/domain/item-dde-suggestion"
import {PURCHASE_BRANCHES} from "@/domains/compras/domain/purchase-branch-allocation"

export async function readItemDdeSuggestion(scope:string,code:string):Promise<ItemDdeSuggestion|null>{
 if(!/^[-A-Za-z0-9._]{1,60}$/.test(code)||!([...PURCHASE_BRANCHES,"REDE"] as readonly string[]).includes(scope))return null
 try{
  const client=await createSupabaseServerClient()
  if(!client)return null
  const {data:{user},error}=await client.auth.getUser()
  if(error||!user)return null
  const access=await client.rpc("erp_acesso_estado")
  if(access.error)return null
  const {base,month}=needDates()
  const timeout=AbortSignal.timeout(6500)
  const result=access.data?.master===true
   ?await loadPurchaseNeeds(client,scope,base,month,[code],undefined,timeout)
   :await loadOperationalNeeds(client,scope,base,month,timeout,code)
  if(result.state!=="ready")return {quantity:null,target:null,reason:"Base ou meta indisponível para esta filial."}
  const item=result.rows.find(r=>r.product.produto_cod===code)
  return item?{quantity:item.quantity,target:item.target,reason:item.reason}:null
 }catch{return null}
}
