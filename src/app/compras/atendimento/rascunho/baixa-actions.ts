"use server"
import {revalidatePath} from "next/cache"
import {createSupabaseServerClient} from "@/lib/supabase/server"
export type SettlementState={status:"idle"|"success"|"error";message:string}
export async function settleOrder(_previous:SettlementState,form:FormData):Promise<SettlementState>{
 const id=String(form.get("id")??""),keys=form.getAll("titulo").map(String),note=String(form.get("evidencia")??"").trim()
 if(!/^[1-9]\d{0,14}$/.test(id)||keys.length<1||keys.length>40||new Set(keys).size!==keys.length||keys.some(k=>!k||k.length>200)||note.length<10||note.length>500||form.get("confirmacao")!=="on")return {status:"error",message:"Selecione os títulos e confirme a relação documental com o pedido."}
 const supabase=await createSupabaseServerClient()
 if(!supabase)return {status:"error",message:"Conexão indisponível."}
 const {data:{user},error:authError}=await supabase.auth.getUser()
 if(authError||!user)return {status:"error",message:"Sessão expirada."}
 const {error}=await supabase.rpc("fn_gestao_reserva_baixar",{p_id:Number(id),p_chaves:keys,p_evidencia:note})
 if(error)return {status:"error",message:error.code==="42501"?"Somente Master ativo.":error.code==="22023"?"Títulos não disponíveis, já utilizados ou pagamento não corresponde ao valor integral do pedido.":"Não foi possível registrar a baixa."}
 revalidatePath("/compras/atendimento/rascunho/"+id);revalidatePath("/compras/otb");revalidatePath("/compras")
 return {status:"success",message:"Baixa documentada. A nova posição de caixa do próximo dia não contará novamente as parcelas; a verba de compra consumida permanece registrada."}
}
