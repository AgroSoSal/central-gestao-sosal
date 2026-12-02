"use server"

import { revalidatePath } from "next/cache"
import { createSupabaseServerClient } from "@/lib/supabase/server"
import { monthlyFields, validateMonthlyValues } from "@/domains/compras/domain/otb-monthly-plan"
import { validateOtbPremises } from "@/domains/compras/domain/otb-premises"

export type PremisesSaveState = { status: "idle" | "success" | "error"; message: string }

export async function saveOtbPremises(_previous: PremisesSaveState, data: FormData): Promise<PremisesSaveState> {
  let input
  try {
    input = validateOtbPremises({
      mes: String(data.get("mes") ?? ""),
      saldo: String(data.get("saldo") ?? ""),
      reserva: String(data.get("reserva") ?? ""),
      observacao: String(data.get("observacao") ?? ""),
    })
  } catch (cause) {
    return { status: "error", message: cause instanceof Error ? cause.message : "Premissas inválidas." }
  }

  const supabase = await createSupabaseServerClient()
  if (!supabase) return { status: "error", message: "Conexão Supabase indisponível." }
  const { data: { user }, error: authError } = await supabase.auth.getUser()
  if (!user || authError) return { status: "error", message: "Sua sessão expirou. Entre novamente." }

  // Dupla verificação Master: a RPC de escrita repete o controle no PostgreSQL.
  const { error: permissionError } = await supabase.rpc("fn_listar_decisoes_compra", { p_chaves: [] })
  if (permissionError) return { status: "error", message: "Somente Master ativo pode registrar premissas." }

  const { error } = await supabase.rpc("fn_otb_premissas_salvar", {
    p_inicio: input.forecastStart,
    p_saldo: input.openingCash,
    p_colchao: input.cashBuffer,
    p_observacao: input.notes,
  })
  if (error) return { status: "error", message: "Não foi possível salvar no Supabase. Nenhum valor foi considerado como OTB liberada." }

  revalidatePath("/compras/otb/premissas")
  revalidatePath("/compras/otb")
  return {
    status: "success",
    message: "Nova versão registrada no Supabase. A OTB permanece bloqueada até a projeção financeira completa ser homologada.",
  }
}

export async function saveMonthlyPlan(_previous:PremisesSaveState,data:FormData):Promise<PremisesSaveState>{
 const mes=String(data.get("mes")??"")
 const justification=String(data.get("justificativa")??"").trim()
 const values=Object.fromEntries(monthlyFields.map(f=>{const raw=String(data.get(f.key)??"").trim();return [f.key,raw===""?null:Number(raw.replace(",","."))]}))
 if(!/^20(?:2[5-9]|3[0-5])-(0[1-9]|1[0-2])$/.test(mes)||!validateMonthlyValues(values)||justification.length<5||justification.length>500)return {status:"error",message:"Preencha os 21 valores, entregas do cenário 90% positivas e uma justificativa válida. Ausência não vale zero."}
 const supabase=await createSupabaseServerClient()
 if(!supabase)return {status:"error",message:"Conexão indisponível."}
 const {data:{user},error:authError}=await supabase.auth.getUser()
 if(!user||authError)return {status:"error",message:"Sessão expirada."}
 const {error}=await supabase.rpc("fn_gestao_otb_planejamento_salvar",{p_mes:mes+"-01",p_valores:values,p_justificativa:justification})
 if(error)return {status:"error",message:"Não foi possível salvar a versão. Confira valores e permissão."}
 revalidatePath("/compras/otb/premissas");revalidatePath("/compras/otb");revalidatePath("/compras/dashboard")
 return {status:"success",message:"Versão registrada; simulações usarão as premissas deste mês. Nenhuma aprovação de OTB criada."}
}
