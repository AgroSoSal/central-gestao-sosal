"use server"

import {redirect,RedirectType} from "next/navigation"
import {revalidatePath} from "next/cache"
import {createSupabaseServerClient} from "@/lib/supabase/server"
import {auditCommercialReason,commercialReviewPath,commercialReviewQueueQuery} from "@/domains/compras/domain/commercial-review"

export type CommercialResult={status:"idle"|"success"|"error";message:string}
export async function decideCommercialOrder(_previous:CommercialResult,form:FormData):Promise<CommercialResult>{
 const id=String(form.get("id")??""),revision=String(form.get("revision")??"")
 const action=String(form.get("decision")??""),reason=auditCommercialReason(String(form.get("reason")??""))
 if(!/^[1-9]\d{0,14}$/.test(id)||!/^[1-9]\d{0,14}$/.test(revision)||!["APROVAR","REPROVAR"].includes(action))
  return {status:"error",message:"Escolha aprovar ou reprovar o pedido."}
 if(reason===null)return {status:"error",message:"A observação deve ter no máximo 500 caracteres."}
 const client=await createSupabaseServerClient()
 if(!client)return {status:"error",message:"Conexão indisponível."}
 const {data:{user},error:session}=await client.auth.getUser()
 if(session||!user)return {status:"error",message:"Sessão expirada. Entre de novo e confira o pedido."}
 const {data,error}=await client.rpc("fn_gestao_pedido_decisao_manual_comercial",{p_id:Number(id),p_esperado:Number(revision),p_acao:action,p_motivo:reason})
 if(error||!Number.isSafeInteger(Number(data))||Number(data)<=0)return {status:"error",message:error?.code==="40001"?"O pedido já mudou. Atualize a página antes de decidir.":error?.code==="42501"?"Apenas Master ativo pode decidir.":error?.code==="22023"?"O pedido não está elegível ou tem dados incompletos. Confira fornecedor, comprador, pagamento, entrega, frete e o rateio, se for da Rede.":"Não foi possível confirmar a decisão. Confira a situação antes de tentar novamente."}
 revalidatePath(commercialReviewPath)
 revalidatePath(commercialReviewPath+"/"+id)
 revalidatePath("/compras/atendimento/rascunho/"+id)
 revalidatePath("/compras/comprador/pedidos")
 if(action==="APROVAR")redirect(commercialReviewPath+"?"+commercialReviewQueueQuery({situacao:form.get("situacao"),filial:form.get("filial"),busca:form.get("busca")}),RedirectType.replace)
 return {status:"success",message:"Reprovação registrada."}
}
