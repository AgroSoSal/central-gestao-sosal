import { PURCHASE_BRANCHES } from "./purchase-branch-allocation"
import {CASSILANDIA_PURCHASE_BRANCH} from "./purchase-order-destination"
const BATCH_BRANCHES=[...PURCHASE_BRANCHES,CASSILANDIA_PURCHASE_BRANCH] as const
type Branch=typeof BATCH_BRANCHES[number]
type Input={code:string;unitCost:number|null;quantities:Readonly<Record<string,string|undefined>>}
export type BatchPlan={ok:true;orders:{branch:Branch;total:number;items:{code:string;qty:number}[]}[];total:number}|{ok:false;reason:string}
function decimalFraction(value:number):[bigint,bigint]{
 const [mantissa,exponent="0"]=String(value).split("e")
 const [whole,fraction=""]=mantissa.split(".")
 const exp=Number(exponent)-fraction.length
 const n=BigInt(whole+fraction)
 const scale=BigInt("1"+"0".repeat(Math.abs(exp)))
 return exp<0?[n,scale]:[n*scale,BigInt(1)]
}

// Mesmo arredondamento por linha do valor numeric do PostgreSQL.
export function purchaseBatchLineCents(qty:number,unitCost:number,discount:number):number{
 const [cost,costScale]=decimalFraction(unitCost)
 const [pct,pctScale]=decimalFraction(discount)
 const numerator=BigInt(qty)*cost*(BigInt(100)*pctScale-pct)
 const denominator=costScale*pctScale
 return Number((BigInt(2)*numerator+denominator)/(BigInt(2)*denominator))
}
export function buildPurchaseBranchBatch(branches:readonly string[], rows:readonly Input[], discount:number):BatchPlan{
 const allowed=BATCH_BRANCHES.filter(b=>branches.includes(b))
 if(allowed.length<2||allowed.length!==branches.length)return {ok:false,reason:"Marque pelo menos duas filiais diferentes."}
 if(!rows.length||rows.length>40||new Set(rows.map(r=>r.code)).size!==rows.length)return {ok:false,reason:"Inclua de 1 a 40 itens sem duplicar códigos."}
 if(!Number.isFinite(discount)||discount<0||discount>=100)return {ok:false,reason:"Confira o desconto negociado."}
 const orders=allowed.map(branch=>({branch,items:[] as {code:string;qty:number}[],total:0}))
 for(const row of rows){
  if(row.unitCost===null||!Number.isFinite(row.unitCost)||row.unitCost<=0||row.unitCost>100_000_000)
   return {ok:false,reason:"Informe o preço de todos os itens."}
  let allocated=false
  for(const o of orders){
   const value=row.quantities[o.branch]?.trim()??""
   const qty=Number(value)
   if((value&&!/^\d+$/.test(value))||!Number.isSafeInteger(qty)||qty<0||qty>100_000_000)return {ok:false,reason:"Use quantidades inteiras por filial."}
   if(!qty)continue
   allocated=true
   o.items.push({code:row.code,qty})
   o.total+=purchaseBatchLineCents(qty,row.unitCost,discount)
  }
  if(!allocated)return {ok:false,reason:"Distribua cada item para pelo menos uma filial ou remova o item."}
 }
 if(orders.some(o=>!o.items.length||o.total<=0||o.total>10_000_000_000_000))return {ok:false,reason:"Cada filial marcada deve receber pelo menos um item com valor válido."}
 return {ok:true,total:orders.reduce((n,o)=>n+o.total,0)/100,orders:orders.map(o=>({...o,total:o.total/100}))}
}
