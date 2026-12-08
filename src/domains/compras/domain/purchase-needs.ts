import {suggestedPurchaseQuantity} from "./purchase-zacarini-237"
import {classifyOtbSubgroup237} from "./otb-subgroup-kind-237"
import type {AttendanceProduct} from "@/components/compras/atendimento-fornecedor"
export type NeedProduct=AttendanceProduct&{pedido_segurado:number|string|null;pedido_interno:number|string|null;detalhe_filiais?:unknown;curvas_filiais?:unknown}
export type NeedSource={base:string;filial:string;estoque_atualizado:string;estoque_filiais:number;abc_filiais:number;pedidos_base:string;pedidos_atualizado:string;itens:NeedProduct[]}
export type NeedPriority="ruptura"|"critica"|"reposicao"|"acompanhar"|"pendente"|"adequado"
export type NeedRow={product:NeedProduct;target:number|null;stock:number|null;incoming:number|null;internal:number|null;held:number|null;daily:number|null;dde:number|null;ddeIncoming:number|null;quantity:number|null;cost:number|null;estimate:number|null;priority:NeedPriority;abc:"A"|"B"|"C"|"—";reason:string}
const num=(v:unknown):number|null=>typeof v==="number"||typeof v==="string"&&v.trim()!==""?Number.isFinite(Number(v))?Number(v):null:null
export function readNeedSource(raw:unknown,error:unknown,base:string,branch:string):NeedSource|null{
 if(error||!raw||typeof raw!=="object"||Array.isArray(raw))return null
 const r=raw as Partial<NeedSource>,expected=branch==="REDE"?6:1
 if(r.base!==base||r.filial!==branch||r.estoque_filiais!==expected||r.abc_filiais!==expected||r.pedidos_base!==base||typeof r.pedidos_atualizado!=="string"||typeof r.estoque_atualizado!=="string"||!Array.isArray(r.itens)||r.itens.length>15000)return null
 const codes=new Set<string>()
 for(const p of r.itens){
  if(!p||typeof p.produto_cod!=="string"||!p.produto_cod||codes.has(p.produto_cod)||!Number.isInteger(p.linha)||p.linha!<1||p.linha!>4||typeof p.grupo_subgrupo!=="string")return null
  codes.add(p.produto_cod)
 }
 return r as NeedSource
}
export function buildNeedRows(products:readonly NeedProduct[],targetFor:(p:NeedProduct)=>number|null){
 // Curva auxiliar pelo lucro bruto observado nos últimos 90 dias, na filial
 // selecionada. Não é a curva de margem futura da OTB.
 const positive=products.map(p=>{const sales=num(p.venda_valor_90d),cmv=num(p.cmv_90d);return {code:p.produto_cod,margin:sales===null||cmv===null?0:Math.max(0,sales-cmv)}}).filter(x=>x.margin>0).sort((a,b)=>b.margin-a.margin||a.code.localeCompare(b.code))
 const total=positive.reduce((s,p)=>s+p.margin,0),classes=new Map<string,NeedRow["abc"]>()
 let accrued=0
 for(const p of positive){accrued+=p.margin;classes.set(p.code,accrued/total<=.8?"A":accrued/total<=.95?"B":"C")}
 const excluded=products.filter(p=>classifyOtbSubgroup237(p.grupo_subgrupo??"")!=="S").length
 const material=products.filter(p=>p.grupo_subgrupo?.trim().toUpperCase()==="1.LINHA NUTRIÇÃO / MATERIA PRIMA").length
 const rows:NeedRow[]=products.filter(p=>classifyOtbSubgroup237(p.grupo_subgrupo??"")==="S"&&p.grupo_subgrupo?.trim().toUpperCase()!=="1.LINHA NUTRIÇÃO / MATERIA PRIMA").map(product=>{
  const target=targetFor(product),stock=num(product.estoque_qtde),incoming=num(product.pedido_pendente_qtde),internal=num(product.pedido_interno),held=num(product.pedido_segurado)
  const sales=num(product.venda_qtde_90d),daily=sales!==null&&sales>0?sales/90:null
  const cost=num(product.ultimo_custo),validCost=cost!==null&&cost>0?cost:null
  const dde=stock!==null&&daily!==null?stock/daily:null
  const ddeIncoming=stock!==null&&incoming!==null&&daily!==null?(stock+incoming)/daily:null
  const base={product,target,stock,incoming,internal,held,daily,dde,ddeIncoming,cost:validCost,abc:classes.get(product.produto_cod)??"—" as const}
  if(target===null||!Number.isFinite(target)||target<0||stock===null||stock<0||incoming===null||incoming<0||internal===null||internal<0||daily===null)
   return {...base,quantity:null,estimate:null,priority:"pendente",reason:"Estoque, giro, carteira ou DDE meta inválido/indisponível."}
  const quantity=suggestedPurchaseQuantity(daily,target,stock,incoming+internal)
  const estimate=validCost===null?null:quantity*validCost
  if(quantity===0&&dde!==null&&dde<target&&(incoming>0||internal>0))return {...base,quantity,estimate,priority:"acompanhar",reason:"Reposição coberta por pedidos SISCOM ou internos; acompanhar liberação/entrega."}
  if(quantity===0)return {...base,quantity,estimate,priority:"adequado",reason:"Cobertura atende à meta."}
  if(stock===0)return {...base,quantity,estimate,priority:"ruptura",reason:"Sem estoque físico e necessidade adicional."}
  if(dde!==null&&dde<=15)return {...base,quantity,estimate,priority:"critica",reason:"Estoque físico cobre até 15 dias de giro observado."}
  return {...base,quantity,estimate,priority:"reposicao",reason:"Cobertura com pedidos e compromissos abaixo da meta."}
 })
 const rank:Record<NeedPriority,number>={ruptura:0,critica:1,reposicao:2,acompanhar:3,pendente:4,adequado:5}
 const abcRank={"A":0,"B":1,"C":2,"—":3}
 rows.sort((a,b)=>rank[a.priority]-rank[b.priority]||abcRank[a.abc]-abcRank[b.abc]||(a.dde??Infinity)-(b.dde??Infinity)||(b.estimate??0)-(a.estimate??0)||a.product.produto_cod.localeCompare(b.product.produto_cod))
 return {rows,excluded,material}
}
export const isNeed=(r:NeedRow)=>r.quantity!==null&&r.quantity>0
export function needSummary(rows:readonly NeedRow[]){
 const need=rows.filter(isNeed)
 return {count:need.length,ruptura:need.filter(r=>r.priority==="ruptura").length,critica:need.filter(r=>r.priority==="critica").length,reposicao:need.filter(r=>r.priority==="reposicao").length,acompanhar:rows.filter(r=>r.priority==="acompanhar").length,pendente:rows.filter(r=>r.priority==="pendente").length,withoutCost:need.filter(r=>r.estimate===null).length,estimate:need.reduce((s,r)=>s+(r.estimate??0),0)}
}
export function readSelection(value:unknown):string[]{
 if(typeof value!=="string"||value.length>2500)return []
 const codes=value.split(",").filter(Boolean)
 return codes.length<=40&&codes.every(c=>/^[A-Za-z0-9._-]{1,60}$/.test(c))&&new Set(codes).size===codes.length?codes:[]
}

export const NEED_BRANCHES=["BDS","CG","RIO","CX","PG","AN"] as const
export type NeedBranchDetail={branch:string;stock:number|null;incoming:number|null;held:number|null;internal:number|null;sales90:number|null;daily:number|null;dde:number|null;ddeIncoming:number|null;target:number|null;quantity:number|null;excess:number|null;estimate:number|null;status:"ruptura"|"critica"|"reposicao"|"acompanhar"|"adequado"|"sem_giro"|"pendente"}
/** DDE meta do subgrupo é compartilhado com o plano da rede; giro e saldo são locais.
 * Excesso potencial considera apenas estoque físico acima da meta, sem autorizar transferência. */
export function branchDetails(row:NeedRow):NeedBranchDetail[]|null{
 const raw=row.product.detalhe_filiais
 if(!Array.isArray(raw)||raw.length!==6)return null
 const data:NeedBranchDetail[]=[]
 for(const branch of NEED_BRANCHES){
  const matches=raw.filter(v=>Array.isArray(v)&&v.length===6&&v[0]===branch)
  if(matches.length!==1)return null
  const v=matches[0]
  const [stock,incoming,held,internal,sales90]=v.slice(1).map(num)
  const target=row.target,daily=sales90!==null&&sales90>0?sales90/90:null
  const valid=[stock,incoming,held,internal,sales90,target].every(x=>x!==null&&Number.isFinite(x)&&x>=0)
  const dde=stock!==null&&stock>=0&&daily!==null?stock/daily:null
  const ddeIncoming=stock!==null&&stock>=0&&incoming!==null&&incoming>=0&&daily!==null?(stock+incoming)/daily:null
  const quantity=valid&&daily!==null?suggestedPurchaseQuantity(daily,target!,stock!,incoming!+internal!):null
  const excess=valid&&daily!==null?Math.max(0,Math.floor(stock!-target!*daily)):null
  const estimate=quantity!==null&&row.cost!==null?quantity*row.cost:null
  const status:NeedBranchDetail["status"]=!valid?"pendente":daily===null?"sem_giro":stock===0?"ruptura":dde!==null&&dde<=15?"critica":quantity!==null&&quantity>0?"reposicao":dde!==null&&target!==null&&dde<target&&(incoming!>0||internal!>0)?"acompanhar":"adequado"
  data.push({branch,stock,incoming,held,internal,sales90,daily,dde,ddeIncoming,target,quantity,excess,estimate,status})
 }
 return data
}
