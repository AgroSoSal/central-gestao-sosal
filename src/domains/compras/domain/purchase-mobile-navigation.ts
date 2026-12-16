import {PURCHASE_ENTRY,PURCHASE_REVIEW_QUEUE} from "./purchase-portals"

export function isMobilePurchaseMainLink(href:string,reviewAccess:boolean){
 return href===PURCHASE_ENTRY||href==="/compras/novo-pedido"||
  href===(reviewAccess?PURCHASE_REVIEW_QUEUE:"/compras/comprador/pedidos")
}
