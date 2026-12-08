import type {createSupabaseServerClient} from "@/lib/supabase/server"
import {buildNeedRows,readNeedSource} from "@/domains/compras/domain/purchase-needs"
import {buildStockPlan2314,resolveStockPlan2314,stockPlanMonths2314} from "@/domains/compras/domain/stock-plan-2314"
import {interpretOtbAbcProjection} from "@/domains/compras/domain/otb-abc-projection-237"
import {interpretOtbOrderSource238} from "@/domains/compras/domain/otb-order-source-238"
import {interpretOtbStockPosition} from "@/domains/compras/domain/otb-position-source"
type Client=NonNullable<Awaited<ReturnType<typeof createSupabaseServerClient>>>
export function needDates(){
 const base=new Intl.DateTimeFormat("sv-SE",{timeZone:"America/Campo_Grande",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date())
 const [y,m]=base.split("-").map(Number)
 return {base,month:new Date(Date.UTC(y,m,1)).toISOString().slice(0,10)}
}
/** Mesmo plano DDE de Atendimento e OTB; não extrapola acordos da planilha. */
export async function loadPurchaseNeeds(client:Client,branch:string,base:string,month:string,codes:string[]|null=null){
 const [raw,position,abc,orders]=await Promise.all([
  client.rpc("fn_compras_carteira_necessidades",{p_filial:branch,p_data_base:base,p_codigos:codes}),
  client.rpc("fn_otb_posicao_subgrupos",{p_data_base:base}),
  client.rpc("fn_otb_abc_previsao_237",{p_data_base:base}),
  client.rpc("fn_otb_carteira_subgrupos_238",{p_data_base:base})
 ])
 const source=readNeedSource(raw.data,raw.error,base,branch)
 if(!source)return {state:"unavailable" as const,reason:"Estoque, giro ou carteira de pedidos indisponível/desatualizado. Não é possível calcular reposição segura."}
 const plan=buildStockPlan2314(interpretOtbStockPosition(position.data,position.error),interpretOtbAbcProjection(abc.data,abc.error),interpretOtbOrderSource238(orders.data,orders.error,base))
 const strict=stockPlanMonths2314.some(m=>m===month)
 const legacy=new Map<string,number>()
 if(!strict){
  const res=await client.rpc("fn_compras_plano_estoque_237",{p_busca:null,p_competencia:month,p_pagina:1,p_tamanho:100})
  if(!res.error&&Array.isArray(res.data)&&res.data.length===Number(res.data[0]?.total_itens))for(const r of res.data){
   if(typeof r.grupo_subgrupo==="string"&&r.competencia===month&&r.dde_meta!==null&&Number.isFinite(Number(r.dde_meta))&&Number(r.dde_meta)>=0)legacy.set(r.grupo_subgrupo,Number(r.dde_meta))
  }
 }
 const result=buildNeedRows(source.itens,p=>{
  if(plan.state!=="referencia"||!p.grupo_subgrupo||p.linha===null)return null
  return strict?resolveStockPlan2314(plan,p.grupo_subgrupo,p.linha,month)?.days??null:legacy.get(p.grupo_subgrupo)??null
 })
 return {state:"ready" as const,...result,source,month,warnings:plan.state==="referencia"?[...(plan.unmappedItems>0?["Carteira de compras com itens sem classificação por subgrupo: metas sugeridas são parciais."]:[]),...(plan.partialProductionCosts>0?["Custos de produção própria incompletos; matéria-prima e produção não entram nas sugestões de revenda."]:[])]:["Plano de estoque indisponível; metas não presumidas."]}
}
