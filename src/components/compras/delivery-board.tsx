"use client"
import Link from "next/link"
import {buyerQuery} from "@/app/compras/novo-pedido/buyer-query"
import {useEffect,useMemo,useState,Fragment} from "react"
import {PurchaseRefreshButton} from "./purchase-loading"
import {useRouter} from "next/navigation"
import {CalendarClock,CalendarX,AlertTriangle,PackageCheck,Truck,Wallet,Search,ChevronDown,ChevronRight,Check,Loader2} from "lucide-react"
import {createSupabaseBrowserClient} from "@/lib/supabase/client"
import {getBranchDisplayName} from "@/domains/compras/domain/branches"
import {FollowUpEditor,type FollowUpRecord} from "./follow-up-table"
import {PurchaseNfEvidence} from "./purchase-nf-evidence"
import {deliveryKey,deliveryStatus,deliverySummary,isPartial,isLocalRupture,orderItems,bulkPayload,type DeliveryItem,type DeliveryCategory,type DeliveryStatus} from "@/domains/compras/domain/delivery-followup"
const money=new Intl.NumberFormat("pt-BR",{style:"currency",currency:"BRL"})
const number=new Intl.NumberFormat("pt-BR",{maximumFractionDigits:2})
const fmt=(x:number|string|null)=>x===null||!Number.isFinite(Number(x))?"—":number.format(Number(x))
const cash=(x:number|string|null)=>x===null||!Number.isFinite(Number(x))?"—":money.format(Number(x))
const date=(v:string|null)=>v?v.slice(0,10).split("-").reverse().join("/"):"—"
const categories:Record<DeliveryCategory,string>={mercadoria:"Mercadorias",despesa:"Despesas e serviços",investimento:"Investimentos",sem_classificacao:"Sem classificação"}
const statusNames:Record<DeliveryStatus,string>={atrasada:"Atrasada",proximos7:"Próximos 7 dias",sem_previsao:"Sem previsão",futura:"Programada"}
const statuses:Record<DeliveryStatus,string>={atrasada:"bg-red-500/10 text-red-700 dark:text-red-300",proximos7:"bg-blue-500/10 text-blue-700 dark:text-blue-300",sem_previsao:"bg-amber-500/10 text-amber-700 dark:text-amber-300",futura:"bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"}
const norm=(s:string)=>s.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase()
type HistoryState={key:string;state:"ready";record:FollowUpRecord|null}|{key:string;state:"error"}
function BuyerDeliveryDate({item}:{item:DeliveryItem}){
 const router=useRouter()
 const [value,setValue]=useState(item.previsao_entrega??""),[busy,setBusy]=useState(false),[message,setMessage]=useState("")
 async function save(){
  setBusy(true)
  try{
   const {error}=await buyerQuery("compras_comprador_previsao",{p_filial:item.filial_nf,p_pedido:item.pedido,p_codigo:item.produto_codigo,p_data:value})
   if(error)throw Error()
   setMessage("Previsão registrada.");router.refresh()
  }catch{setMessage("A atualização não foi confirmada. Confira a situação do pedido.")}finally{setBusy(false)}
 }
 return <div className="flex flex-wrap items-end gap-3"><label className="text-sm">Previsão de entrega<input type="date" className="erp-field mt-1 block px-3" value={value} onChange={e=>setValue(e.target.value)}/></label><button className="rounded-lg bg-primary px-4 py-2 text-primary-foreground" disabled={busy||!value} onClick={save}>Salvar previsão</button><p role="status">{message}</p></div>
}
function DeliveryDetails({item,all,base}:{item:DeliveryItem;all:DeliveryItem[];base:string}){
 const router=useRouter()
 const [history,setHistory]=useState<HistoryState|null>(null),[retry,setRetry]=useState(0),[bulkDate,setBulkDate]=useState(""),[confirmed,setConfirmed]=useState(false),[busy,setBusy]=useState(false),[message,setMessage]=useState("")
 const key=deliveryKey(item)+"|"+(item.atualizado_em??"")
 const order=orderItems(all,item)
 useEffect(()=>{
  let active=true
  const client=createSupabaseBrowserClient()
  if(!client){setHistory({key,state:"error"});return}
  void (async()=>{
   try{
    const {data,error}=await client.rpc("fn_listar_followup_compras",{p_chaves:[{loja:item.loja,pedido:item.pedido,produto_codigo:item.produto_codigo}]})
    if(!active)return
    if(error||!Array.isArray(data)||data.length>1){setHistory({key,state:"error"});return}
    const record=(data[0]??null) as FollowUpRecord|null
    if((record?.atualizado_em??null)!==item.atualizado_em){setHistory({key,state:"error"});return}
    setHistory({key,state:"ready",record})
   }catch{if(active)setHistory({key,state:"error"})}
  })()
  return ()=>{active=false}
 },[key,item.loja,item.pedido,item.produto_codigo,item.atualizado_em,retry])
 const current=history?.key===key?history:null
 async function saveBulk(){
  if(!confirmed||!bulkDate||busy||order.length<2||order.length>200)return
  const client=createSupabaseBrowserClient()
  if(!client){setMessage("Conexão indisponível. Nada foi salvo.");return}
  setBusy(true);setMessage("")
  try{
   const {data,error}=await client.rpc("fn_compras_followup_previsao_lote",{p_loja:item.loja,p_pedido:item.pedido,p_itens:bulkPayload(order),p_previsao:bulkDate})
   if(error||Number(data)!==order.length){setMessage("Não foi possível confirmar a atualização. Atualize a carteira antes de tentar novamente.");return}
   setMessage("Previsão registrada para "+data+" itens. Atualizando carteira…");setConfirmed(false);router.refresh()
  }catch{setMessage("Falha de comunicação. Confira a carteira antes de repetir.")}
  finally{setBusy(false)}
 }
 return <div className="space-y-4 rounded-xl border bg-background p-4">
  {order.length>1&&<section className="rounded-xl border p-4">
   <h3 className="flex items-center gap-2 text-sm font-bold"><CalendarClock size={17}/> Alterar previsão do pedido completo</h3>
   <p className="mt-2 text-xs text-muted-foreground">Pedido #{item.pedido} · {getBranchDisplayName(item.loja!)} · {order.length} itens pendentes na carteira (inclusive os ocultos pelos filtros). Atualiza somente a data, preservando as demais informações.</p>
   <details className="mt-2 text-xs"><summary className="cursor-pointer font-semibold">Conferir itens afetados</summary><ul className="mt-2 max-h-40 space-y-1 overflow-auto">{order.map(x=><li key={deliveryKey(x)}>{x.produto_codigo} · {x.descricao} · {categories[x.categoria]} · {date(x.previsao_entrega)}</li>)}</ul></details>
   <div className="mt-3 flex flex-wrap items-end gap-3"><label className="text-xs font-medium">Nova previsão<input type="date" className="erp-field mt-1 block px-3" value={bulkDate} onChange={e=>{setBulkDate(e.target.value);setConfirmed(false)}} disabled={busy}/></label><label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={confirmed} onChange={e=>setConfirmed(e.target.checked)} disabled={busy}/>Confirmo a atualização dos {order.length} itens listados</label><button type="button" className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-3 text-xs font-bold text-primary-foreground disabled:opacity-40" disabled={!confirmed||!bulkDate||busy||order.length>200||current?.state!=="ready"} onClick={saveBulk}>{busy?<Loader2 size={15} className="animate-spin"/>:<Check size={15}/>} Salvar previsão do pedido</button></div>
   {order.length>200&&<p className="mt-2 text-xs text-muted-foreground">Pedido acima do limite de 200 itens; utilize atualização individual.</p>}
   {message&&<p role="status" className="mt-2 text-sm">{message}</p>}
  </section>}
  {!current?<p className="flex items-center gap-2 p-4 text-sm text-muted-foreground"><Loader2 size={16} className="animate-spin"/> Carregando acompanhamento e histórico…</p>:current.state==="error"?<div role="alert" className="rounded-lg border p-4 text-sm">Histórico indisponível ou alterado desde a consulta. <button onClick={()=>{setRetry(n=>n+1);router.refresh()}} className="font-semibold text-primary underline">Atualizar</button></div>:<><FollowUpEditor key={key} row={{item,tracking:current.record}} trackingAvailable={!busy}/><PurchaseNfEvidence loja={item.loja!} pedido={item.pedido!} produtoCodigo={item.produto_codigo!}/></>}
  <p className="text-xs text-muted-foreground">A previsão é registrada no ERP e considerada no calendário indicativo de pagamentos, quando o prazo depende da chegada. Não altera o SISCOM nem autoriza compras.</p>
 </div>
}
export function DeliveryBoard({rows,base,initialSearch="",initialShop="",initialPeriod="",branchScope=null,buyer=false}:{rows:DeliveryItem[];base:string;initialSearch?:string;initialShop?:string;initialPeriod?:string;branchScope?:string|null;buyer?:boolean}){
 const [category,setCategory]=useState<DeliveryCategory|"todas">("mercadoria"),[shop,setShop]=useState(initialShop),[supplier,setSupplier]=useState(""),[search,setSearch]=useState(initialSearch),[period,setPeriod]=useState(initialPeriod),[receipt,setReceipt]=useState(""),[rupture,setRupture]=useState(false),[from,setFrom]=useState(""),[to,setTo]=useState(""),[page,setPage]=useState(0),[expanded,setExpanded]=useState<string|null>(null)
 const resetPage=()=>{setPage(0);setExpanded(null)}
 const scoped=useMemo(()=>rows.filter(x=>(category==="todas"||category===x.categoria)&&(!shop||shop===x.loja)&&(!search||norm([x.pedido,x.produto_codigo,x.descricao,x.fornecedor_nome].join(" ")).includes(norm(search.trim())))),[rows,category,shop,search])
 const suppliers=[...new Set(scoped.map(x=>x.fornecedor_nome??"").filter(Boolean))].sort((a,b)=>a.localeCompare(b,"pt-BR"))
 const context=scoped.filter(x=>!supplier||x.fornecedor_nome===supplier)
 const totals=deliverySummary(context,base)
 const filtered=context.filter(x=>(!period||deliveryStatus(x,base)===period)&&(!receipt||(receipt==="parcial"?isPartial(x):!isPartial(x)))&&(!rupture||isLocalRupture(x))&&(!from||(x.previsao_entrega!==null&&x.previsao_entrega>=from))&&(!to||(x.previsao_entrega!==null&&x.previsao_entrega<=to)))
 const rank:Record<DeliveryStatus,number>={atrasada:0,sem_previsao:1,proximos7:2,futura:3}
 filtered.sort((a,b)=>Number(isLocalRupture(b))-Number(isLocalRupture(a))||rank[deliveryStatus(a,base)]-rank[deliveryStatus(b,base)]||(a.previsao_entrega??"").localeCompare(b.previsao_entrega??"")||String(a.pedido).localeCompare(String(b.pedido)))
 const size=30,pages=Math.max(1,Math.ceil(filtered.length/size)),current=Math.min(page,pages-1)
 const pick=(label:string,value:string,set:(v:string)=>void,options:[string,string][])=> <label className="min-w-0 text-xs font-medium">{label}<select className="erp-field mt-1 w-full px-3" value={value} onChange={e=>{set(e.target.value);resetPage()}}><option value="">Todos</option>{options.map(([id,n])=><option key={id} value={id}>{n}</option>)}</select></label>
 const metric=(label:string,value:string,sub:string,icon:React.ReactNode,action:()=>void,active:boolean=false)=><button type="button" className={"erp-surface rounded-xl border p-4 text-left hover:border-primary "+(active?"ring-2 ring-primary/40":"")} onClick={()=>{action();resetPage()}}><span className="flex items-center justify-between gap-2 text-xs text-muted-foreground">{label}{icon}</span><strong className="mt-2 block text-2xl tabular-nums">{value}</strong><span className="mt-1 block text-[11px] text-muted-foreground">{sub}</span></button>
 const setPeriodOnly=(v:string)=>{setPeriod(v);setReceipt("");setRupture(false);setFrom("");setTo("")}
 const shops=[...new Set(rows.map(x=>x.loja!))].sort()
 return <main className="mx-auto max-w-[1680px] min-w-0 space-y-4 pb-16">
 <header className="erp-surface rounded-2xl border p-5"><div className="flex flex-wrap items-start justify-between gap-3"><div><p className="text-xs font-semibold uppercase tracking-widest text-primary">Compras · acompanhamento logístico</p><h1 className="mt-2 text-3xl font-bold">Follow-up de compras</h1><p className="mt-2 text-sm text-muted-foreground">Atualize previsões, cobre fornecedores e acompanhe o saldo de recebimento dos pedidos SISCOM.</p><p className="mt-2 text-xs text-muted-foreground">Base {date(base)} · {rows.length} itens pendentes em {branchScope??(buyer?"filiais autorizadas":"toda a rede")} · {new Set(rows.map(x=>JSON.stringify([x.loja,x.pedido]))).size} pedidos.</p></div><PurchaseRefreshButton className="inline-flex items-center gap-2 rounded-lg border px-4 py-3 text-sm"/></div>{branchScope&&<Link className="mt-2 inline-block text-xs font-semibold text-primary underline" href="/compras/comprador/entregas">Limpar recorte do painel</Link>}</header>
 <section className="erp-surface rounded-xl border p-4"><div className="flex flex-wrap gap-2" role="group" aria-label="Tipo de compra">{([["todas","Todos os tipos"],...Object.entries(categories)] as [DeliveryCategory|"todas",string][]).map(([v,n])=><button key={v} onClick={()=>{setCategory(v);setSupplier("");resetPage()}} className={"rounded-lg border px-3 py-2 text-xs font-semibold "+(category===v?"bg-primary text-primary-foreground":"hover:bg-muted")}>{n} · {v==="todas"?rows.length:rows.filter(x=>x.categoria===v).length}</button>)}</div><div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-8"><label className="text-xs font-medium sm:col-span-2">Busca<div className="relative mt-1"><Search className="absolute left-3 top-3 text-muted-foreground" size={16}/><input className="erp-field w-full pl-9 pr-3" value={search} onChange={e=>{setSearch(e.target.value);setSupplier("");resetPage()}} placeholder="Pedido, produto, fornecedor"/></div></label>{pick("Filial",shop,v=>{setShop(v);setSupplier("")},shops.map(v=>[v,getBranchDisplayName(v)]))}{pick("Fornecedor",supplier,setSupplier,suppliers.map(v=>[v,v]))}{pick("Previsão",period,setPeriod,Object.entries(statusNames))}{pick("Recebimento",receipt,setReceipt,[["parcial","Parcial"],["pendente","Sem recebimento"]])}<label className="text-xs font-medium">Previsão de<input type="date" className="erp-field mt-1 w-full px-3" value={from} onChange={e=>{setFrom(e.target.value);resetPage()}}/></label><label className="text-xs font-medium">Até<input type="date" className="erp-field mt-1 w-full px-3" value={to} onChange={e=>{setTo(e.target.value);resetPage()}}/></label></div><div className="mt-3 flex flex-wrap justify-between gap-3"><label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={rupture} onChange={e=>{setRupture(e.target.checked);resetPage()}}/>Somente itens em ruptura local</label><button className="text-xs font-semibold text-primary underline" onClick={()=>{setCategory("mercadoria");setShop("");setSupplier("");setSearch("");setPeriod("");setReceipt("");setRupture(false);setFrom("");setTo("");resetPage()}}>Limpar filtros</button></div></section>
 <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-6">
 {metric("Atrasados",fmt(totals.late),"Itens com previsão vencida",<AlertTriangle size={18} className="text-red-600"/>,()=>setPeriodOnly("atrasada"),period==="atrasada")}
 {metric("Próximos 7 dias",fmt(totals.soon),"Hoje até +7 dias",<CalendarClock size={18}/>,()=>setPeriodOnly("proximos7"),period==="proximos7")}
 {metric("Sem previsão",fmt(totals.missing),"Cobrar data do fornecedor",<CalendarX size={18} className="text-amber-600"/>,()=>setPeriodOnly("sem_previsao"),period==="sem_previsao")}
 {metric("Parcialmente recebidos",fmt(totals.partial),"Saldo ainda pendente",<PackageCheck size={18}/>,()=>{setPeriodOnly("");setReceipt("parcial")},receipt==="parcial")}
 {metric("Ruptura local",fmt(totals.rupture),"Estoque zero com giro positivo",<Truck size={18} className="text-red-600"/>,()=>{setPeriodOnly("");setRupture(true)},rupture)}
 {metric("Valor pendente",cash(totals.value),totals.items+" itens · "+totals.orders+" pedidos"+(totals.missingValue?" · "+totals.missingValue+" sem valor":""),<Wallet size={18}/>,()=>setPeriodOnly(""))}
 </div>
 <p className="text-xs text-muted-foreground">Indicadores da categoria, filial, fornecedor e busca selecionados, antes dos filtros de situação e datas. Contagens por item do pedido; ruptura é física e local, não uma sugestão de compra.</p>
 <section className="erp-surface overflow-hidden rounded-xl border"><div className="border-b p-4"><h2 className="font-bold">Carteira de entregas pendentes</h2><p className="mt-1 text-xs text-muted-foreground">{filtered.length} itens nos filtros · clique no produto ou em Acompanhar para editar a previsão e consultar histórico.</p></div><div className="overflow-x-auto"><table className="erp-table w-full min-w-[1250px] text-xs"><thead className="bg-muted/50"><tr>{["Filial / pedido","Fornecedor","Produto / grupo","Pedida","Recebida","Pendente","Valor pendente","Previsão","Situação / próxima cobrança","Ação"].map(h=><th key={h} className="whitespace-nowrap p-3 text-left">{h}</th>)}</tr></thead><tbody className="divide-y divide-border">{filtered.slice(current*size,(current+1)*size).map(x=>{
 const key=deliveryKey(x),s=deliveryStatus(x,base)
 return <Fragment key={key}><tr className="hover:bg-muted/30"><td className="p-3 whitespace-nowrap"><strong>{getBranchDisplayName(x.loja!)} · #{x.pedido}</strong><p className="mt-1 text-muted-foreground">{date(x.data_pedido)}</p></td><td className="p-3 max-w-[200px]">{x.fornecedor_nome??"—"}</td><td className="min-w-[220px] p-3"><button className="flex items-start gap-1 text-left font-semibold text-primary hover:underline" aria-expanded={expanded===key} onClick={()=>setExpanded(k=>k===key?null:key)}>{expanded===key?<ChevronDown size={15}/>:<ChevronRight size={15}/>} {x.produto_codigo} · {x.descricao}</button><p className="mt-1 text-[10px] text-muted-foreground">{x.grupo??"Sem classificação"}</p>{isLocalRupture(x)&&<span className="mt-1 inline-block rounded bg-red-500/10 px-2 py-1 font-semibold text-red-700 dark:text-red-300">Ruptura · {x.filial_nf}</span>}</td><td className="p-3 tabular-nums">{fmt(x.quantidade)}</td><td className="p-3 tabular-nums">{fmt(x.quantidade_recebida)}</td><td className="p-3 font-bold tabular-nums">{fmt(x.quantidade_pendente)}</td><td className="p-3 whitespace-nowrap tabular-nums">{cash(x.valor_pendente)}</td><td className="p-3 whitespace-nowrap"><span className={"rounded-md px-2 py-1 font-semibold "+statuses[s]}>{statusNames[s]}</span><p className="mt-1">{date(x.previsao_entrega)}</p></td><td className="p-3"><p>{x.status_entrega??"Aguardando fornecedor"}</p><p className="mt-1 text-muted-foreground">{isPartial(x)?"Recebimento parcial · ":""}Cobrar: {date(x.proximo_contato)}</p></td><td className="p-3"><button className="rounded-lg border px-3 py-2 font-semibold text-primary hover:bg-muted" aria-expanded={expanded===key} onClick={()=>setExpanded(k=>k===key?null:key)}>Acompanhar</button></td></tr>{expanded===key&&<tr><td colSpan={10} className="bg-muted/30 p-3">{buyer?<BuyerDeliveryDate item={x}/>:<DeliveryDetails key={key} item={x} all={rows} base={base}/>}</td></tr>}</Fragment>
 })}</tbody></table></div>{!filtered.length&&<p className="p-8 text-center text-sm text-muted-foreground">Nenhum item nesta combinação de filtros.</p>}<footer className="flex flex-wrap items-center justify-between gap-3 border-t p-4 text-xs"><span>Exibindo {filtered.length?current*size+1:0}–{Math.min(filtered.length,(current+1)*size)} de {filtered.length}</span><div className="flex items-center gap-3"><button className="rounded border px-3 py-2 disabled:opacity-40" disabled={current===0} onClick={()=>{setPage(current-1);setExpanded(null)}}>Anterior</button><span>{current+1} / {pages}</span><button className="rounded border px-3 py-2 disabled:opacity-40" disabled={current+1>=pages} onClick={()=>{setPage(current+1);setExpanded(null)}}>Próxima</button></div></footer></section>
 <p className="text-xs text-muted-foreground">Pedidos retidos, cancelados e integralmente recebidos ficam fora da carteira. Despesas e investimentos são classificados conforme a OTB; itens sem classificação ficam em uma aba própria. As atualizações são auditadas no ERP e não alteram recebimentos do SISCOM.</p>
 </main>
}
