import {classifyOtbSubgroup237} from "./otb-subgroup-kind-237"
import {NEED_BRANCHES} from "./purchase-needs"

export type PhysicalRupture={code:string;name:string;branch:string;sold90:number}
const MAX_ROWS=80
const numeric=(value:unknown)=>typeof value==="number"||(typeof value==="string"&&value.trim()!=="")?Number(value):NaN

/** The RPC nulls both physical stock and movement where the store snapshot
 * or the turnover window is stale. This read never emits purchase quantities. */
export function readPartialPurchaseRuptures(raw:unknown,error:unknown,base:string,branch:string){
 if(error||!raw||typeof raw!=="object"||Array.isArray(raw))return null
 const data=raw as Record<string,unknown>
 if(data.base!==base||data.filial!==branch||!Array.isArray(data.itens)||data.itens.length>15_000)return null
 const scope=NEED_BRANCHES.filter(b=>branch==="REDE"||b===branch)
 const rows:PhysicalRupture[]=[],checked=new Set<string>(),codes=new Set<string>()
 for(const unknownItem of data.itens){
  if(!unknownItem||typeof unknownItem!=="object"||Array.isArray(unknownItem))return null
  const item=unknownItem as Record<string,unknown>
  const code=item.produto_cod,group=item.grupo_subgrupo
  if(typeof code!=="string"||!code.trim()||codes.has(code)||typeof group!=="string")return null
  codes.add(code)
  if(classifyOtbSubgroup237(group)!=="S"||group.trim().toUpperCase()==="1.LINHA NUTRIÇÃO / MATERIA PRIMA")continue
  if(!Array.isArray(item.detalhe_filiais))continue
  for(const b of scope){
   const matches=item.detalhe_filiais.filter(local=>Array.isArray(local)&&local.length===6&&local[0]===b)
   if(matches.length!==1)continue
   const stock=numeric(matches[0][1]),sold90=numeric(matches[0][5])
   if(!Number.isFinite(stock)||stock<0||!Number.isFinite(sold90)||sold90<0)continue
   checked.add(b)
   if(stock===0&&sold90>0)rows.push({code,name:typeof item.descricao==="string"&&item.descricao.trim()?item.descricao:code,branch:b,sold90})
  }
 }
 if(!checked.size)return null
 rows.sort((a,b)=>b.sold90-a.sold90||a.branch.localeCompare(b.branch)||a.code.localeCompare(b.code))
 return {rows:rows.slice(0,MAX_ROWS),total:rows.length,branches:scope.filter(b=>checked.has(b))}
}
