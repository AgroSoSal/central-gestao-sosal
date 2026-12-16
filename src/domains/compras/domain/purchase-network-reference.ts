export const purchaseUnits=["UN","CX","PCT","KG","G","L","ML","M","M²","M³","SC","FD","PAR","KIT","H","SV"] as const
export function readPurchaseUnit(value:unknown):string{
 if(typeof value!=="string")return ""
 const unit=value.trim().toUpperCase()
 return /^[A-Z0-9²³ .\/-]{1,12}$/.test(unit)?unit:""
}
const positive=(x:unknown)=>((typeof x==="number"||typeof x==="string"&&x.trim()!=="")&&Number.isFinite(Number(x))&&Number(x)>0&&Number(x)<=1e9)?Number(x):null
function networkPriceRatio(price:unknown,reference:unknown){
 const p=positive(price),r=positive(reference)
 if(p===null||r===null)return null
 const n=Math.round(p*10000),old=Math.round(r*10000)
 return n<=0||old<=0?null:{difference:n-old,old}
}
export function networkPriceDifference(price:unknown,reference:unknown){
 const value=networkPriceRatio(price,reference)
 return value===null?null:value.difference*100/value.old
}
export function networkPriceDeviation(price:unknown,reference:unknown){
 const value=networkPriceRatio(price,reference)
 return value===null||Math.abs(value.difference)*10<value.old?null:value.difference*100/value.old
}
export type NetworkPurchaseReference={date:string;cost:number}
export function parseNetworkPurchaseReferences(data:unknown,codes:readonly string[]):Record<string,NetworkPurchaseReference|null>|null{
 if(!Array.isArray(data)||data.length!==codes.length)return null
 const expected=new Set(codes),result=new Map<string,NetworkPurchaseReference|null>()
 for(const row of data){
  if(!row||typeof row.produto_codigo!=="string"||!expected.has(row.produto_codigo)||result.has(row.produto_codigo))return null
  if(row.data_compra===null&&row.custo_unitario===null){result.set(row.produto_codigo,null);continue}
  const cost=positive(row.custo_unitario)
  if(cost===null||typeof row.data_compra!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(row.data_compra))return null
  result.set(row.produto_codigo,{date:row.data_compra,cost})
 }
 return Object.fromEntries(result)
}
