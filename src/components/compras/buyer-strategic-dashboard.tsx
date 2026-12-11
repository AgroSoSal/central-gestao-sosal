import {Suspense} from "react"
import Link from "next/link"
import {AlertTriangle,ArrowRight,ArrowLeftRight,ClipboardList,PackageSearch,Truck} from "lucide-react"
import {PurchaseQueryForm,PurchaseRefreshButton} from "@/components/compras/purchase-loading"
import {createSupabaseServerClient} from "@/lib/supabase/server"
import {requestBranches,BRANCH_REQUESTS_PATH} from "@/domains/compras/domain/branch-requests"
import {DIRECT_REVIEW_PATH} from "@/domains/compras/domain/direct-sales-review"
import {PURCHASE_ENTRY,PURCHASE_MANAGEMENT,purchasePortals} from "@/domains/compras/domain/purchase-portals"
import {deliveryBranch,needsDashboardLink,queueLabel,selectDashboardScope,type DashboardBranch} from "@/domains/compras/domain/buyer-dashboard"
import {branchDetails,needSummary} from "@/domains/compras/domain/purchase-needs"
import {deliveryStatus,orderKey,readDeliverySource} from "@/domains/compras/domain/delivery-followup"
import {suggestTransfers,transferSummary} from "@/domains/compras/domain/transfer-suggestions"
import {loadOperationalNeeds,loadPurchaseNeeds,needDates} from "@/domains/compras/server/load-purchase-needs"

type Client=NonNullable<Awaited<ReturnType<typeof createSupabaseServerClient>>>
type Input={client:Client;master:boolean;branch:DashboardBranch}
const shell="erp-surface min-w-0 rounded-xl border p-4 sm:p-5"
const link="inline-flex items-center gap-1 rounded-lg text-xs font-bold text-primary hover:underline focus-visible:outline"
const number=new Intl.NumberFormat("pt-BR",{maximumFractionDigits:1})
const fmt=(n:number|null)=>n===null?"—":number.format(n)
const date=(s:string)=>s.split("-").reverse().join("/")
const localTime=(s:string)=>new Date(s).toLocaleString("pt-BR",{timeZone:"America/Campo_Grande",dateStyle:"short",timeStyle:"short"})
const branchLabel=(b:DashboardBranch)=>b==="REDE"?"Rede consolidada":requestBranches[b]
const queryBranch=(b:DashboardBranch)=>b==="REDE"?null:b
const branchParam=(b:DashboardBranch,key="filial")=>b==="REDE"?"":"?"+new URLSearchParams({[key]:b})
const deadline=()=>AbortSignal.timeout(8200)
const safe=<T,>(promise:PromiseLike<T>)=>Promise.resolve(promise).catch(()=>null)

function Action({href,children}:{href:string;children:React.ReactNode}){
 return <Link href={href} className={link}>{children}<ArrowRight size={14} aria-hidden/></Link>
}
function Loading({label}:{label:string}){
 return <div className={shell+" min-h-32"} role="status"><p className="font-semibold">{label}</p><div className="mt-3 h-3 w-2/3 rounded bg-muted motion-safe:animate-pulse"/><p className="mt-2 text-xs text-muted-foreground">Consultando a fonte…</p></div>
}
function Tile({label,value,hint,href,hot=false}:{label:string;value:string;hint:string;href:string;hot?:boolean}){
 return <Link href={href} className="group flex min-w-0 flex-col rounded-lg border px-3 py-3 hover:border-primary focus-visible:outline">
  <span className="flex items-start justify-between gap-1 text-xs font-semibold">{label}<ArrowRight className="shrink-0 text-primary" size={14} aria-hidden/></span>
  <span className={(hot?"text-red-700 dark:text-red-300":"text-primary")+" mt-1 break-words text-lg font-bold tabular-nums sm:text-xl"}>{value}</span>
  <span className="mt-1 text-xs leading-snug text-muted-foreground">{hint}</span>
 </Link>
}
export async function BuyerStrategicDashboard({client,master,requested}:{client:Client;master:boolean;requested:string}){
 const access=master?["REDE"]:await safe(client.rpc("compras_minhas_filiais").abortSignal(deadline()).then(({data,error})=>!error&&Array.isArray(data)?data as string[]:null))
 const scope=selectDashboardScope(access,requested)
 const links=purchasePortals.comprador.links.slice(1)
 return <main className="mx-auto max-w-[1320px] space-y-4 pb-10">
  <header className={shell}>
   <div className="flex flex-wrap items-start justify-between gap-4">
    <div>
     <p className="text-xs font-semibold uppercase tracking-widest text-primary">Compras · Central de decisões</p>
     <h1 className="mt-1 text-2xl font-bold tracking-tight sm:text-3xl">Painel do comprador</h1>
     <p className="mt-2 text-sm text-muted-foreground">Priorize reposição, avalie transferências e cobre os pedidos que afetam o abastecimento.</p>
    </div>
    <div className="flex flex-wrap gap-2">
     {master&&<Link className="inline-flex items-center rounded-lg border px-3 py-2 text-sm font-semibold" href={PURCHASE_MANAGEMENT}>Painel Gerencial</Link>}
     <PurchaseRefreshButton label="Atualizar painel" className="rounded-lg border px-3 py-2 text-sm"/>
    </div>
   </div>
   {scope&&<PurchaseQueryForm action={PURCHASE_ENTRY} className="mt-4 flex flex-wrap items-end gap-3 border-t pt-3">
    <label className="text-xs font-semibold">Filial<select name="filial" defaultValue={scope.branch} className="erp-field mt-1 block min-w-40 px-3">{scope.choices.map(b=><option key={b} value={b}>{branchLabel(b)}</option>)}</select></label>
    <button className="min-h-10 rounded-lg border px-3 text-sm font-semibold text-primary">Aplicar filtro</button>
    <p className="self-end pb-2 text-xs text-muted-foreground">Cada área mostra a própria data-base.</p>
   </PurchaseQueryForm>}
  </header>
  {scope?<div className="grid min-w-0 items-start gap-4 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
   <Suspense fallback={<Loading label="Risco de abastecimento"/>}><Inventory client={client} master={master} branch={scope.branch} network={scope.network}/></Suspense>
   <div className="grid min-w-0 gap-4">
    <Suspense fallback={<Loading label="Entregas a acompanhar"/>}><Deliveries client={client} master={master} branch={scope.branch}/></Suspense>
    <Suspense fallback={<Loading label="Solicitações e revisões"/>}><Reviews client={client} branch={scope.branch}/></Suspense>
   </div>
  </div>:<p role="alert" className={shell}>Não foi possível confirmar suas filiais autorizadas. Os indicadores não foram carregados.</p>}
  <section aria-label="Atalhos do comprador" className={shell}>
   <h2 className="font-bold">Outras ações de Compras</h2>
   <div className="mt-3 flex flex-wrap gap-2">{links.map(([label,href])=><Link key={href} href={href} className="rounded-md border px-3 py-2 text-xs font-semibold hover:border-primary">{label}</Link>)}</div>
  </section>
 </main>
}
async function Inventory({client,master,branch,network}:Input&{network:boolean}){
 const {base,month}=needDates()
 const signal=deadline()
 const snapshot=await (master?loadPurchaseNeeds(client,branch,base,month,null,undefined,signal):loadOperationalNeeds(client,branch,base,month,signal)).catch(()=>null)
 const ready=snapshot?.state==="ready"?snapshot:null
 const partial=snapshot?.state==="unavailable"?snapshot.partial:null
 const summary=ready?needSummary(ready.rows):null
 const totals=summary&&(!ready?.rows.length||summary.pendente<ready.rows.length)?summary:null
 const risk=ready?.rows.filter(r=>r.priority==="ruptura"||r.priority==="critica").slice(0,8)??[]
 const canSuggest=branch==="REDE"&&ready&&ready.rows.some(r=>r.target!==null&&r.product.curvas_filiais!==undefined)
 const transfer=canSuggest&&ready?transferSummary(suggestTransfers(ready.rows)):null
 const riskLink=needsDashboardLink(branch)
 return <section className={shell} aria-labelledby="risk-title">
  <div className="flex flex-wrap items-center justify-between gap-2">
   <div><h2 id="risk-title" className="flex items-center gap-2 font-bold"><PackageSearch size={18} aria-hidden className="text-primary"/>Risco de abastecimento</h2><p className="mt-1 text-xs text-muted-foreground">Base {date(base)} · DDE = dias de estoque</p></div>
   <Action href={riskLink}>Abrir necessidade de compras</Action>
  </div>
  <div className="mt-4 grid gap-2 min-[440px]:grid-cols-3">
   <Tile label="Ruptura com reposição" value={totals?fmt(totals.ruptura):"Indisponível"} hint="Estoque zero e compra adicional sugerida" href={needsDashboardLink(branch,"ruptura")} hot={!!totals?.ruptura}/>
   <Tile label="Cobertura crítica" value={totals?fmt(totals.critica):"Indisponível"} hint="Até 15 dias de estoque físico" href={needsDashboardLink(branch,"critica")} hot={!!totals?.critica}/>
   <Tile label="Reposição planejada" value={totals?fmt(totals.reposicao):"Indisponível"} hint="Abaixo da meta mesmo com os pedidos" href={needsDashboardLink(branch,"reposicao")}/>
  </div>
  {!totals&&<div role="status" className="mt-3 rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-sm">
   <AlertTriangle className="mr-1 inline text-amber-700" size={15} aria-hidden/>
   {partial?<>Reposição indisponível. A consulta confirmou {fmt(partial.total)} ocorrências de ruptura física nas filiais com estoque e giro válidos. Isso não indica compra automática.</>:"Reposição indisponível neste recorte. Isso não significa necessidade zero."}
  </div>}
  {ready&&<p className="mt-3 text-xs text-muted-foreground">Estoque: {localTime(ready.source.estoque_atualizado)} · Pedidos: {localTime(ready.source.pedidos_atualizado)}{summary?.pendente?" · "+fmt(summary.pendente)+" SKUs com dados pendentes; os números cobrem só os que puderam ser calculados.":""}</p>}
  {risk.length>0&&<div className="mt-4 border-t pt-3">
   <h3 className="text-sm font-bold">Produtos para olhar primeiro</h3>
   <ul className="mt-1 divide-y">
    {risk.map(row=>{
     const code=row.product.produto_cod
     const affected=branchDetails(row)?.filter(r=>(branch==="REDE"||r.branch===branch)&&(r.status==="ruptura"||r.status==="critica")).map(r=>requestBranches[r.branch as keyof typeof requestBranches]??r.branch)??[]
     return <li key={code} className="grid grid-cols-[minmax(0,1fr)_auto] gap-2 py-3">
      <div className="min-w-0"><Action href={needsDashboardLink(branch,row.priority,code)}>{row.product.descricao??code}</Action>
       <p className="mt-1 break-words text-xs text-muted-foreground">{code} · {affected.length?affected.join(", "):branchLabel(branch)}</p>
       <p className="mt-1 text-xs">{row.reason}</p></div>
      <div className="text-right text-xs"><p className="font-bold tabular-nums">{fmt(row.quantity)} un.</p><p className="mt-1 text-muted-foreground">{fmt(row.dde)} / {fmt(row.target)} dias</p></div>
     </li>
    })}
   </ul>
   <p className="text-xs text-muted-foreground">Quantidade sugerida · cobertura física / meta de DDE</p>
  </div>}
  {network&&<div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-lg bg-muted/45 p-3">
   <div><p className="flex items-center gap-2 text-sm font-bold"><ArrowLeftRight size={16} className="text-primary" aria-hidden/>Transferir antes de comprar</p>
    <p className="mt-1 text-xs text-muted-foreground">{transfer?fmt(transfer.skus)+" produtos · "+fmt(transfer.movements)+" movimentos sugeridos":branch==="REDE"?"Sugestões indisponíveis neste recorte.":"Abra as sugestões da rede para esta filial."}</p></div>
   <Action href={"/compras/comprador/transferencias"+branchParam(branch,"destino")}>Ver transferências</Action>
  </div>}
 </section>
}
async function Deliveries({client,master,branch}:Input){
 const res=await safe(client.rpc(master?"fn_compras_followup_carteira":"compras_entregas_operacionais").abortSignal(deadline()))
 const source=res&&!res.error?readDeliverySource(res.data):null
 const rows=source?.rows.filter(r=>r.categoria==="mercadoria"&&(branch==="REDE"||deliveryBranch(r.filial_nf,r.loja)===branch))
 const linkFor=(status="")=>"/compras/comprador/entregas?"+new URLSearchParams({situacao:status,...(branch==="REDE"?{}:{filial:branch})})
 const count=(status:"atrasada"|"sem_previsao"|"proximos7")=>source&&rows?fmt(rows.filter(x=>deliveryStatus(x,source.base)===status).length):"Indisponível"
 return <section className={shell}>
  <h2 className="flex items-center gap-2 font-bold"><Truck size={18} className="text-primary" aria-hidden/>Entregas a acompanhar</h2>
  <p className="mt-1 text-xs text-muted-foreground">{source&&rows?"Base "+date(source.base)+" · Pedidos de mercadoria no recorte: "+fmt(new Set(rows.map(orderKey)).size)+". ":"Carteira indisponível. Não é possível confirmar os atrasos."}</p>
  <div className="mt-3 grid gap-2">
   <Tile label="Itens atrasados" value={count("atrasada")} hint="Cobrar fornecedor e confirmar nova data" href={linkFor("atrasada")} hot={!!rows?.some(r=>deliveryStatus(r,source!.base)==="atrasada")}/>
   <Tile label="Itens sem previsão" value={count("sem_previsao")} hint="Solicitar previsão de entrega" href={linkFor("sem_previsao")}/>
   <Tile label="Itens previstos em 7 dias" value={count("proximos7")} hint="Planejar recebimento" href={linkFor("proximos7")}/>
  </div>
 </section>
}
type RequestPreview={id:string;filial:keyof typeof requestBranches;produto:string;situacao:string;quantidade:number}
async function Reviews({client,branch}:{client:Client;branch:DashboardBranch}){
 const [req,sales]=await Promise.all([
  safe(client.rpc("compras_solicitacoes_listar",{p_filial:queryBranch(branch),p_pagina:0}).abortSignal(deadline())),
  safe(client.rpc("compras_vc_listar",{p_filial:queryBranch(branch),p_situacao:"PENDENTE",p_pagina:0}).abortSignal(deadline())),
 ])
 const rawRequests=req&&!req.error&&Array.isArray(req.data)?req.data as RequestPreview[]:null
 const pending=rawRequests?.slice(0,50).filter(s=>s.situacao==="NOVA"||s.situacao==="EM_ANALISE")??null
 const suspects=sales&&!sales.error&&Array.isArray(sales.data)?sales.data.length:null
 return <section className={shell}>
  <h2 className="flex items-center gap-2 font-bold"><ClipboardList size={18} className="text-primary" aria-hidden/>Solicitações e revisões</h2>
  <div className="mt-3 grid gap-2">
   <Tile label="Solicitações das filiais em aberto" value={pending?fmt(pending.length):"Indisponível"} hint={rawRequests&&rawRequests.length>50?"Somente entre as 50 mais recentes":"Novas ou em análise"} href={BRANCH_REQUESTS_PATH+branchParam(branch)}/>
   {pending&&pending.length>0&&<ul className="space-y-1 px-1 text-xs" aria-label="Solicitações recentes">{pending.slice(0,3).map(s=><li key={s.id}><span className="font-semibold">{s.produto}</span> · {requestBranches[s.filial]} · {fmt(s.quantidade)} un.</li>)}</ul>}
   <Tile label="Vendas casadas para revisar" value={queueLabel(suspects,30)} hint="Suspeitas, não vendas confirmadas" href={DIRECT_REVIEW_PATH+branchParam(branch)}/>
  </div>
 </section>
}
