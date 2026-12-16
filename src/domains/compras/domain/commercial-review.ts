import {PURCHASE_REVIEW_QUEUE} from "./purchase-portals"

export const commercialReviewPath=PURCHASE_REVIEW_QUEUE
export function isCommercialReviewPath(path:string) {
 return path===commercialReviewPath||new RegExp("^"+commercialReviewPath+"/[1-9]\\d{0,14}$").test(path)
}

export const reviewTone={
 green:"border-emerald-300 bg-emerald-50 text-emerald-800",
 yellow:"border-amber-300 bg-amber-50 text-amber-900",
 red:"border-red-300 bg-red-50 text-red-800",
 neutral:"border-border bg-muted/40 text-muted-foreground",
} as const

export const reviewNumber=(v:unknown):number|null=>
 (typeof v==="number"||typeof v==="string"&&v.trim()!=="")&&Number.isFinite(Number(v))?Number(v):null

export function reviewCoverage(stock:number|null,sales:number|null,period:number,target:number|null):{days:number|null;tone:keyof typeof reviewTone;label:string}{
 if(stock===null)return {days:null,tone:"neutral",label:"Sem estoque registrado"}
 if(sales===null||period<=0)return {days:null,tone:"neutral",label:"Giro indisponível"}
 if(sales<=0)return {days:null,tone:"neutral",label:"Sem giro no período"}
 const days=Math.max(0,stock)*period/sales
 if(stock<=0)return {days,tone:"red",label:"Ruptura"}
 if(target===null||target<0)return {days,tone:"neutral",label:"Sem meta cadastrada"}
 if(days>=target)return {days,tone:"green",label:"Na meta ou acima"}
 if(days<=15)return {days,tone:"red",label:"Cobertura crítica"}
 return {days,tone:"yellow",label:"Abaixo da meta"}
}

export function reviewCurves(raw:unknown,branch:string){
 if(!raw||typeof raw!=="object"||Array.isArray(raw))return "—"
 const values=raw as Record<string,unknown>
 const valid=(value:unknown):value is "A"|"B"|"C"=>value==="A"||value==="B"||value==="C"
 if(branch!=="REDE")return valid(values[branch])?values[branch]:"—"
 return ["BDS","CG","RIO","CX","PG","AN"].filter(b=>valid(values[b])).map(b=>b+" "+values[b]).join(" · ")||"—"
}

export const commercialStatus:Record<string,string>={
 EM_REVISAO:"Aguardando decisão",EM_ANALISE:"Aguardando decisão",AGUARDANDO_VERBA:"Etapa financeira anterior",AUTORIZADO_SISCOM:"Autorizado para lançar no SISCOM",REPROVADO:"Reprovado",DEVOLVIDO:"Devolvido",CANCELADO:"Cancelado",
}

/** The coverage query reports explicit zero for sold items absent from a fully loaded branch. */
export function reviewStock(direct:unknown,stockFromCoverage:unknown,coverageComplete:boolean){
 return reviewNumber(direct)??(coverageComplete&&reviewNumber(stockFromCoverage)===0?0:null)
}
export function reviewTarget(calculated:unknown,configured:{days:unknown;month:unknown}|undefined,month:string){
 const planned=reviewNumber(calculated)
 if(planned!==null&&planned>=0)return {days:planned,reference:false}
 const days=configured?.month===month?reviewNumber(configured.days):null
 return days!==null&&days>=0?{days,reference:true}:{days:null,reference:false}
}

// Projeção física na mesma filial e janela de giro, sem somar pedidos já pendentes.
export function projectedReviewDde(stock:number|null,sales:number|null,days:number,quantity:number|null){
 if(stock===null||sales===null||quantity===null||![stock,sales,days,quantity].every(Number.isFinite)||stock<0||sales<=0||days<=0||quantity<0)return null
 return (stock+quantity)*days/sales
}

export function auditCommercialReason(value:string){
 const reason=value.trim()
 if(reason.length>500)return null
 return !reason?"Sem observação informada.":reason.length<5?"Obs.: "+reason:reason
}

export function commercialReviewQueueQuery(values:{situacao?:unknown;filial?:unknown;busca?:unknown}){
 const params=new URLSearchParams()
 const status=typeof values.situacao==="string"&&["aprovacao","aprovados","reprovados","todos"].includes(values.situacao)?values.situacao:"aprovacao"
 params.set("situacao",status)
 if(typeof values.filial==="string"&&["BDS","CG","RIO","CX","PG","AN","CASSILANDIA","REDE"].includes(values.filial))params.set("filial",values.filial)
 if(typeof values.busca==="string"&&values.busca.trim())params.set("busca",values.busca.trim().slice(0,80))
 return params.toString()
}
