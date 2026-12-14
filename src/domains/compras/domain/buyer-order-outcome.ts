import {internalReasonLabels,type InternalReason} from "./internal-order-decision"

type BuyerState="RESERVA_FINANCEIRA"|"REPROVADO"|"EM_ANALISE"
export type BuyerOrderOutcome={cotacao_id:number;estado:BuyerState;motivo:InternalReason|null;pedido_id:number|null;reserva_id:number|null}

const id=(v:unknown):number|null=>{const n=typeof v==="string"&&/^\d+$/.test(v)?Number(v):v;return typeof n==="number"&&Number.isSafeInteger(n)&&n>0?n:null}

export function readBuyerOrderOutcome(value:unknown):BuyerOrderOutcome|null{
 const legacy=id(value)
 if(legacy!==null)return {cotacao_id:legacy,estado:"EM_ANALISE",motivo:null,pedido_id:null,reserva_id:null}
 if(!value||typeof value!=="object"||Array.isArray(value))return null
 const x=value as Record<string,unknown>
 const cotacao_id=id(x.cotacao_id),pedido_id=id(x.pedido_id),reserva_id=id(x.reserva_id)
 if(cotacao_id===null)return null
 const estado=x.estado
 const motivo=typeof x.motivo==="string"&&Object.hasOwn(internalReasonLabels,x.motivo)?x.motivo as InternalReason:null
 if(estado==="RESERVA_FINANCEIRA"&&pedido_id!==null&&reserva_id!==null&&x.motivo==null)return {cotacao_id,estado,motivo:null,pedido_id,reserva_id}
 if((estado==="EM_ANALISE"||estado==="REPROVADO")&&motivo&&pedido_id===null&&reserva_id===null)return {cotacao_id,estado,motivo,pedido_id:null,reserva_id:null}
 return null
}

export function buyerOrderNotice(order:BuyerOrderOutcome){
 const label=order.estado==="RESERVA_FINANCEIRA"?"Aprovado: verba reservada.":order.estado==="REPROVADO"?"Pedido reprovado.":"Pedido em análise do Master."
 return "Protocolo #"+order.cotacao_id+" · "+label+(order.motivo?" "+internalReasonLabels[order.motivo]:"")
}
