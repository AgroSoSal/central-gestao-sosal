"use client"

import { useState, useTransition } from "react"
import { useRouter } from "next/navigation"

type Option = { chave:string; nome:string }
type Selection = { tipo:"loja"|"linha"; chave:string }
type Props = { lojas:Option[]; linhas:Option[]; selected:Selection; analysisQuery:string }

const field="w-full min-w-0 rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0e1e4f] disabled:opacity-60"

export function FiltrosResponsavel({lojas,linhas,selected,analysisQuery}:Props){
 const router=useRouter()
 const [current,setCurrent]=useState(selected)
 const [pending,startTransition]=useTransition()
 function choose(tipo:Selection["tipo"],chave:string){
  if(!chave||pending||!(tipo==="loja"?lojas:linhas).some(x=>x.chave===chave))return
  setCurrent({tipo,chave})
  const q=new URLSearchParams(analysisQuery)
  q.set("modo","remuneracao")
  q.set("tipo",tipo)
  q.set("chave",chave)
  startTransition(()=>router.push("/metas-remuneracao?"+q.toString(),{scroll:false}))
 }
 return <div aria-busy={pending} className="mt-4">
  <div className="grid gap-3 md:grid-cols-2">
   {lojas.length>0&&<label className="grid gap-1.5 text-sm font-semibold">Filial · gerente de filial<select className={field} disabled={pending} value={current.tipo==="loja"?current.chave:""} onChange={e=>choose("loja",e.target.value)}><option value="" disabled>Selecionar filial</option>{lojas.map(o=><option key={o.chave} value={o.chave}>{o.nome}</option>)}</select></label>}
   {linhas.length>0&&<label className="grid gap-1.5 text-sm font-semibold">Linha de negócio · gerente de linha<select className={field} disabled={pending} value={current.tipo==="linha"?current.chave:""} onChange={e=>choose("linha",e.target.value)}><option value="" disabled>Selecionar linha</option>{linhas.map(o=><option key={o.chave} value={o.chave}>{o.nome}</option>)}</select></label>}
  </div>
  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs"><p className="text-slate-600">Selecione uma filial ou uma linha para consultar a remuneração do responsável. Para cruzar os dois filtros, use Análise de metas.</p><span role="status" className="font-semibold text-slate-700">{pending?"Atualizando painel…":current.tipo==="loja"?"Painel de filial":"Painel de linha"}</span></div>
 </div>
}
