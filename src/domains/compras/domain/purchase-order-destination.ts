export const CASSILANDIA_PURCHASE_BRANCH="CASSILANDIA"
export const purchaseBranchLabel=(code:string)=>code===CASSILANDIA_PURCHASE_BRANCH?"Cassilândia":code
export const purchaseCatalogBranch=(code:string)=>code===CASSILANDIA_PURCHASE_BRANCH?"REDE":code

export function togglePurchaseDestination(current:readonly string[],code:string):string[]{
 if(code==="REDE")return ["REDE"]
 if(current.includes(code))return current.filter(c=>c!==code)
 if(code===CASSILANDIA_PURCHASE_BRANCH)return [code]
 return [...current.filter(c=>c!=="REDE"&&c!==CASSILANDIA_PURCHASE_BRANCH),code]
}

type Qty=Record<string,string>
type Allocations=Record<string,Qty>
export function changePurchaseDestination(current:readonly string[],next:readonly string[],quantities:Qty,allocations:Allocations){
 const oldBatch=current.length>1,newBatch=next.length>1
 const target=next[0]
 const removed=oldBatch?current.filter(b=>!next.includes(b)):[]
 const discarded=removed.filter(b=>Object.values(allocations).some(a=>a[b]?.trim()&&Number(a[b])!==0))
 if(oldBatch&&!newBatch){
  const codes=new Set([...Object.keys(quantities),...Object.keys(allocations)])
  return {quantities:Object.fromEntries([...codes].map(code=>[code,allocations[code]?.[target]??""])),allocations:{},discarded}
 }
 if(!newBatch)return {quantities,allocations:{},discarded}
 const first=current[0]
 if(!oldBatch)return {
  quantities,allocations:first!=="REDE"&&next.includes(first)?Object.fromEntries(Object.entries(quantities).filter(([,v])=>v.trim()!==""&&Number(v)!==0).map(([sku,v])=>[sku,{[first]:v}])):{},discarded,
 }
 return {quantities,allocations:Object.fromEntries(Object.entries(allocations).map(([sku,values])=>[sku,Object.fromEntries(Object.entries(values).filter(([branch])=>next.includes(branch)))])),discarded}
}
