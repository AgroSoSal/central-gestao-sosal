"use server"
import {revalidatePath} from "next/cache"
import {createSupabaseServerClient} from "@/lib/supabase/server"
import {loadOtbSnapshot} from "@/domains/compras/server/load-otb-snapshot"
import {certificationCandidate} from "@/domains/compras/server/otb-certification"
import {hasPurchaseFinancialAccess} from "@/domains/compras/server/purchase-financial-access"
export type CertificationState={status:"idle"|"success"|"error";message:string}
export async function certifyOtb(_previous:CertificationState,form:FormData):Promise<CertificationState>{
 const digest=String(form.get("digest")??""),note=String(form.get("evidencia")??"").trim()
 if(!/^[a-f0-9]{64}$/.test(digest)||note.length<10||note.length>500||form.get("confirmacao")!=="on")return {status:"error",message:"Confirme a revisão do cálculo e informe a evidência."}
 const supabase=await createSupabaseServerClient()
 if(!supabase)return {status:"error",message:"Conexão indisponível."}
 const {data:{user},error:authError}=await supabase.auth.getUser()
 if(authError||!user)return {status:"error",message:"Sessão expirada."}
 const {error:permission}=await supabase.rpc("fn_listar_decisoes_compra",{p_chaves:[]})
 if(permission||!await hasPurchaseFinancialAccess(supabase,user))return {status:"error",message:"Somente Master ativo."}
 try{
  const v=certificationCandidate(await loadOtbSnapshot(supabase))
  if(!v.candidate||v.blockers.length||v.digest!==digest)return {status:"error",message:"Fontes alteradas ou pendentes. Atualize a página e revise o cálculo."}
  const c=v.candidate
  const {data,error}=await supabase.rpc("fn_gestao_otb_homologar_calculo",{p_base:c.base,p_projecao:c.projection,p_tetos:c.caps,p_linhas:c.lines,p_semanas:c.weeks,p_primeira:c.first,p_abertura:c.opening,p_piso:c.floor,p_ressalvas:c.warnings,p_evidencia:note})
  if(error)return {status:"error",message:error.code==="42501"?"Somente Master ativo.":error.code==="P0001"?"Conferência atual do caixa ou divergências pendentes.":error.code==="22023"?"Projeção inconsistente ou já existe certificado do dia.":"Não foi possível homologar."}
  revalidatePath("/compras/otb");revalidatePath("/compras");revalidatePath("/compras/atendimento")
  return {status:"success",message:"Cálculo homologado sob certificado #"+String(data)+"."}
 }catch{return {status:"error",message:"Não foi possível recalcular as fontes. Nenhuma aprovação criada."}}
}
