import {webOrderNumber} from "./web-order-detail"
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
