"use client"

import {useEffect,useState} from "react"
import {abcSignal,ddeSignal,marginSignal,purchaseIndicatorTone,stockSignal} from "@/domains/compras/domain/purchase-indicator-tone"
import {projectedReviewDde,reviewCurves,reviewNumber} from "@/domains/compras/domain/commercial-review"
import {createSupabaseBrowserClient} from "@/lib/supabase/client"

type Props={code:string;branch:string;branches?:readonly {code:string;name:string}[];target?:number|null;quantity?:number|null;quantitiesByBranch?:Readonly<Record<string,string>>}
type Insights={codigo:string;filial:string;curvas:unknown;dde:number|null;giro:number|null;janela?:number;base?:string;estoque?:number|string|null;estoque_atualizado_em?:string|null;
 margens:{mes:string;percentual:number|null;situacao:"calculada"|"sem_registros"|"indisponivel"}[]}
const fmt=new Intl.NumberFormat("pt-BR",{maximumFractionDigits:1})
const formatMonth=(value:string)=>/^\d{4}-\d{2}-\d{2}$/.test(value)?value.slice(5,7)+"/"+value.slice(0,4):"—"

export function PurchaseItemInsights({code,branch,branches=[],target=null,quantity=null,quantitiesByBranch}:Props){
 const [chosen,setChosen]=useState<string|null>(null)
 const scope=chosen&&branches.some(b=>b.code===chosen)?chosen:branch
 const key=code+"|"+scope
 const [result,setResult]=useState<{key:string;data:Insights|null}>()
 useEffect(()=>{
  const controller=new AbortController()
  const timeout=window.setTimeout(()=>controller.abort(),8500)
  let live=true
  void (async()=>{
   try{
    const client=createSupabaseBrowserClient()
    if(!client)throw Error()
    const {data,error}=await client.rpc("compras_indicadores_item",{p_filial:scope,p_codigo:code}).abortSignal(controller.signal)
    if(error||data?.codigo!==code||data.filial!==scope||!Array.isArray(data.margens))throw Error()
    if(live)setResult({key,data})
   }catch{if(live)setResult({key,data:null})}
   finally{window.clearTimeout(timeout)}
  })()
  return()=>{live=false;window.clearTimeout(timeout);controller.abort()}
 },[code,key,scope])
 const active=result?.key===key?result:null
 const data=active?.data
 const curve=data?reviewCurves(data.curvas,scope):"—", dde=reviewNumber(data?.dde)
 const stock=reviewNumber(data?.estoque), sales=reviewNumber(data?.giro)
 const ordered=quantitiesByBranch?reviewNumber(quantitiesByBranch[scope]):quantity
 const projected=projectedReviewDde(stock,sales,data?.janela??90,ordered)
 const status=stockSignal(stock,dde), coverage=ddeSignal(dde,target,sales)
 const stamp=data?.estoque_atualizado_em?new Date(data.estoque_atualizado_em):null
 const checked=stamp&&!Number.isNaN(stamp.getTime())?stamp.toLocaleString("pt-BR",{timeZone:"America/Campo_Grande",dateStyle:"short",timeStyle:"short"}):null
 const suffix=branches.find(b=>b.code===scope)?.name??(scope==="REDE"?"Rede":scope)
 const itemCard="min-w-0 rounded-md border px-2 py-1.5 "
 return <section className="mt-3 grid gap-2 border-t border-border pt-3 text-xs" aria-label="Indicadores do produto">
  {branches.length>1&&<label className="grid gap-1 font-semibold">Filial dos indicadores
   <select className="erp-field w-full px-2 text-xs" value={scope} onChange={e=>setChosen(e.target.value)}>{branches.map(b=><option value={b.code} key={b.code}>{b.name}</option>)}</select></label>}
  <dl className="grid grid-cols-2 gap-1.5">
   <div className={"col-span-2 "+itemCard+purchaseIndicatorTone[status.tone]}>
    <dt>Estoque físico · {suffix}</dt>
    <dd className="mt-0.5 text-base font-bold tabular-nums">{stock===null?"Não informado":fmt.format(stock)+" un."}</dd>
    <dd className="text-[10px]">{stock!==null&&status.label}{checked&&(stock!==null?" · ":"")+"Coleta: "+checked}</dd>
   </div>
   <div className={itemCard+purchaseIndicatorTone[abcSignal(curve)]}><dt>Curva ABC</dt><dd className="mt-0.5 break-words font-bold">{curve}</dd></div>
   <div className={itemCard+purchaseIndicatorTone[coverage.tone]}><dt>DDE físico</dt><dd className="mt-0.5 font-bold">{dde!==null?fmt.format(dde)+" dias":"—"}</dd><dd className="text-[10px]">{coverage.label}</dd></div>
   {(quantity!==null||quantitiesByBranch)&&<div className={itemCard+purchaseIndicatorTone[ddeSignal(projected,target,sales).tone]}><dt>DDE após receber</dt><dd className="mt-0.5 font-bold">{projected===null?"—":fmt.format(projected)+" dias"}</dd><dd className="text-[10px]">Projeção com a quantidade deste pedido.</dd></div>}
  </dl>
  {!active?<p role="status" className="text-muted-foreground">Consultando indicadores…</p>:
   !data?<p role="status" className="text-muted-foreground">Indicadores indisponíveis para este produto e filial.</p>:<>
   {scope==="CASSILANDIA"?<p className="text-muted-foreground">Histórico e estoque de Cassilândia ainda não integrados.</p>:<>
    {!!data.base&&<p className="text-[10px] text-muted-foreground">{sales!==null?"Vendas no período: "+fmt.format(sales)+" un. · ":""}Base ABC e giro: {data.base.split("-").reverse().join("/")}{dde===null&&data.giro===0?" · Sem giro":""}.</p>}
    <div>
     <h4 className="font-semibold">Histórico de margem bruta</h4>
     <p className="text-[10px] text-muted-foreground">6 meses fechados · vendas sem devoluções</p>
     <ul aria-label="Margem bruta por mês" className="mt-1 divide-y rounded-md border bg-background px-2">
      {data.margens.map(m=>{
        const percent=m.situacao==="calculada"?reviewNumber(m.percentual):null
        return <li key={m.mes} className="flex justify-between gap-1 py-1"><span>{formatMonth(m.mes)}</span>
          <span className={"rounded border px-1 font-semibold "+purchaseIndicatorTone[marginSignal(percent)]}>{m.situacao==="calculada"&&percent!==null?fmt.format(percent)+"%":m.situacao==="sem_registros"?"Sem registro":"Indisponível"}</span></li>
      })}
     </ul>
    </div>
   </>}
  </>}
 </section>
}
