"use server"
import {createSupabaseServerClient} from "@/lib/supabase/server"
import type {PurchaseSupplier} from "@/domains/compras/domain/supplier-analysis"

export async function searchPurchaseSuppliers(branch:string,term:string,exactCode=false):Promise<PurchaseSupplier[]|null>{
 if(typeof branch!=="string"||!["REDE","BDS","CG","RIO","CX","PG","AN","CASSILANDIA"].includes(branch)||typeof term!=="string"||typeof exactCode!=="boolean"||term.length>150)return null
 const client=await createSupabaseServerClient()
 if(!client)return null
 const {data,error}=await client.rpc("compras_buscar_fornecedores_siscom",{p_filial:branch,p_busca:term.trim(),p_codigo_exato:exactCode}).abortSignal(AbortSignal.timeout(6000))
 if(error||!Array.isArray(data))return null
 return data
}
