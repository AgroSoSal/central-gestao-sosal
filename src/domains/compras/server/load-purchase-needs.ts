import {readPartialPurchaseRuptures} from "@/domains/compras/domain/partial-purchase-ruptures"
import {cache} from "react"
import {describePurchaseCoverage} from "@/domains/compras/domain/purchase-coverage"
import type {createSupabaseServerClient} from "@/lib/supabase/server"
import {buildNeedRows,readNeedSource} from "@/domains/compras/domain/purchase-needs"
import {buildStockPlan2314,resolveStockPlan2314,stockPlanMonths2314,stockPlanTarget2314} from "@/domains/compras/domain/stock-plan-2314"
import {interpretOtbAbcProjection} from "@/domains/compras/domain/otb-abc-projection-237"
import {interpretOtbOrderSource238} from "@/domains/compras/domain/otb-order-source-238"
import {interpretOtbStockPosition} from "@/domains/compras/domain/otb-position-source"
type Client=NonNullable<Awaited<ReturnType<typeof createSupabaseServerClient>>>
export function needDates(){
 const base=new Intl.DateTimeFormat("sv-SE",{timeZone:"America/Campo_Grande",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date())
 const [y,m]=base.split("-").map(Number)
 return {base,month:new Date(Date.UTC(y,m,1)).toISOString().slice(0,10)}
}
// The branch board also checks the network for transfer suggestions.
const withDeadline=<T extends {abortSignal(signal:AbortSignal):T}>(read:T,signal?:AbortSignal)=>signal?read.abortSignal(signal):read
const readSharedPlanSources=cache((client:Client,base:string,signal?:AbortSignal)=>Promise.all([
 withDeadline(client.rpc("fn_otb_posicao_subgrupos",{p_data_base:base}),signal),
 withDeadline(client.rpc("fn_otb_abc_previsao_237",{p_data_base:base}),signal),
 withDeadline(client.rpc("fn_otb_carteira_subgrupos_238",{p_data_base:base}),signal),
]))
export const readPurchaseNeedsRaw=(client:Client,branch:string,base:string,codes:string[]|null)=>
 client.rpc("fn_compras_carteira_necessidades",{p_filial:branch,p_data_base:base,p_codigos:codes})

/** Mesmo plano DDE de Atendimento e OTB; não extrapola acordos da planilha. */
export async function loadPurchaseNeeds(client:Client,branch:string,base:string,month:string,codes:string[]|null=null,rawResult?:Awaited<ReturnType<typeof readPurchaseNeedsRaw>>,signal?:AbortSignal){
 const [raw,[position,abc,orders]]=await Promise.all([
  rawResult??withDeadline(readPurchaseNeedsRaw(client,branch,base,codes),signal),
  readSharedPlanSources(client,base,signal),
 ])
 signal?.throwIfAborted()
 const coverage=describePurchaseCoverage(raw.data,raw.error,base,branch)
 const partial=()=>readPartialPurchaseRuptures(raw.data,raw.error,base,branch)
 const source=readNeedSource(raw.data,raw.error,base,branch)
 if(!source){
  const timedOut=raw.error?.code==="57014"||raw.error?.code==="504"
  const reason=timedOut?"A consulta da carteira excedeu o tempo limite. Tente atualizar.":raw.error?"Não foi possível consultar a carteira. Tente atualizar.":"A base não passou na conferência de data ou cobertura. A reposição não foi calculada."
  return {state:"unavailable" as const,reason,coverage,partial:partial()}
 }
 const stock=interpretOtbStockPosition(position.data,position.error)
 const projection=interpretOtbAbcProjection(abc.data,abc.error)
 const orderSource=interpretOtbOrderSource238(orders.data,orders.error,base)
 const unavailable=[...(stock.status!=="conectado"?["posição de estoque por subgrupo"]:[]),...(projection.state!=="conectado"?["projeção ABC"]:[]),...(orderSource.state!=="conectado"?["carteira por subgrupo"]:[])]
 if(unavailable.length){
  console.warn("[compras/necessidades] fontes indisponíveis", {base,branch,position:position.error?.code,abc:abc.error?.code,orders:orders.error?.code})
  return {state:"unavailable" as const,coverage,partial:partial(),reason:"Não foi possível carregar "+unavailable.join(", ")+". Atualize a consulta. Não há cálculo válido de necessidade ou transferência nesta execução."}
 }
 const plan=buildStockPlan2314(stock,projection,orderSource)
 const strict=stockPlanMonths2314.some(m=>m===month)
 const legacy=new Map<string,number>()
 if(!strict){
  const res=await withDeadline(client.rpc("fn_compras_plano_estoque_237",{p_busca:null,p_competencia:month,p_pagina:1,p_tamanho:100}),signal)
  signal?.throwIfAborted()
  if(!res.error&&Array.isArray(res.data)&&res.data.length===Number(res.data[0]?.total_itens))for(const r of res.data){
   if(typeof r.grupo_subgrupo==="string"&&r.competencia===month&&r.dde_meta!==null&&Number.isFinite(Number(r.dde_meta))&&Number(r.dde_meta)>=0)legacy.set(r.grupo_subgrupo,Number(r.dde_meta))
  }
 }
 const result=buildNeedRows(source.itens,p=>{
  if(plan.state!=="referencia"||!p.grupo_subgrupo||p.linha===null)return null
  return strict?resolveStockPlan2314(plan,p.grupo_subgrupo,p.linha,month)?.days??null:legacy.get(p.grupo_subgrupo)??null
 })
 if(result.rows.length>0&&result.rows.every(r=>r.target===null))return {state:"unavailable" as const,coverage,partial:partial(),reason:"Metas de DDE indisponíveis para a competência selecionada. Não é possível calcular reposição ou transferências."}
 return {state:"ready" as const,...result,source,month,warnings:plan.state==="referencia"?[...(plan.unmappedItems>0?["Carteira de compras com itens sem classificação por subgrupo: metas sugeridas são parciais."]:[]),...(plan.partialProductionCosts>0?["Custos de produção própria incompletos; matéria-prima e produção não entram nas sugestões de revenda."]:[])]:["Plano de estoque indisponível; metas não presumidas."]}
}

export async function loadOperationalNeeds(client:Client,branch:string,base:string,month:string,signal?:AbortSignal,code?:string){
 const {data,error}=await withDeadline(client.rpc("compras_reposicao_operacional",{p_filial:branch,p_data_base:base,...(code?{p_codigo:code}:{})}),signal)
 const source=readNeedSource(data,error,base,branch)
 const coverage=describePurchaseCoverage(data,error,base,branch)
 if(!source||!Array.isArray(data?.metas_operacionais))return {state:"unavailable" as const,coverage,partial:readPartialPurchaseRuptures(data,error,base,branch),reason:"A carteira ou o plano da filial está indisponível para esta data-base."}
 const targets=new Map<string,{observado:number|null;sem_giro:boolean}>()
 for(const m of data.metas_operacionais)targets.set(m.linha+"|"+m.grupo,m)
 const result=buildNeedRows(source.itens,p=>{
  if(!p.grupo_subgrupo||p.linha==null)return null
  const m=targets.get(p.linha+"|"+p.grupo_subgrupo)
  return stockPlanTarget2314(p.grupo_subgrupo,p.linha,m?.observado??null,month,m?.sem_giro??false)?.days??null
 })
 return {state:"ready" as const,...result,source,month,warnings:[] as string[]}
}
