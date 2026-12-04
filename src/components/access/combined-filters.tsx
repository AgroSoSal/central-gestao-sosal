"use client"
import { useState, useTransition } from "react"
import { useRouter } from "next/navigation"

type Values={loja:string;linha:string;mes:string}
type Props={lojas:string[];linhas:{id:number;nome:string}[];values:Values;maxMonth:string}
const base="/metas-remuneracao"
const field="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900"
export function CombinedFilters({lojas,linhas,values,maxMonth}:Props){
 const router=useRouter()
 const [selected,setSelected]=useState(values)
 const [pending,startTransition]=useTransition()
 function apply(next:Values){
  setSelected(next)
  if(!next.mes)return
  const p=new URLSearchParams()
  if(next.loja)p.set("loja",next.loja)
  if(next.linha)p.set("linha",next.linha)
  p.set("mes",next.mes)
  startTransition(()=>router.push(base+"?"+p.toString(),{scroll:false}))
 }
 return <div aria-busy={pending}>
 <div className="grid items-end gap-3 md:grid-cols-3 xl:grid-cols-4">
 <label className="grid gap-1 text-sm font-medium">Filial{lojas.length===1?<input className={field+" bg-slate-100"} value={lojas[0]} readOnly/>:<select className={field} disabled={pending} value={selected.loja} onChange={e=>apply({...selected,loja:e.target.value})}><option value="">Todas as filiais autorizadas</option>{lojas.map(l=><option key={l} value={l}>{l}</option>)}</select>}</label>
 <label className="grid gap-1 text-sm font-medium">Linha de negócio{linhas.length===1?<input className={field+" bg-slate-100"} value={linhas[0].nome} readOnly/>:<select className={field} disabled={pending} value={selected.linha} onChange={e=>apply({...selected,linha:e.target.value})}><option value="">Todas as linhas autorizadas</option>{linhas.map(l=><option key={l.id} value={l.id}>{l.nome}</option>)}</select>}</label>
 <label className="grid gap-1 text-sm font-medium">Competência comercial<input type="month" className={field} min="2025-01" max={maxMonth} disabled={pending} value={selected.mes} onChange={e=>{const mes=e.target.value;if(mes&&mes>="2025-01"&&mes<=maxMonth)apply({...selected,mes})}} required/></label>
 <button type="button" className="rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 disabled:opacity-50" disabled={pending} onClick={()=>apply({loja:lojas.length===1?lojas[0]:"",linha:linhas.length===1?String(linhas[0].id):"",mes:maxMonth})}>Limpar filtros</button>
 </div><p role="status" className="mt-2 text-xs text-slate-500">{pending?"Atualizando indicadores do recorte…":"Os filtros são aplicados em conjunto automaticamente."}</p>
 </div>
}
