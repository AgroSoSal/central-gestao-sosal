"use server"
import {revalidatePath} from "next/cache"
import {createSupabaseServerClient} from "@/lib/supabase/server"
export type InternalOrderState={status:"idle"|"success"|"error";message:string}
export async function saveInternalOrder(_previous:InternalOrderState,form:FormData):Promise<InternalOrderState>{
 const id=String(form.get("id")??""),review=String(form.get("review")??""),note=String(form.get("motivo")??"").trim()
 if(!/^[1-9]\d{0,14}$/.test(id)||! /^[1-9]\d{0,14}$/.test(review)||note.length<5||note.length>500||form.get("confirmacao")!=="on")return {status:"error",message:"Confirme a gravação interna e informe a justificativa."}
 const supabase=await createSupabaseServerClient()
 if(!supabase)return {status:"error",message:"Conexão indisponível."}
 const {data:{user},error:authError}=await supabase.auth.getUser()
 if(authError||!user)return {status:"error",message:"Sessão expirada."}
 const {data,error}=await supabase.rpc("fn_gestao_pedido_interno_gravar",{p_id:Number(id),p_revisao:Number(review),p_motivo:note})
 if(error)return {status:"error",message:error.code==="42501"?"Somente Master ativo.":error.code==="22023"?"Revisão desatualizada, pedido vinculado ou classificação de produtos incompleta.":"Não foi possível gravar o pedido interno."}
 revalidatePath("/compras/atendimento/rascunho/"+id)
 revalidatePath("/compras/atendimento")
 revalidatePath("/compras/otb")
 return {status:"success",message:"Pedido interno #"+String(data)+" gravado no planejamento. Ainda não autorizado financeiramente."}
}
