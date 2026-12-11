"use server"
import {revalidatePath} from "next/cache"
import {createSupabaseServerClient} from "@/lib/supabase/server"
import {DIRECT_REVIEW_PATH,parseDirectReview} from "@/domains/compras/domain/direct-sales-review"

export type ReviewState={ok:boolean;message:string}
export async function reviewDirectSale(_:ReviewState,form:FormData):Promise<ReviewState>{
 const parsed=parseDirectReview(Object.fromEntries(form))
 if(!parsed)return {ok:false,message:"Informe uma quantidade maior que zero para confirmar, ou escolha descartar."}
 const client=await createSupabaseServerClient()
 if(!client)return {ok:false,message:"Conexão indisponível. Tente novamente."}
 const {data,error}=await client.rpc("compras_vc_revisar",{p_filial:parsed.filial,p_codigo:parsed.codigo,p_dia:parsed.data,
  p_decisao:parsed.decisao,p_quantidade:parsed.quantidade,p_motivo:parsed.motivo})
 if(error?.code==="42501")return {ok:false,message:"Seu perfil não pode revisar esse caso."}
 if(error?.code==="22023")return {ok:false,message:"O caso mudou ou a quantidade excede a venda. Confira o recorte e tente novamente."}
 if(error)return {ok:false,message:"Não foi possível registrar a revisão. Tente novamente."}
 revalidatePath(DIRECT_REVIEW_PATH)
 return data===true?{ok:true,message:"Decisão registrada, sem alterar a reposição."}
   :{ok:false,message:"Este caso já foi revisado."}
}
