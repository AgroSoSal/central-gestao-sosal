"use server"
import {revalidatePath} from "next/cache"
import {createSupabaseServerClient} from "@/lib/supabase/server"
export type LinkState={status:"idle"|"success"|"error";message:string}
export async function linkSiscomOrder(_previous:LinkState,form:FormData):Promise<LinkState>{
 const id=String(form.get("id")??""),pedido=String(form.get("pedido")??"").trim()
 if(!/^[1-9]\d{0,14}$/.test(id)||pedido.length<1||pedido.length>100||form.get("confirmacao")!=="on")return {status:"error",message:"Informe o número e confirme que o pedido já existe no SISCOM."}
 const supabase=await createSupabaseServerClient()
 if(!supabase)return {status:"error",message:"Conexão indisponível."}
 const {data:{user},error:authError}=await supabase.auth.getUser()
 if(authError||!user)return {status:"error",message:"Sessão expirada."}
 const {error}=await supabase.rpc("fn_gestao_cotacao_vincular_siscom",{p_id:Number(id),p_pedido:pedido})
 if(error)return {status:"error",message:error.code==="23505"?"Cotação ou pedido já vinculado.":error.code==="42501"?"Somente Master ativo.":error.code==="22023"?"Vínculo recusado: confira revisão, filial, fornecedor, data, SKU, quantidades e valores no último arquivo completo do SISCOM.":"Não foi possível conferir o vínculo."}
 revalidatePath("/compras/atendimento/rascunho/"+id)
 revalidatePath("/compras/atendimento")
 return {status:"success",message:"Vínculo documental registrado. Nenhum pedido foi emitido ou autorizado por esta ação."}
}
