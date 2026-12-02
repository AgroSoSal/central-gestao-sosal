"use server"
import {revalidatePath} from "next/cache"
import {createSupabaseServerClient} from "@/lib/supabase/server"
import {validateBankEvidence} from "@/domains/compras/domain/bank-evidence"
export type BankEvidenceState={status:"idle"|"success"|"error";message:string}
export async function registerBankEvidence(_previous:BankEvidenceState,data:FormData):Promise<BankEvidenceState>{
 const parts=new Intl.DateTimeFormat("en-CA",{year:"numeric",month:"2-digit",day:"2-digit",timeZone:"America/Campo_Grande"}).formatToParts(new Date())
 const part=(name:string)=>parts.find(p=>p.type===name)?.value??""
 let input
 try{
  input=validateBankEvidence(String(data.get("conta")??""),String(data.get("data")??""),String(data.get("saldo")??""),String(data.get("evidencia")??""),part("year")+"-"+part("month")+"-"+part("day"))
 }catch(e){return {status:"error",message:e instanceof Error?e.message:"Dados inválidos."}}
 if(data.get("confirmacao")!=="on")return {status:"error",message:"Confirme que o saldo foi consultado no extrato bancário oficial."}
 const supabase=await createSupabaseServerClient()
 if(!supabase)return {status:"error",message:"Conexão indisponível."}
 const {data:{user},error:authError}=await supabase.auth.getUser()
 if(!user||authError)return {status:"error",message:"Sessão expirada. Entre novamente."}
 const current=data.get("ateste_atual")==="on"
 const {data:id,error}=current?await supabase.rpc("fn_gestao_caixa_atestar_atual",{p_conta:input.conta,p_data_saldo:input.date,p_saldo:input.amount,p_evidencia:input.evidence}):await supabase.rpc("fn_gestao_conferencia_bancaria_registrar",{p_conta:input.conta,p_data:input.date,p_saldo:input.amount,p_evidencia:input.evidence})
 if(error)return {status:"error",message:error.code==="42501"?"Acesso restrito ao Master ativo.":error.code==="22023"?"Não há saldo SISCOM único para a conta e data ou os valores são inválidos.":"Não foi possível salvar a evidência."}
 revalidatePath("/compras/otb/fluxo-caixa")
 revalidatePath("/compras/otb")
 return {status:"success",message:(current?"Ateste atual #":"Evidência #")+String(id)+" registrado. Nenhuma autorização financeira foi criada."}
}
