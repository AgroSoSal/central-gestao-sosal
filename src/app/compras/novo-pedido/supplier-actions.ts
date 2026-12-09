"use server"
import {createSupabaseServerClient} from "@/lib/supabase/server"
import {buildSupplierAnalysisRows,productsForSupplier,resolveSupplier} from "@/domains/compras/domain/supplier-analysis"
import {readNeedSource} from "@/domains/compras/domain/purchase-needs"
import {loadPurchaseNeeds,needDates,readPurchaseNeedsRaw} from "@/domains/compras/server/load-purchase-needs"
import type {AttendanceProduct} from "@/components/compras/atendimento-fornecedor"
import type {SupplierAnalysisRow} from "@/components/compras/supplier-purchase-analysis"

type Response={state:"ready";rows:SupplierAnalysisRow[];complete:boolean;notice:string|null}|{state:"unavailable";reason:string}
const unavailable=(reason:string):Response=>({state:"unavailable",reason})
const catalogLimit=40

export async function loadSupplierAnalysis(branch:string,code:string):Promise<Response>{
 if(typeof branch!=="string"||!["REDE","BDS","CG","RIO","CX","PG","AN"].includes(branch)||typeof code!=="string"||!code.trim()||code.length>40)
  return unavailable("Filial ou fornecedor inválido.")
 const supabase=await createSupabaseServerClient()
 if(!supabase)return unavailable("Conexão indisponível.")
 const {data:{user},error}=await supabase.auth.getUser()
 if(error||!user)return unavailable("Entre novamente para consultar o catálogo.")
 try{
  const supplierList=await supabase.rpc("fn_compras_fornecedores_pedidos_web",{p_filial:branch}).abortSignal(AbortSignal.timeout(7000))
  if(supplierList.error||!Array.isArray(supplierList.data))return unavailable("Não foi possível confirmar o fornecedor.")
  const supplier=resolveSupplier(code,supplierList.data)
  if(!supplier||supplier.codigo!==code)return unavailable("Não foi possível identificar este fornecedor sem ambiguidade na filial.")
  const token=supplier.nome.trim().slice(0,60)
  if(token.length<2)return unavailable("Nome de fornecedor insuficiente para a pesquisa.")
  const catalog=await supabase.rpc("fn_compras_atendimento_catalogo",{p_busca:token,p_filial:branch,p_limite:catalogLimit}).abortSignal(AbortSignal.timeout(8000))
  if(catalog.error||!Array.isArray(catalog.data))return unavailable("Catálogo indisponível. Tente novamente ou pesquise por produto.")
  const products=productsForSupplier(catalog.data as AttendanceProduct[],supplier.nome)
  const complete=catalog.data.length<catalogLimit
  if(!products.length)return {state:"ready",rows:[],complete,notice:null}
  const {base,month}=needDates()
  const codes=products.map(p=>p.produto_cod)
  // The main catalogue fills missing stock with zero; only the validated daily source can report stock, movement or suggestions.
  const raw=await readPurchaseNeedsRaw(supabase,branch,base,codes).abortSignal(AbortSignal.timeout(8500))
  const source=raw.error?null:raw.data
  let notice:string|null=null,calculated:Awaited<ReturnType<typeof loadPurchaseNeeds>>|null=null
  if(readNeedSource(source,raw.error,base,branch)){
   try{calculated=await loadPurchaseNeeds(supabase,branch,base,month,codes,raw,AbortSignal.timeout(7000))}catch{ /* Keep the list and any independently confirmed metrics. */ }
   if(calculated?.state!=="ready")notice=calculated?.reason??"Não foi possível confirmar a sugestão de compra."
  }else notice="Reposição indisponível neste recorte: confira a atualização do estoque, giro e pedidos."
  return {state:"ready",rows:buildSupplierAnalysisRows(products,source,base,branch,calculated?.state==="ready"?calculated.rows:[]),complete,notice}
 }catch{return unavailable("Não foi possível concluir a consulta do fornecedor. Tente novamente.")}
}
