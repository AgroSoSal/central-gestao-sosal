"use server"

import { revalidatePath } from "next/cache"
import { createSupabaseServerClient } from "@/lib/supabase/server"
import { BRANCH_REQUESTS_PATH, parseBranchRequest } from "@/domains/compras/domain/branch-requests"

type State = { message: string; ok: boolean }
const invalid = { message: "Não foi possível concluir. Confira os dados e tente novamente.", ok: false }
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export async function submitBranchRequest(_: State, form: FormData): Promise<State> {
 const item = parseBranchRequest({ code: form.get("produto"), quantity: form.get("quantidade"), reason: form.get("motivo") })
 const id = form.get("id")
 if (!item || typeof id !== "string" || !uuid.test(id)) return { message: "Selecione um produto e informe a quantidade e o motivo.", ok: false }
 const client = await createSupabaseServerClient()
 if (!client) return invalid
 const { data, error } = await client.rpc("compras_solicitacoes_criar", {p_id:id,p_codigo:item.code,p_quantidade:item.quantity,p_motivo:item.reason})
 if (error || !data) return invalid
 revalidatePath(BRANCH_REQUESTS_PATH)
 return { message: "Solicitação enviada ao comprador.", ok: true }
}

export async function updateBranchRequest(_: State, form: FormData): Promise<State> {
 const id = form.get("id"), status = form.get("situacao")
 if (typeof id !== "string" || !uuid.test(id) || (status !== "ATENDIDA" && status !== "EM_ANALISE")) return invalid
 const client = await createSupabaseServerClient()
 if (!client) return invalid
 const { data, error } = await client.rpc("compras_solicitacoes_atualizar", {p_id:id,p_estado:status})
 if (error) return invalid
 if (data !== true) return {message:"A solicitação já mudou ou não está disponível. Atualize a página.",ok:false}
 revalidatePath(BRANCH_REQUESTS_PATH)
 return {message:"Situação atualizada.",ok:true}
}
