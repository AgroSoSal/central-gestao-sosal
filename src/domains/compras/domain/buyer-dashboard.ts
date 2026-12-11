import {requestBranches} from "./branch-requests"
export type BuyerBranch=keyof typeof requestBranches
export type DashboardBranch=BuyerBranch|"REDE"
const codes=Object.keys(requestBranches) as BuyerBranch[]
const isBranch=(value:unknown):value is BuyerBranch=>typeof value==="string"&&Object.hasOwn(requestBranches,value)
export function selectDashboardScope(allowed:readonly string[]|null,requested:string){
 if(!allowed)return null
 const valid=codes.filter(x=>allowed.includes(x))
 const network=allowed.includes("REDE")||valid.length===codes.length
 const choices:DashboardBranch[]=network?["REDE",...codes]:valid
 if(!choices.length)return null
 const branch=choices.find(x=>x===requested)??choices[0]
 return {branch,choices,network}
}
export function queueLabel(total:number|null,limit:number){
 return total===null?"Indisponível":total>limit?limit+"+":new Intl.NumberFormat("pt-BR").format(total)
}
export function needsDashboardLink(branch:DashboardBranch,status?:string,code?:string){
 const search=new URLSearchParams({filial:branch})
 if(status)search.set("situacao",status)
 if(code)search.set("busca",code)
 return "/compras/comprador/necessidades?"+search.toString()
}
const normalize=(s:string)=>s.normalize("NFD").replace(/[\u0300-\u036f]/g,"").trim().toLowerCase()
export function deliveryBranch(filial:string|null,shop:string|null):BuyerBranch|null{
 const key=filial?.trim().toUpperCase()
 if(isBranch(key))return key
 if(!shop)return null
 return codes.find(c=>normalize(shop)===normalize(requestBranches[c])||normalize(shop)===c.toLowerCase())??null
}
export const boardPriorities=["necessidade","todos","ruptura_filial","ruptura","critica","reposicao","acompanhar","pendente","adequado"] as const
export function normalizeBoardPriority(value:unknown){
 return typeof value==="string"&&boardPriorities.some(x=>x===value)?value:"necessidade"
}
