"use server"
import {revalidatePath} from "next/cache"
import {createSupabaseServerClient} from "@/lib/supabase/server"
export type ReviewState={status:"idle"|"success"|"error";message:string}
export async function registerQuoteReview(_previous:ReviewState,form:FormData):Promise<ReviewState>{
 const id=String(form.get("id")??""),expected=String(form.get("expected")??""),action=String(form.get("action")??""),note=String(form.get("motivo")??"").trim()
 if(!/^[1-9]\d{0,14}$/.test(id)||!/^\d{1,15}$/.test(expected)||!["ENVIAR","VALIDAR","DEVOLVER","CANCELAR"].includes(action)||note.length<5||note.length>500)return {status:"error",message:"Confira a ação e a justificativa (5 a 500 caracteres)."}
 const supabase=await createSupabaseServerClient()
 if(!supabase)return {status:"error",message:"Conexão indisponível."}
 const {data:{user},error:authError}=await supabase.auth.getUser()
 if(authError||!user)return {status:"error",message:"Sessão expirada."}
 const {error}=await supabase.rpc("fn_gestao_pedido_revisao_registrar",{p_id:Number(id),p_esperado:Number(expected),p_acao:action,p_motivo:note})
 if(error)return {status:"error",message:error.code==="40001"?"Cotação alterada por outra sessão. Recarregue.":error.code==="42501"?"Somente Master ativo.":error.code==="22023"?"Ação inválida ou dados comerciais incompletos: confira fornecedor único, comprador, frete, chegada e pagamento.":"Não foi possível registrar a revisão."}
 revalidatePath("/compras/atendimento/rascunho/"+id)
 revalidatePath("/compras/atendimento")
 return {status:"success",message:"Revisão registrada. Nenhuma compra autorizada ou emitida."}
}
