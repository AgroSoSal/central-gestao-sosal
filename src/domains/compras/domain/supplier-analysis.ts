import type {AttendanceProduct} from "@/components/compras/atendimento-fornecedor"
import type {SupplierAnalysisRow} from "@/components/compras/supplier-purchase-analysis"
import type {NeedRow} from "./purchase-needs"

export type PurchaseSupplier={codigo:string;nome:string;fantasia?:string|null;cnpj?:string|null;cidade?:string|null;uf?:string|null}
const normalize=(s:string)=>s.normalize("NFD").replace(/[\u0300-\u036f]/g,"").trim().replace(/\s+/g," ").toUpperCase()
export const supplierDetails=(row:PurchaseSupplier)=>
 ["CNPJ "+(row.cnpj||"não informado"),row.cidade?[row.cidade,row.uf].filter(Boolean).join("/"):"Cidade não informada"].join(" · ")
export const matchesRecordedSupplier=(row:PurchaseSupplier|undefined,code:string,name:string|null|undefined)=>
 row?.codigo===code&&!!name&&normalize(row.nome)===normalize(name)
// O pedido pode selecionar um código inequívoco, mesmo se dois códigos compartilham o nome.
export function resolveOrderSupplier(value:string,suppliers:readonly PurchaseSupplier[]){
 const term=normalize(value)
 if(!term)return null
 const exact=suppliers.filter(s=>normalize(s.codigo)===term||normalize(s.codigo+" · "+s.nome)===term)
 if(exact.length)return exact.length===1&&suppliers.filter(s=>normalize(s.codigo)===normalize(exact[0].codigo)).length===1?exact[0]:null
 return resolveSupplier(value,suppliers)
}
export function resolveSupplier(value:string,suppliers:readonly PurchaseSupplier[]){
 const term=normalize(value)
 if(!term)return null
 const matches=suppliers.filter(s=>[s.codigo,s.nome,s.codigo+" · "+s.nome].some(t=>normalize(t)===term))
 if(matches.length!==1)return null
 return suppliers.filter(s=>normalize(s.nome)===normalize(matches[0].nome)).length===1?matches[0]:null
}
export function productsForSupplier(products:readonly AttendanceProduct[],name:string){
 const exact=normalize(name),seen=new Set<string>()
 return products.filter(p=>{
  if(!p||typeof p.produto_cod!=="string"||!p.produto_cod||typeof p.fornecedor!=="string"||normalize(p.fornecedor)!==exact||seen.has(p.produto_cod))return false
  seen.add(p.produto_cod);return true
 })
}
const record=(s:unknown)=>s&&typeof s==="object"&&!Array.isArray(s)?s as Record<string,unknown>:null
function numeric(v:unknown){
 if(typeof v!=="number"&&(typeof v!=="string"||!v.trim()))return null
 const n=Number(v);return Number.isFinite(n)?n:null
}
export function buildSupplierAnalysisRows(products:readonly AttendanceProduct[],raw:unknown,base:string,branch:string,calculated:readonly NeedRow[]):SupplierAnalysisRow[]{
 const r=record(raw),data=r?.base===base&&r.filial===branch?r:null
 const expected=branch==="REDE"?6:1
 const matches=new Map<string,Record<string,unknown>>(),duplicates=new Set<string>()
 for(const v of Array.isArray(data?.itens)?data.itens:[]){
  const item=record(v),code=item?.produto_cod
  if(typeof code!=="string"||!item)continue
  if(matches.has(code)){duplicates.add(code);continue}
  matches.set(code,item)
 }
 const suggested=new Map(calculated.map(row=>[row.product.produto_cod,row.quantity]))
 const ranked: {code:string;profit:number}[]=[]
 const rows=products.map((p):SupplierAnalysisRow=>{
  const item=duplicates.has(p.produto_cod)?undefined:matches.get(p.produto_cod)
  const stock=data?.estoque_filiais===expected?numeric(item?.estoque_qtde):null
  const pending=data?.pedidos_base===base?numeric(item?.pedido_pendente_qtde):null
  const sold90=data?.abc_filiais===expected?numeric(item?.venda_qtde_90d):null
  const revenue=data?.abc_filiais===expected?numeric(item?.venda_valor_90d):null
  const cost=data?.abc_filiais===expected?numeric(item?.cmv_90d):null
  const profit=revenue!==null&&revenue>0&&cost!==null&&cost>=0?revenue-cost:null
  if(profit!==null&&profit>0)ranked.push({code:p.produto_cod,profit})
  return {product:{...p,estoque_qtde:stock,pedido_pendente_qtde:pending,venda_qtde_90d:sold90,venda_valor_90d:revenue,cmv_90d:cost,preco_venda_medio:revenue!==null&&sold90!==null&&sold90>0?revenue/sold90:null},
   curve:null,marginPercent:profit!==null&&revenue!==null?profit/revenue*100:null,suggestedQuantity:suggested.get(p.produto_cod)??null,
   stock,pending,sold90,coverageDays:stock!==null&&stock>=0&&sold90!==null&&sold90>0?stock*90/sold90:null}
 })
 ranked.sort((a,b)=>b.profit-a.profit||a.code.localeCompare(b.code))
 const total=ranked.reduce((s,x)=>s+x.profit,0),curves=new Map<string,"A"|"B"|"C">()
 let cumulative=0
 for(const item of ranked){const share=cumulative/total;curves.set(item.code,share<.8?"A":share<.95?"B":"C");cumulative+=item.profit}
 return rows.map(row=>({...row,curve:curves.get(row.product.produto_cod)??null}))
}
