import type {NeedPriority} from "./purchase-needs"

/** Consultation only. Neither calculates quantities nor authorizes orders or transfers. */
export function needWorklistAction(priority:NeedPriority,localTransferSignal:boolean,localRupture=false){
 if(priority==="pendente")return "Conferir dados da filial"
 if(priority==="acompanhar")return "Acompanhar a entrega"
 if(priority==="adequado")return localRupture?"Conferir estoque por filial":"Sem compra adicional"
 return localTransferSignal?"Conferir transferência primeiro":"Revisar reposição"
}
