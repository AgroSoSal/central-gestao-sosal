"use client"

import {useEffect,useState} from "react"
import {Search} from "lucide-react"
import {Dialog,DialogContent,DialogDescription,DialogTitle,DialogTrigger} from "@/components/ui/dialog"
import {PurchaseItemInsights} from "./purchase-item-insights"
import {reviewNumber} from "@/domains/compras/domain/commercial-review"
import {purchaseBranchLabel} from "@/domains/compras/domain/purchase-order-destination"
import {createSupabaseBrowserClient} from "@/lib/supabase/client"

type Props={code:string;description:string;branch:string;target:number|null;unitCost?:number|null;referenceCost?:number|null;pending?:number|null}
type History={date:string|null;cost:number|null;sales:number|null}
const qty=new Intl.NumberFormat("pt-BR",{maximumFractionDigits:2})
const money=new Intl.NumberFormat("pt-BR",{style:"currency",currency:"BRL"})

function ReviewItemHistory({code,branch}:Pick<Props,"code"|"branch">){
 const [history,setHistory]=useState<History|null>()
 useEffect(()=>{
  const controller=new AbortController()
  const timeout=window.setTimeout(()=>controller.abort(),6500)
  let live=true
  void (async()=>{
   try{
    const client=createSupabaseBrowserClient()
    if(!client)throw new Error()
    const {data,error}=await client.rpc("fn_compras_historico_item_web",{p_filial:branch,p_codigo:code}).abortSignal(controller.signal)
    if(error)throw error
    const row=Array.isArray(data)?data[0]:null
    if(live)setHistory({date:typeof row?.ultima_data==="string"?row.ultima_data:null,cost:reviewNumber(row?.ultimo_custo),sales:reviewNumber(row?.vendas_30d)})
   }catch{if(live)setHistory(null)}
   finally{window.clearTimeout(timeout)}
  })()
  return ()=>{live=false;window.clearTimeout(timeout);controller.abort()}
 },[code,branch])
 if(history===undefined)return <p role="status" className="text-xs text-muted-foreground">Consultando compras e vendas…</p>
 if(history===null)return <p role="status" className="text-xs text-muted-foreground">Histórico de compras e vendas temporariamente indisponível.</p>
 const date=history.date?.slice(0,10)
 return <dl className="grid gap-1.5 text-xs">
  <div className="flex justify-between gap-2"><dt>Data da última compra da rede</dt><dd>{date?.split("-").reverse().join("/")??"—"}</dd></div>
  <div className="flex justify-between gap-2"><dt>Custo na última compra da rede</dt><dd>{history.cost===null?"—":money.format(history.cost)}</dd></div>
  <div className="flex justify-between gap-2"><dt>Vendas em 30 dias</dt><dd>{history.sales===null?"—":qty.format(history.sales)}</dd></div>
 </dl>
}

export function ReviewItemConsultation({code,description,branch,target,unitCost=null,referenceCost=null,pending=null}:Props){
 return <Dialog>
  <DialogTrigger asChild><button type="button" className="inline-flex items-center gap-2 text-left text-primary underline-offset-2 hover:underline">
   <Search size={15} aria-hidden="true" className="shrink-0"/><span>{description}</span>
  </button></DialogTrigger>
  <DialogContent className="max-h-[85dvh] max-w-lg overflow-y-auto">
   <DialogTitle>Consulta do item</DialogTitle>
   <DialogDescription>{code} · {description} · {purchaseBranchLabel(branch)}</DialogDescription>
   <dl className="grid gap-1.5 text-xs">
    <div className="flex justify-between gap-2"><dt>Custo nesta compra</dt><dd>{unitCost===null?"—":money.format(unitCost)}</dd></div>
    <div className="flex justify-between gap-2"><dt>Custo de referência do catálogo</dt><dd>{referenceCost===null?"—":money.format(referenceCost)}</dd></div>
    <div className="flex justify-between gap-2"><dt>Pedidos pendentes</dt><dd>{pending===null?"—":qty.format(pending)}</dd></div>
   </dl>
    {branch!=="CASSILANDIA"&&<ReviewItemHistory key={branch+"|"+code} code={code} branch={branch}/>}
    <PurchaseItemInsights code={code} branch={branch} target={target}/>
  </DialogContent>
 </Dialog>
}
