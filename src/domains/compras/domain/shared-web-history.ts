import {webOrderNumber,webOrderStatus} from "./web-order-detail"
export function historyCursor(value:unknown):number|null{
 if(typeof value!=="string"||!/^[1-9]\d{0,14}$/.test(value))return null
 return webOrderNumber(value)??null
}
export function canMarkSiscomEntry(allowed:boolean,state:string,linked:string|null){
 return allowed&&state==="AUTORIZADO_SISCOM"&&!linked
}
export function sharedSiscomStatus(state:string,entered:boolean|null,linked:string|null){
 if(linked||state==="VINCULADO_SISCOM")return "Vinculado ao SISCOM"
 if(state==="AUTORIZADO_SISCOM")return entered===true?"Digitado (manual)":entered===false?"Não digitado":"Não conferido"
 if(state==="EM_REVISAO")return "Aguardando aprovação"
 return "—"
}

type DecisionTone="green"|"red"|"yellow"|"neutral"
export function sharedDecisionBadge(state:string):{label:string;tone:DecisionTone}{
 if(state==="AUTORIZADO_SISCOM")return {label:"Aprovado",tone:"green"}
 if(state==="VINCULADO_SISCOM")return {label:"Vinculado ao SISCOM",tone:"green"}
 if(state==="REPROVADO")return {label:"Reprovado",tone:"red"}
 if(state==="EM_REVISAO"||state==="EM_ANALISE")return {label:"Em análise",tone:"yellow"}
 const label=state==="AGUARDANDO_VERBA"?"Etapa anterior":
  Object.hasOwn(webOrderStatus,state)?webOrderStatus[state]:"Conferir situação"
 return {label,tone:"neutral"}
}
