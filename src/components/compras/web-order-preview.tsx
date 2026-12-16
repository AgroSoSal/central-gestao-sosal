"use client"

import * as Dialog from "@radix-ui/react-dialog"
import {Download,Eye,X} from "lucide-react"
import {useRef,useState} from "react"
import {createSupabaseBrowserClient} from "@/lib/supabase/client"
import {purchaseBranchLabel} from "@/domains/compras/domain/purchase-order-destination"
import {declaredCostRows} from "@/domains/compras/domain/purchase-declared-costs"
import {PurchaseOrderReference} from "./purchase-order-reference"

import {downloadPurchaseOrderPng} from "@/domains/compras/client/purchase-order-png"
import {BuyerOrderChange} from "./buyer-order-change"
import {buyerOrderMayChange} from "@/domains/compras/domain/buyer-order-change"
import {purchaseTiedSaleLabel} from "@/domains/compras/domain/purchase-tied-sale"
import {canExportWebOrderPng,webOrderNumber,webOrderStatus,type WebOrderDetail} from "@/domains/compras/domain/web-order-detail"

const amount=new Intl.NumberFormat("pt-BR",{style:"currency",currency:"BRL"})
const quantity=new Intl.NumberFormat("pt-BR",{maximumFractionDigits:4})
const format=(n:number|string)=>Number.isFinite(Number(n))?amount.format(Number(n)):"—"
const date=(value:string|null|undefined)=>value&&/^\d{4}-\d{2}-\d{2}$/.test(value)?value.split("-").reverse().join("/"):value??"—"

export function WebOrderPreview({id,number,buyer=false}: {id:number;number?:number;buyer?:boolean}){
 const [changeNotice,setChangeNotice]=useState("")
 const [open,setOpen]=useState(false)
 const [result,setResult]=useState<{status:"loading"}|{status:"error"}|{status:"ready";order:WebOrderDetail}>({status:"loading"})
 const [exporting,setExporting]=useState(false),[exportError,setExportError]=useState("")
 const pending=useRef<AbortController|null>(null)
 function openPreview(value:boolean){
  setOpen(value);setExportError("");setChangeNotice("")
  pending.current?.abort()
  if(!value)return
  const controller=new AbortController()
  pending.current=controller
  setResult({status:"loading"})
  void (async()=>{
   try{
    const client=createSupabaseBrowserClient()
    if(!client)throw Error()
    const {data,error}=await client.rpc("compras_pedido_web_ficha",{p_id:id}).abortSignal(controller.signal)
    if(error||!data||Number(data.protocolo)!==id||!Array.isArray(data.itens))throw Error()
    if(!controller.signal.aborted)setResult({status:"ready",order:data})
   }catch{if(!controller.signal.aborted)setResult({status:"error"})}
  })()
 }
 async function exportPng(){
  if(result.status!=="ready"||!canExportWebOrderPng(result.order)||exporting)return
  setExporting(true);setExportError("")
  try{
   const client=createSupabaseBrowserClient()
   if(!client)throw Error()
   const {data,error}=await client.rpc("compras_pedido_web_ficha",{p_id:id}).abortSignal(AbortSignal.timeout(8000))
   if(error||!data||Number(data.protocolo)!==id||!Array.isArray(data.itens))throw Error()
   setResult({status:"ready",order:data})
   if(!canExportWebOrderPng(data)){setExportError("O pedido não está autorizado para exportação.");return}
   await downloadPurchaseOrderPng(data)
  }catch{setExportError("Não foi possível confirmar a autorização ou gerar o PNG. Tente novamente.")}
  finally{setExporting(false)}
 }
 return <Dialog.Root open={open} onOpenChange={openPreview}>
  <Dialog.Trigger type="button" className="inline-flex min-h-9 items-center gap-1 rounded-md px-2 text-xs font-semibold text-primary hover:bg-muted focus-visible:outline-2 focus-visible:outline-primary" aria-label={number!==undefined?"Ver pedido "+number:"Ver pedido do protocolo "+id} title="Ver pedido completo"><Eye size={17} aria-hidden/><span>Ver pedido</span></Dialog.Trigger>
  <Dialog.Portal><Dialog.Overlay className="fixed inset-0 z-50 bg-black/45"/>
   <Dialog.Content className="fixed left-1/2 top-1/2 z-[51] flex max-h-[90dvh] w-[min(96vw,56rem)] -translate-x-1/2 -translate-y-1/2 flex-col rounded-xl border bg-background text-foreground shadow-xl focus:outline-none">
    <header className="flex shrink-0 items-start justify-between gap-3 border-b px-4 py-3 sm:px-5">
     <div><Dialog.Title className="text-lg font-bold">Pedido completo</Dialog.Title><Dialog.Description className="text-xs text-muted-foreground">{result.status==="ready"&&buyer&&buyerOrderMayChange(result.order)?"Você pode corrigir os dados enquanto o pedido aguarda decisão.":"Ficha comercial do pedido, somente para consulta."}</Dialog.Description></div>
     <div className="flex shrink-0 items-center gap-2">{result.status==="ready"&&canExportWebOrderPng(result.order)&&<button type="button" disabled={exporting} onClick={()=>void exportPng()} className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border px-2 font-semibold text-xs text-primary hover:bg-muted disabled:opacity-50 sm:px-3"><Download size={16} aria-hidden/>{exporting?"Gerando…":"Exportar PNG"}</button>}
     <Dialog.Close className="inline-flex size-10 shrink-0 items-center justify-center rounded-lg border hover:bg-muted" aria-label="Fechar pedido"><X size={20} aria-hidden/></Dialog.Close></div>
    </header>
    {exportError&&<p role="alert" className="border-b px-4 py-2 text-sm">{exportError}</p>}
    <div className="overflow-auto p-4 sm:p-5">
     {result.status==="ready"&&!canExportWebOrderPng(result.order)&&<p className="mb-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">O PNG fica disponível após a aprovação do Alex e a atribuição do número do pedido.</p>}
     {result.status==="loading"?<p role="status" className="text-sm">Carregando pedido…</p>:result.status==="error"?<div role="alert" className="space-y-2 text-sm"><p>Não foi possível abrir este pedido. Ele pode não estar no seu acesso.</p><button type="button" className="rounded-md border px-3 py-2 font-semibold" onClick={()=>openPreview(true)}>Tentar novamente</button></div>:<>
       {changeNotice&&<p role="status" className="mb-3 text-sm font-semibold">{changeNotice}</p>}
       {buyer&&buyerOrderMayChange(result.order)&&<BuyerOrderChange key={result.order.revisao_editavel} order={result.order} onChanged={message=>{openPreview(true);setChangeNotice(message)}}/>}
       <OrderPreviewContent order={result.order}/>
      </>}
    </div>
   </Dialog.Content>
  </Dialog.Portal>
 </Dialog.Root>
}

function OrderPreviewContent({order:o}:{order:WebOrderDetail}){
 const costs=declaredCostRows({custos_informados_centavos:o.custos_informados})
 const number=webOrderNumber(o.numero)
 const registered=new Date(o.registrado_em)
 const terms=[
  ["Data do pedido",Number.isNaN(registered.getTime())?"—":registered.toLocaleDateString("pt-BR",{timeZone:"America/Campo_Grande"})],["Filial",purchaseBranchLabel(o.filial)],["Situação",webOrderStatus[o.estado]??o.estado],["Fornecedor",[o.codigo_fornecedor,o.fornecedor].filter(Boolean).join(" · ")],
  ...(o.vendedor_fornecedor?[["Vendedor do fornecedor",o.vendedor_fornecedor]]:[]),["CNPJ",o.cnpj],["Cidade/UF",[o.cidade,o.uf].filter(Boolean).join("/")],["Comprador",o.comprador],["Centro de custo",o.centro_custo],["Venda casada",purchaseTiedSaleLabel(o.venda_casada)],["Finalidade",o.finalidade],
  ["Condição de pagamento",o.pagamento],["Modalidade de frete",o.frete],["Transportadora",o.transportadora],
  ["Entrega prevista",date(o.entrega)],["Nº SISCOM vinculado",o.numero_siscom],
 ]
 return <div className="grid gap-4">
  <div className="flex flex-wrap items-start justify-between gap-2">
   <PurchaseOrderReference id={o.protocolo} number={number} confirmation/>
   <p className="text-sm">Total negociado: <strong>{format(o.total)}</strong></p>
  </div>
  <dl className="grid grid-cols-2 gap-3 rounded-lg border p-3 sm:grid-cols-3">{terms.map(([label,value])=><div key={label}><dt className="text-xs text-muted-foreground">{label}</dt><dd className="break-words text-sm font-semibold">{value||"—"}</dd></div>)}
   <div className="col-span-full"><dt className="text-xs text-muted-foreground">Endereço de entrega</dt><dd className="break-words text-sm font-semibold">{o.endereco||"—"}</dd></div>
  </dl>
  <section aria-label="Itens do pedido" className="grid gap-2">
   <h3 className="font-semibold">Itens do pedido ({o.itens.length})</h3>
   <ul className="divide-y rounded-lg border">{o.itens.map((i,index)=><li className="grid gap-1 px-3 py-2 sm:grid-cols-[1fr_auto_auto_auto] sm:items-center sm:gap-4" key={i.codigo+"|"+index}>
    <div className="min-w-0"><p className="break-words text-sm font-semibold">{i.codigo} · {i.descricao||"Item sem descrição"}</p>{i.marca&&<p className="text-xs text-muted-foreground">{i.marca}</p>}</div>
    <p className="text-xs">Qtd.: <strong>{quantity.format(Number(i.quantidade))}{i.unidade_medida?" "+i.unidade_medida:""}</strong></p>
    <p className="text-xs">Unitário: <strong>{format(i.preco)}</strong></p>
    <p className="text-xs">Desc.: <strong>{quantity.format(Number(i.desconto??0))}%</strong></p>
    {Array.isArray(i.rateio)&&i.rateio.length===6&&<p className="text-xs text-muted-foreground sm:col-span-full">Rateio: {i.rateio.map((q,n)=>Number(q)>0?["BDS","CG","RIO","CX","PG","AN"][n]+" "+q:null).filter(Boolean).join(" · ")}</p>}
   </li>)}</ul>
  </section>
  {!!costs.length&&<dl className="flex flex-wrap gap-3 rounded-lg border p-3">{costs.map(c=><div key={c.key}><dt className="text-xs text-muted-foreground">{c.label}</dt><dd className="text-sm font-semibold">{c.value}</dd></div>)}</dl>}
  {o.observacoes&&<p className="whitespace-pre-wrap break-words text-sm"><strong>Observações:</strong> {o.observacoes}</p>}
  {o.fiscal&&<p className="whitespace-pre-wrap break-words text-sm"><strong>Informações fiscais:</strong> {o.fiscal}</p>}
 </div>
}
