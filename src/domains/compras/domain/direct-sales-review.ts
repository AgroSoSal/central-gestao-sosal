import {requestBranches} from "./branch-requests"

export const DIRECT_REVIEW_PATH="/compras/revisar-vendas-casadas"
export const reviewStatuses={PENDENTE:"Em revisão",CONFIRMADA:"Confirmadas",DESCARTADA:"Descartadas"} as const

export function parseDirectReview(input:Record<string,unknown>){
 const filial=typeof input.filial==="string"?input.filial:""
 const codigo=typeof input.codigo==="string"?input.codigo.trim():""
 const data=typeof input.data==="string"?input.data:""
 const decisao=input.decisao
 const motivo=typeof input.motivo==="string"?input.motivo.trim():""
 if(!Object.hasOwn(requestBranches,filial)||!codigo||codigo.length>80||!/^\d{4}-\d{2}-\d{2}$/.test(data)||motivo.length>500) return null
 if(decisao==="DESCARTADA")return {filial,codigo,data,decisao,quantidade:null,motivo}
 if(decisao!=="CONFIRMADA"||typeof input.quantidade!=="string")return null
 const raw=input.quantidade.trim().replace(",",".")
 if(!/^\d{1,10}(?:\.\d{1,3})?$/.test(raw))return null
 const quantidade=Number(raw)
 if(quantidade<=0||quantidade>1000000000)return null
 return {filial,codigo,data,decisao,quantidade,motivo}
}
