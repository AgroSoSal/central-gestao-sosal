"use server"

import {createSupabaseServerClient} from "@/lib/supabase/server"

const allowed=new Set(["compras_comprador_catalogo","compras_comprador_historico","compras_comprador_rascunho","compras_minhas_filiais","compras_comprador_opcoes","compras_comprador_carteira","compras_comprador_meus_pedidos","compras_comprador_rupturas","compras_comprador_gravar","compras_comprador_gravar_avaliar","compras_comprador_enviar_avaliar","compras_comprador_previsao","compras_comprador_enviar_rascunho","compras_master_fila"])

/** RPCs check the session identity, role and branch again in Postgres. */
export async function buyerQuery(name:string,args:Record<string,unknown>){
 if(!allowed.has(name))return {data:null,error:{message:"Operação indisponível"}}
 const client=await createSupabaseServerClient()
 if(!client)return {data:null,error:{message:"Conexão indisponível"}}
 const {data,error}=await client.rpc(name,args)
 return {data,error:error?{message:error.message}:null}
}
