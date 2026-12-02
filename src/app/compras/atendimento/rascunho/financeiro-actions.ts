"use server"
import {revalidatePath} from "next/cache"
import {createSupabaseServerClient} from "@/lib/supabase/server"
export type FinanceState={status:"idle"|"success"|"error";message:string}
export async function approveOrderFinance(_previous:FinanceState,form:FormData):Promise<FinanceState>{
 const id=String(form.get("id")??""),note=String(form.get("motivo")??"").trim()
 if(!/^[1-9]\d{0,14}$/.test(id)||note.length<5||note.length>500||form.get("confirmacao")!=="on")return {status:"error",message:"Informe a justificativa e confirme a reserva financeira."}
 const supabase=await createSupabaseServerClient()
 if(!supabase)return {status:"error",message:"Conexão indisponível."}
 const {data:{user},error:authError}=await supabase.auth.getUser()
 if(authError||!user)return {status:"error",message:"Sessão expirada."}
 const {data,error}=await supabase.rpc("fn_gestao_pedido_aprovar_financeiro",{p_id:Number(id),p_motivo:note})
 if(error)return {status:"error",message:error.code==="42501"?"Somente Master ativo.":error.code==="P0001"?"Caixa, premissas, projeção ou limites oficiais ainda não homologados.":error.code==="22023"?"Pedido não atende aos dados obrigatórios, K22–K26 ou saldo disponível. Confira a negociação.":"Não foi possível reservar a verba."}
 for(const path of ["/compras","/compras/atendimento","/compras/otb","/compras/atendimento/rascunho/"+id])revalidatePath(path)
 return {status:"success",message:"Reserva financeira #"+String(data)+" registrada. A emissão no SISCOM permanece separada."}
}

export async function reverseOrderFinance(_previous:FinanceState,form:FormData):Promise<FinanceState>{
 const id=String(form.get("id")??""),note=String(form.get("evidencia")??"").trim()
 if(!/^[1-9]\d{0,14}$/.test(id)||note.length<10||note.length>500||form.get("nao_emitido")!=="on")return {status:"error",message:"Confirme que o pedido não foi emitido e informe a evidência."}
 const supabase=await createSupabaseServerClient()
 if(!supabase)return {status:"error",message:"Conexão indisponível."}
 const {data:{user},error:authError}=await supabase.auth.getUser()
 if(authError||!user)return {status:"error",message:"Sessão expirada."}
 const {error}=await supabase.rpc("fn_gestao_pedido_estornar_financeiro",{p_id:Number(id),p_evidencia:note})
 if(error)return {status:"error",message:error.code==="42501"?"Somente Master ativo.":error.code==="22023"?"Reserva inexistente ou pedido emitido: exige conciliação fiscal e financeira.":"Não foi possível estornar."}
 for(const path of ["/compras","/compras/atendimento","/compras/otb","/compras/atendimento/rascunho/"+id])revalidatePath(path)
 return {status:"success",message:"Reserva estornada e pedido interno cancelado."}
}
