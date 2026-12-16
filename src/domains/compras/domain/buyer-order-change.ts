import type {WebOrderDetail} from "./web-order-detail"
export function buyerOrderMayChange(order:Pick<WebOrderDetail,"estado"|"revisao_editavel"|"filial">){
 return order.estado==="EM_REVISAO"&&typeof order.revisao_editavel==="number"&&Number.isSafeInteger(order.revisao_editavel)&&order.revisao_editavel>0
}
type Line={index:number;qty:string;price:string;discount:string}
export function buyerOrderChanges(lines:readonly Line[]){
 if(!lines.length||lines.length>40||new Set(lines.map(x=>x.index)).size!==lines.length)return null
 const parsed=lines.map(x=>({index:x.index,quantidade:Number(x.qty),preco:Number(x.price),desconto:Number(x.discount)}))
 return parsed.every(x=>Number.isInteger(x.index)&&x.index>=0&&x.index<40&&Number.isInteger(x.quantidade)&&x.quantidade>0&&x.quantidade<=1e8&&x.preco>0&&x.preco<=1e8&&x.desconto>=0&&x.desconto<100)?parsed:null
}

type CompleteLine={codigo:string;qty:string;price:string;discount:string}
export function completeBuyerOrderLines(lines:readonly CompleteLine[]){
 if(!lines.length||lines.length>40||new Set(lines.map(x=>x.codigo)).size!==lines.length||
  lines.some(x=>!/^[-A-Za-z0-9._]{1,60}$/.test(x.codigo)))return null
 const values=buyerOrderChanges(lines.map((line,index)=>({...line,index})))
 return values?.map(({index,quantidade,preco,desconto})=>({codigo:lines[index].codigo,quantidade,preco,desconto}))??null
}
