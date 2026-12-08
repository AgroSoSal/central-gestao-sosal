import {branchDetails,type NeedRow,type NeedBranchDetail} from "./purchase-needs"
export type LocalCurve="A"|"B"|"C"
export type TransferSuggestion={code:string;description:string;line:number;group:string;supplier:string;origin:string;destination:string;originCurve:LocalCurve;destinationCurve:LocalCurve;urgency:"ruptura"|"critica"|"reposicao";quantity:number;value:number|null;cost:number|null;originStock:number;destinationStock:number;originDaily:number;destinationDaily:number;originBefore:number;originAfter:number;destinationBefore:number;destinationAfter:number;target:number;originAvailable:number;destinationNeed:number;destinationRemaining:number;incoming:number;internal:number;held:number}
function curve(row:NeedRow,branch:string):LocalCurve|null{
 const raw=row.product.curvas_filiais
 if(!raw||typeof raw!=="object"||Array.isArray(raw))return null
 const v=(raw as Record<string,unknown>)[branch]
 return v==="A"||v==="B"||v==="C"?v:null
}
const urgencyRank={ruptura:0,critica:1,reposicao:2}
const curveRank={A:0,B:1,C:2}
function eligible(d:NeedBranchDetail){return d.status!=="pendente"&&d.daily!==null&&d.daily>0&&d.stock!==null&&d.stock>=0&&d.target!==null&&d.target>0&&d.quantity!==null&&d.excess!==null}
function urgency(d:NeedBranchDetail):TransferSuggestion["urgency"]{return d.stock===0?"ruptura":d.dde!==null&&d.dde<=15?"critica":"reposicao"}
/** Allocate each SKU once across the six branches. Filters are applied only after
 * allocation; they cannot reuse the same donor stock. Only physical surplus
 * above target can leave a branch; future orders never fund a transfer. */
export function suggestTransfers(rows:readonly NeedRow[]):TransferSuggestion[]{
 const result:TransferSuggestion[]=[]
 for(const row of rows){
  const detail=branchDetails(row)
  if(!detail||detail.some(d=>d.status==="pendente"))continue
  const candidates=detail.flatMap(d=>{const abc=curve(row,d.branch);return eligible(d)&&abc?[{d,abc,stock:d.stock!,available:d.excess!,remaining:d.quantity!}]:[]})
  const donors=candidates.filter(x=>x.available>0).sort((a,b)=>curveRank[b.abc]-curveRank[a.abc]||b.available-a.available||a.d.branch.localeCompare(b.d.branch))
  const receivers=candidates.filter(x=>x.remaining>0).sort((a,b)=>urgencyRank[urgency(a.d)]-urgencyRank[urgency(b.d)]||curveRank[a.abc]-curveRank[b.abc]||a.d.dde!-b.d.dde!||a.d.branch.localeCompare(b.d.branch))
  for(const dest of receivers){
   for(const orig of donors){
    if(dest.remaining<=0)break
    if(orig.d.branch===dest.d.branch||orig.available<=0)continue
    const quantity=Math.min(orig.available,dest.remaining)
    if(quantity<=0)continue
    const od=orig.d.daily!,dd=dest.d.daily!,target=orig.d.target!
    result.push({code:row.product.produto_cod,description:row.product.descricao??row.product.produto_cod,line:row.product.linha!,group:row.product.grupo_subgrupo??"",supplier:row.product.fornecedor??"",origin:orig.d.branch,destination:dest.d.branch,originCurve:orig.abc,destinationCurve:dest.abc,urgency:urgency(dest.d),quantity,value:row.cost===null?null:quantity*row.cost,cost:row.cost,originStock:orig.stock,destinationStock:dest.stock,originDaily:od,destinationDaily:dd,originBefore:orig.stock/od,originAfter:(orig.stock-quantity)/od,destinationBefore:dest.stock/dd,destinationAfter:(dest.stock+quantity)/dd,target,originAvailable:orig.available,destinationNeed:dest.remaining,destinationRemaining:dest.remaining-quantity,incoming:dest.d.incoming!,internal:dest.d.internal!,held:dest.d.held!})
    orig.available-=quantity;orig.stock-=quantity
    dest.remaining-=quantity;dest.stock+=quantity
   }
  }
 }
 return result.sort((a,b)=>urgencyRank[a.urgency]-urgencyRank[b.urgency]||curveRank[a.destinationCurve]-curveRank[b.destinationCurve]||a.destinationBefore-b.destinationBefore||a.code.localeCompare(b.code)||a.origin.localeCompare(b.origin))
}
export function transferSummary(items:readonly TransferSuggestion[]){
 return {skus:new Set(items.map(x=>x.code)).size,movements:items.length,quantity:items.reduce((s,x)=>s+x.quantity,0),value:items.reduce((s,x)=>s+(x.value??0),0),missingCost:new Set(items.filter(x=>x.value===null).map(x=>x.code)).size,ruptures:new Set(items.filter(x=>x.urgency==="ruptura").map(x=>x.code+"|"+x.destination)).size}
}
