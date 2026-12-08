"use server"
import {revalidatePath} from "next/cache"
import {createSupabaseServerClient} from "@/lib/supabase/server"
export type ManualReleaseState={status:"idle"|"success"|"error";message:string}
export async function registerManualRelease(_previous:ManualReleaseState,form:FormData):Promise<ManualReleaseState>{
 const id=String(form.get("id")??""),responsavel=String(form.get("responsavel")??"").trim(),evidencia=String(form.get("evidencia")??"").trim()
 if(!/^[1-9]\d{0,14}$/.test(id)||responsavel.length<3||responsavel.length>150||evidencia.length<10||evidencia.length>500||form.get("confirmacao")!=="on")return {status:"error",message:"Informe o responsável e a evidência da autorização financeira."}
 const supabase=await createSupabaseServerClient()
 if(!supabase)return {status:"error",message:"Conexão indisponível."}
 const {data:{user},error:authError}=await supabase.auth.getUser()
 if(authError||!user)return {status:"error",message:"Sessão expirada."}
 const {error}=await supabase.rpc("fn_gestao_pedido_liberacao_manual_registrar",{p_id:Number(id),p_responsavel:responsavel,p_evidencia:evidencia,p_confirmacao:true})
 if(error)return {status:"error",message:error.code==="23505"?"Liberação já registrada. Recarregue.":error.code==="42501"?"Acesso restrito ao Master ativo.":error.code==="22023"?"Liberação recusada. Confira pedido vigente, filial e situação financeira.":"Não foi possível registrar a liberação."}
 for(const path of ["/compras/atendimento/rascunho/"+id,"/compras/pedidos-web/gerenciar","/compras/pedidos-web","/compras/pedidos-web/"+id,"/compras/comprador/pedidos","/compras/comprador/pedidos/"+id])revalidatePath(path)
 return {status:"success",message:"Aprovação manual documentada. Não foi criada reserva automática nem enviado pedido ao SISCOM."}
}
