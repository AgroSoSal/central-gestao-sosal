"use client"

import {useEffect,useId,useState} from "react"
import {searchPurchaseSuppliers} from "@/app/compras/novo-pedido/supplier-search"
import {supplierDetails,type PurchaseSupplier} from "@/domains/compras/domain/supplier-analysis"


type Props={branch:string;label:string;value:string;onChange:(text:string,row:PurchaseSupplier|null)=>void
 selected?:PurchaseSupplier|null;initial?:readonly PurchaseSupplier[];className?:string}
const empty:PurchaseSupplier[]=[]
const normalize=(v:string)=>v.normalize("NFD").replace(/[\u0300-\u036f]/g,"").trim().toLowerCase()

export function SupplierPicker({branch,label,value,onChange,selected,initial=empty,className}:Props){
 const id=useId(),[open,setOpen]=useState(false),[index,setIndex]=useState(0)
 const [result,setResult]=useState<{key:string;rows:PurchaseSupplier[];error:boolean}>()
 const term=selected&&selected.nome===value?"":value.trim(),key=branch+"\u0000"+term
 useEffect(()=>{
  if(!open||initial.length)return
  let live=true
  const timer=window.setTimeout(()=>{
   void searchPurchaseSuppliers(branch,term).then(r=>{if(live)setResult({key,rows:r??[],error:r===null})}).catch(()=>{if(live)setResult({key,rows:[],error:true})})
  },term?180:0)
  return()=>{live=false;window.clearTimeout(timer)}
 },[branch,initial,key,open,term])
 const rows=initial.length?initial.filter(r=>[r.codigo,r.nome,r.fantasia,r.cnpj,r.cidade].some(v=>v&&normalize(v).includes(normalize(term)))).slice(0,20)
  :result?.key===key?result.rows:empty
 const active=Math.min(index,rows.length-1)
 const choose=(row:PurchaseSupplier)=>{onChange(row.nome,row);setOpen(false);setIndex(0)}
 return <div className="relative min-w-0 text-xs">
  <label htmlFor={id} className="novo-pedido-field-caption">{label}</label>
  <input id={id} role="combobox" aria-expanded={open} aria-autocomplete="list" aria-controls={open?id+"-list":undefined}
   aria-activedescendant={open&&active>=0?id+"-option-"+active:undefined} aria-describedby={selected?id+"-details":undefined}
   autoComplete="off" value={value} maxLength={150} placeholder="Código ou nome do fornecedor" className={className??"erp-field mt-2 w-full px-3"}
   onFocus={()=>setOpen(true)} onBlur={()=>setOpen(false)} onChange={e=>{setOpen(true);setIndex(0);onChange(e.target.value,null)}}
   onKeyDown={e=>{
    if(e.key==="Escape"){setOpen(false);return}
    if(e.key==="ArrowDown"||e.key==="ArrowUp"){
      e.preventDefault();setOpen(true);setIndex(open?Math.max(0,Math.min(active+(e.key==="ArrowDown"?1:-1),rows.length-1)):0)
    }
    if(e.key==="Enter"&&open){e.preventDefault();if(active>=0)choose(rows[active])}
   }}/>
  {selected&&<p id={id+"-details"} className="mt-1 text-[11px] text-muted-foreground">{supplierDetails(selected)}</p>}
  {open&&<div className="absolute inset-x-0 top-full z-40 mt-1 rounded-lg border bg-popover text-popover-foreground shadow-lg">
   <ul id={id+"-list"} role="listbox" aria-label={label} className="max-h-60 overflow-auto p-1">
    {rows.map((r,i)=><li key={r.codigo} id={id+"-option-"+i} role="option" aria-selected={i===active}
     onPointerDown={e=>e.preventDefault()} onMouseMove={()=>setIndex(i)} onClick={()=>choose(r)}
     className={"cursor-pointer rounded px-3 py-2 "+(i===active?"bg-accent text-accent-foreground":"")}>
     <span className="block font-semibold">{r.codigo} · {r.nome}</span>
     <span className="block text-[11px] text-muted-foreground">{supplierDetails(r)}</span>
    </li>)}
   </ul>
   {!rows.length&&<p role="status" className="px-3 py-2 text-muted-foreground">{initial.length?"Nenhum fornecedor encontrado.":result?.key!==key?"Consultando cadastro…":result.error?"Cadastro indisponível. Tente novamente.":"Nenhum fornecedor encontrado."}</p>}
  </div>}
 </div>
}
