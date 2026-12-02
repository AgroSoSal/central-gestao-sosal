import { dashboardReference, type DashboardReferenceRow } from "./dashboard-zacarini-237"
export const monthlyFields = [
 {key:"fluxo_meta_comercial_mes",label:"Meta comercial",group:"Fluxo semanal"},
 {key:"fluxo_extra_saude_mes",label:"Venda extra Saúde",group:"Fluxo semanal"},
 ...["noventa","plano","historico"].flatMap(s=>[
 {key:"proj_faturamento_"+s,label:"Faturamento",group:s},
 ...[1,2,3,4].map(l=>({key:"proj_entrega_"+s+"_linha_"+l,label:"Entrega linha "+l,group:s})),
 ]),
 ...[1,2,3,4].map(l=>({key:"proj_cmv_base_linha_"+l,label:"CMV-base linha "+l,group:"Custo base cenário 90%"})),
]
export type MonthlyPlan={id:number;mes:string;valores:Record<string,number>;justificativa:string;registrado_em:string}
export function addPlanMonths(start:string,n:number){const d=new Date(start+"T12:00:00Z");d.setUTCMonth(d.getUTCMonth()+n);return d.toISOString().slice(0,10)}
export function validateMonthlyValues(values:Record<string,unknown>):values is Record<string,number>{
 return Object.keys(values).length===monthlyFields.length && monthlyFields.every(f=>{
  const v=values[f.key];return typeof v==="number"&&Number.isFinite(v)&&v>=0&&v<=1e12&&(!f.key.startsWith("proj_entrega_noventa_")||v>0)
 })
}
export function plannedValue(refs:readonly DashboardReferenceRow[],plans:readonly MonthlyPlan[],key:string,month:string|null):number|null{
 if(month!==null&&monthlyFields.some(f=>f.key===key)){
  const rows=plans.filter(p=>p.mes===month)
  if(rows.length>0)return rows.length===1&&validateMonthlyValues(rows[0].valores)?rows[0].valores[key]:null
 }
 return dashboardReference(refs,key,month).valor
}

/** Diagnóstico das 21 entradas de cada competência. Uma versão registrada não é
 * uma homologação financeira. Referências históricas permanecem identificadas. */
export function assessMonthlyPlanHorizon(refs: readonly DashboardReferenceRow[], plans: readonly MonthlyPlan[] | null, start: string) {
 if (!/^20\d{2}-(0[1-9]|1[0-2])-01$/.test(start)) return []
 return Array.from({length:12},(_,i)=>{
  const mes=addPlanMonths(start,i)
  const versions=plans?.filter(p=>p.mes===mes)??[]
  const source=plans===null?"indisponivel":versions.length===0?"referencia":versions.length===1&&validateMonthlyValues(versions[0].valores)?"versionado":"invalido"
  const missing=monthlyFields.filter(f=>{
   if(source==="indisponivel"||source==="invalido")return true
   const v=plannedValue(refs,plans??[],f.key,mes)
   return v===null||!Number.isFinite(v)||v<0||v>1e12||(f.key.startsWith("proj_entrega_noventa_")&&v<=0)
  })
  return {mes,source,missing,complete:missing.length===0,available:monthlyFields.length-missing.length,versionId:source==="versionado"?versions[0].id:null}
 })
}
