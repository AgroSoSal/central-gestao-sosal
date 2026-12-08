import type {ManagementPurchaseItem} from "@/components/compras/management-table"
export type DeliveryCategory="mercadoria"|"despesa"|"investimento"|"sem_classificacao"
export type DeliveryStatus="atrasada"|"proximos7"|"sem_previsao"|"futura"
export type DeliveryItem=ManagementPurchaseItem&{categoria:DeliveryCategory;grupo:string|null;filial_nf:string|null;condicao_pagamento:string|null;previsao_entrega:string|null;proximo_contato:string|null;status_entrega:string|null;atualizado_em:string|null;estoque_local:number|string|null;giro90_local:number|string|null}
export function readDeliverySource(raw:unknown):{base:string;rows:DeliveryItem[]}|null{
 if(!raw||typeof raw!=="object")return null
 const r=raw as {base?:unknown;total?:unknown;rows?:unknown}
 if(typeof r.base!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(r.base)||!Array.isArray(r.rows)||r.rows.length!==Number(r.total)||r.rows.length>2000)return null
 const keys=new Set<string>()
 for(const x of r.rows){
  if(!x||!x.loja||!x.pedido||!x.produto_codigo||!["mercadoria","despesa","investimento","sem_classificacao"].includes(x.categoria)||x.quantidade_pendente===null||!Number.isFinite(Number(x.quantidade_pendente))||Number(x.quantidade_pendente)<=0)return null
  const k=JSON.stringify([x.loja,x.pedido,x.produto_codigo])
  if(keys.has(k))return null
  keys.add(k)
 }
 return {base:r.base,rows:r.rows as DeliveryItem[]}
}
export const deliveryKey=(x:DeliveryItem)=>JSON.stringify([x.loja,x.pedido,x.produto_codigo])
export const orderKey=(x:DeliveryItem)=>JSON.stringify([x.loja,x.pedido])
export function dateAdd(base:string,days:number){const d=new Date(base+"T00:00:00Z");d.setUTCDate(d.getUTCDate()+days);return d.toISOString().slice(0,10)}
export function deliveryStatus(x:DeliveryItem,base:string):DeliveryStatus{
 const d=x.previsao_entrega?.slice(0,10)
 if(!d)return "sem_previsao"
 if(d<base)return "atrasada"
 return d<=dateAdd(base,7)?"proximos7":"futura"
}
export function isLocalRupture(x:DeliveryItem){return x.categoria==="mercadoria"&&x.estoque_local!==null&&Number(x.estoque_local)===0&&x.giro90_local!==null&&Number(x.giro90_local)>0}
export function isPartial(x:DeliveryItem){return x.quantidade_recebida!==null&&Number(x.quantidade_recebida)>0}
export function deliverySummary(rows:readonly DeliveryItem[],base:string){
 return {items:rows.length,orders:new Set(rows.map(orderKey)).size,late:rows.filter(x=>deliveryStatus(x,base)==="atrasada").length,soon:rows.filter(x=>deliveryStatus(x,base)==="proximos7").length,missing:rows.filter(x=>deliveryStatus(x,base)==="sem_previsao").length,partial:rows.filter(isPartial).length,rupture:rows.filter(isLocalRupture).length,value:rows.reduce((s,x)=>s+(x.valor_pendente!==null&&Number.isFinite(Number(x.valor_pendente))?Number(x.valor_pendente):0),0),missingValue:rows.filter(x=>x.valor_pendente===null||!Number.isFinite(Number(x.valor_pendente))).length}
}
export function orderItems(rows:readonly DeliveryItem[],item:DeliveryItem){return rows.filter(x=>x.loja===item.loja&&x.pedido===item.pedido)}
export function bulkPayload(rows:readonly DeliveryItem[]){return rows.map(x=>({codigo:x.produto_codigo,versao:x.atualizado_em}))}
