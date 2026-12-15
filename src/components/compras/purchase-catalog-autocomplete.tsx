"use client"
import {useEffect,useId,useState} from "react"
import {CheckCircle2,LoaderCircle,Plus,Search,XCircle} from "lucide-react"
import {createSupabaseBrowserClient} from "@/lib/supabase/client"
import type {AttendanceProduct} from "./atendimento-fornecedor"

export const isPurchaseCatalogMerchandise=(product:Pick<AttendanceProduct,"grupo_subgrupo">)=>typeof product.grupo_subgrupo==="string"&&/^[1-4]\./.test(product.grupo_subgrupo)

export function purchaseCatalogExpenseKind(product:Pick<AttendanceProduct,"grupo_subgrupo">) {
 if(product.grupo_subgrupo==="SERVIÇOS")return "Serviço"
 if(product.grupo_subgrupo==="MATERIAIS DE DESPESA")return "Material de despesa"
 return null
}

export const isPurchaseOrderItem=(product:Pick<AttendanceProduct,"grupo_subgrupo">)=>
 isPurchaseCatalogMerchandise(product)||purchaseCatalogExpenseKind(product)!==null

const stockFormatter = new Intl.NumberFormat("pt-BR", {maximumFractionDigits: 6})
function formatCatalogStock(value: AttendanceProduct["estoque_qtde"] | undefined) {
 const amount = typeof value === "string" && value.trim() ? Number(value) : value
 return typeof amount === "number" && Number.isFinite(amount) ? stockFormatter.format(amount) : "não informado"
}

type State={query:string;branch:string;catalog:string;status:"ready"|"error";rows:AttendanceProduct[]; networkStock?:Map<string,AttendanceProduct["estoque_qtde"]>}
type Props={branch:string;compact?:boolean;initialQuery?:string;buyerMode?:boolean;addedCodes:readonly string[];onAdd:(product:AttendanceProduct)=>void}

export function PurchaseCatalogAutocomplete({branch,compact=false,initialQuery="",buyerMode=false,addedCodes,onAdd}:Props){
 const inputId=useId(),resultId=useId(),helpId=useId()
 const [text,setText]=useState(initialQuery)
 const [show,setShow]=useState(true)
 const [state,setState]=useState<State>()
 const [retries,setRetries]=useState(0)
 const term=text.trim()
 const catalog=buyerMode?"compras_comprador_catalogo":"fn_compras_atendimento_catalogo"
 const current=state?.query===term&&state.branch===branch&&state.catalog===catalog?state:undefined
 const enabled=compact||(show&&term.length>=2)
 const loading=enabled&&!current

 useEffect(()=>{
  if(!enabled)return
  let active=true
  const controller=new AbortController()
  let requestTimeout:ReturnType<typeof setTimeout>|undefined
  const timeout=setTimeout(async()=>{
   let results:AttendanceProduct[]|undefined
   requestTimeout=setTimeout(()=>{
    if(!active)return
    controller.abort()
    setState(results?{query:term,branch,catalog,status:"ready",rows:results,networkStock:new Map()}:{query:term,branch,catalog,status:"error",rows:[]})
   },8_000)
   try{
    const client=createSupabaseBrowserClient()
    if(!client)throw new Error("Catálogo indisponível")
    const {data,error}=await client.rpc(catalog,{p_busca:term,p_filial:branch,p_limite:15,...(compact?{p_campos:"codigo_descricao"}:{})}).abortSignal(controller.signal)
    if(error||!Array.isArray(data))throw new Error("Catálogo indisponível")
    const rows=(data as AttendanceProduct[]).filter((row,i,all)=>typeof row?.produto_cod==="string"&&row.produto_cod.length>0&&all.findIndex(r=>r?.produto_cod===row.produto_cod)===i)
    if(!active||controller.signal.aborted)return
    results=rows
    setState({query:term,branch,catalog,status:"ready",rows})
    const codes=rows.filter(row=>!purchaseCatalogExpenseKind(row)).map(row=>row.produto_cod)
    if(!codes.length)return
    const stock=await client.rpc("compras_catalogo_estoque_rede",{p_codigos:codes}).abortSignal(controller.signal)
    const networkStock=new Map<string,AttendanceProduct["estoque_qtde"]>()
    if(!stock.error&&Array.isArray(stock.data)){
     for(const row of stock.data){
      if(codes.includes(row?.produto_cod))networkStock.set(row.produto_cod,row.estoque_rede)
     }
    }
    if(active&&!controller.signal.aborted)setState({query:term,branch,catalog,status:"ready",rows,networkStock})
   }catch{
    if(active&&!controller.signal.aborted)setState(results?{query:term,branch,catalog,status:"ready",rows:results,networkStock:new Map()}:{query:term,branch,catalog,status:"error",rows:[]})
   }finally{clearTimeout(requestTimeout)}
  },compact&&!term?0:280)
  return()=>{active=false;clearTimeout(timeout);clearTimeout(requestTimeout);controller.abort()}
 },[branch,catalog,compact,enabled,retries,term])

 return <div className={compact?"novo-pedido-lookup":undefined}>
  <label className="block text-sm font-semibold" htmlFor={inputId}>{compact?"Buscar produto ou serviço":"Buscar produto para adicionar"}</label>
  <div className="relative mt-2">
   <Search size={17} aria-hidden className="pointer-events-none absolute left-3 top-3 text-primary"/>
   <input id={inputId} value={text} onChange={e=>{if(e.target.value.trim()!==term)setState(undefined);setText(e.target.value);setShow(true)}} onFocus={()=>setShow(true)} onKeyDown={e=>{if(!compact&&e.key==="Escape")setShow(false)}} className="erp-field w-full pl-10 pr-3" placeholder={compact?"Nome ou código do item":"Código, descrição, marca ou fornecedor"} aria-describedby={helpId} aria-controls={enabled?resultId:undefined} autoComplete="off" maxLength={60} type="search"/>
  </div>
  <p id={helpId} className={compact?"sr-only":"mt-1 text-xs text-muted-foreground"}>{compact?"Consulte o catálogo geral e refine a lista digitando. São mostrados até 15 itens por busca.":"Busque no catálogo geral, sem filtro pelo fornecedor do pedido. Digite pelo menos 2 caracteres."}</p>
  {enabled&&<div id={resultId} aria-busy={loading} className={compact?"novo-pedido-results":"mt-2 overflow-hidden rounded-xl border bg-background"}>
   {loading?<p role="status" className="flex items-center gap-2 p-3 text-sm text-muted-foreground"><LoaderCircle size={16} aria-hidden className="motion-safe:animate-spin"/> {compact&&!term?"Consultando o catálogo…":"Buscando no catálogo…"}</p>
    :current?.status==="error"?<p role="status" className="p-3 text-sm text-muted-foreground">Não foi possível consultar o catálogo. {compact?<button type="button" onClick={()=>{setState(undefined);setRetries(n=>n+1)}} className="ml-1 font-semibold underline">Tentar novamente</button>:"Ajuste a busca para tentar novamente."}</p>
    :current&&!current.rows.length?<p role="status" className="p-3 text-sm text-muted-foreground">{compact?"Nenhum produto ou serviço encontrado.":"Nenhum produto encontrado."}</p>
    :current?<ul aria-label={compact?"Produtos e serviços encontrados":"Produtos encontrados"} className={compact?"novo-pedido-catalog-list divide-y overflow-y-auto":"max-h-72 divide-y overflow-y-auto"}>{current.rows.map(product=>{
     const expenseKind=compact?purchaseCatalogExpenseKind(product):null
     const eligible=compact?isPurchaseOrderItem(product):isPurchaseCatalogMerchandise(product)
     const added=addedCodes.includes(product.produto_cod)
     const StatusIcon=eligible?CheckCircle2:XCircle
     return <li key={product.produto_cod} className={compact?"novo-pedido-catalog-row":"flex flex-wrap items-center justify-between gap-2 p-3"}>
      <div className="min-w-0">
       <p className={eligible?"font-semibold text-emerald-800 dark:text-emerald-300":"font-semibold text-red-800 dark:text-red-300"}>{product.descricao||product.produto_cod}</p>
       <p className="mt-1 text-xs text-muted-foreground">{[product.produto_cod,product.marca,product.fornecedor].filter(Boolean).join(" · ")}</p>
       {expenseKind?<p className="mt-1 text-xs font-semibold text-primary">{expenseKind}</p>:<p className="mt-1 text-xs text-foreground">Estoque da rede: <span className="font-semibold tabular-nums">{current.networkStock?formatCatalogStock(current.networkStock.get(product.produto_cod)):"consultando…"}</span></p>}
       <p className={compact?"sr-only":eligible?"mt-1 inline-flex items-center gap-1 rounded-md bg-emerald-500/10 px-2 py-1 text-xs font-semibold text-emerald-800 dark:text-emerald-300":"mt-1 inline-flex items-center gap-1 rounded-md bg-red-500/10 px-2 py-1 text-xs font-semibold text-red-800 dark:text-red-300"}><StatusIcon size={14} aria-hidden/>{eligible?"Elegível para adicionar":"Não elegível"}</p>
      </div>
      <button type="button" onClick={()=>{onAdd(product);if(!compact){setText("");setState(undefined)}}} aria-label={"Adicionar "+(product.descricao||product.produto_cod)} disabled={!eligible||added||addedCodes.length>=40} className="inline-flex items-center gap-1 rounded-lg border px-3 py-2 text-xs font-semibold disabled:opacity-50">
       {eligible&&!added&&<Plus size={14} aria-hidden/>}{added?"Adicionado":eligible?"Adicionar":compact?"Não elegível":"Fora de mercadorias"}
      </button>
     </li>
    })}</ul>:null}
  </div>}
 </div>
}
