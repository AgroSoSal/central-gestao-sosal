import Link from "next/link"
import { Suspense } from "react"
import { connection } from "next/server"
import { notFound,redirect } from "next/navigation"
import { ArrowRight, ArrowLeft, ShieldCheck } from "lucide-react"
import { createSupabaseServerClient } from "@/lib/supabase/server"
import { ComprasLogin } from "@/components/compras/compras-auth"
import { PurchasePageLoading } from "@/components/compras/purchase-page-loading"
import { isPurchasePortal,purchasePortals,PURCHASE_ENTRY,PURCHASE_ADMIN,PURCHASE_MANAGEMENT } from "@/domains/compras/domain/purchase-portals"
import { loadOtbSnapshot,otbBuyingWindow } from "@/domains/compras/server/load-otb-snapshot"
import { PurchaseRefreshButton } from "@/components/compras/purchase-loading"
import { BuyerThreeMonths } from "@/components/compras/buyer-three-months"
import { hasPurchaseFinancialAccess } from "@/domains/compras/server/purchase-financial-access"

export default function Page({params}:{params:Promise<{perfil:string}>}){
 return <Suspense fallback={<PurchasePageLoading label="Carregando ambiente de trabalho..."/>}><Content params={params}/></Suspense>
}
async function Content({params}:{params:Promise<{perfil:string}>}){
 await connection()
 const {perfil}=await params
 if(!isPurchasePortal(perfil))notFound()
 const supabase=await createSupabaseServerClient()
 if(!supabase)return <ComprasLogin configured={false}/>
 const {data:{user},error}=await supabase.auth.getUser()
 if(error||!user)return <ComprasLogin configured/>
 const {error:authz}=await supabase.rpc("fn_listar_decisoes_compra",{p_chaves:[]})
 if(authz)return <p role="alert">Acesso restrito ao Master ativo.</p>
 if(perfil==="operador")redirect(PURCHASE_ADMIN+"#operacao")
 const financialAccess=await hasPurchaseFinancialAccess(supabase,user)
 if(perfil==="comprador"){
  if(financialAccess)redirect(PURCHASE_MANAGEMENT)
  return <BuyerOperations/>
 }
 if(perfil==="administracao")return <Administration financialAccess={financialAccess}/>
 if(!financialAccess)return <main className="erp-surface mx-auto max-w-3xl rounded-2xl p-6">
  <p role="alert" className="font-semibold">Acesso restrito ao perfil gerencial de Compras.</p>
  <Link href={PURCHASE_ENTRY} className="mt-4 inline-flex items-center gap-2 text-sm text-primary"><ArrowLeft size={15}/> Portal do comprador</Link>
 </main>
 const now=new Date(),{purchaseStart}=otbBuyingWindow(now)
 return <main className="mx-auto max-w-[1240px] space-y-5 pb-12">
 <header className="erp-surface rounded-2xl p-6">
  <Link href={PURCHASE_ADMIN} className="inline-flex items-center gap-2 text-xs font-semibold text-primary"><ArrowLeft size={15}/> Administração de compras</Link>
  <p className="mt-4 text-xs font-semibold uppercase tracking-widest text-primary">S&amp;OP e Diretoria</p>
  <h1 className="mt-2 text-3xl font-bold">Painel gerencial de compras</h1>
  <p className="mt-2 text-sm text-muted-foreground">Acompanhe a projeção para a rede e os pedidos internos que ainda aguardam vínculo no SISCOM.</p>
 </header>
 <nav aria-label="Operação de compras" className="flex flex-wrap gap-2">
  {purchasePortals.comprador.links.slice(1).map(([label,href])=><Link key={href} href={href}
   className="rounded-lg border px-3 py-2 text-sm font-semibold text-primary hover:bg-primary/5">{label}</Link>)}
 </nav>
 <div className="flex flex-wrap items-center justify-end gap-2">
  <Link href="/compras/otb" className="rounded-lg border px-3 py-2 text-sm text-primary">Conferir fontes na OTB</Link>
  <PurchaseRefreshButton label="Atualizar painel" className="inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-sm"/>
 </div>
 <Suspense fallback={<BuyerThreeMonths months={[]} start={purchaseStart} status="loading"/>}><BuyerSummary supabase={supabase} now={now} start={purchaseStart}/></Suspense>
 <Suspense fallback={<p role="status" className="erp-surface rounded-xl p-4 text-sm text-muted-foreground">Consultando compromissos internos…</p>}><BuyerCommitments supabase={supabase} month={purchaseStart}/></Suspense>
 </main>
}
function BuyerOperations(){return <main className="mx-auto max-w-[1240px] space-y-5 pb-12">
 <header className="erp-surface rounded-2xl p-6">
  <p className="text-xs font-semibold uppercase tracking-widest text-primary">Planejamento e operação</p>
  <h1 className="mt-2 text-3xl font-bold">Meu painel</h1>
  <p className="mt-2 text-sm text-muted-foreground">Consulte a reposição, monte pedidos e acompanhe as entregas.</p>
 </header>
 <section aria-label="Atalhos do comprador" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
  {purchasePortals.comprador.links.slice(1).map(([label,href,description])=><Link key={href} href={href} className="erp-surface rounded-xl border p-5 transition hover:border-primary">
   <div className="flex items-center justify-between gap-3"><h2 className="text-sm font-bold">{label}</h2><ArrowRight size={16} className="shrink-0 text-primary" aria-hidden/></div>
   <p className="mt-2 text-xs leading-5 text-muted-foreground">{description}</p>
  </Link>)}
 </section>
 </main>}
const adminSections=[
 {id:"operacao",title:"Aprovações e exceções operacionais",description:"Conferir autorizações, vínculo e entregas. Apenas responsáveis autorizados.",links:[
  ...purchasePortals.operador.links,
  ...purchasePortals.gerencial.links.filter(([,href])=>["/compras/gerenciar","/compras/follow-up","/compras/despesas","/compras/liquidacao-acoes","/compras/consulta-siscom"].includes(href))
 ]},
 {id:"auditoria",title:"Motor de compras · auditoria e conferência",description:"Telas técnicas de apoio, fora da rotina do comprador. Os cálculos continuam ativos independentemente da abertura destas telas.",links:purchasePortals.gerencial.links.filter(([,href])=>!["/compras/gerenciar","/compras/follow-up","/compras/despesas","/compras/liquidacao-acoes","/compras/consulta-siscom"].includes(href))},
 {id:"parametros",title:"Parâmetros e fontes de dados",description:"Manter premissas, produção própria e entradas complementares.",links:purchasePortals.administracao.links}
] as const
function Administration({financialAccess}:{financialAccess:boolean}){return <main className="mx-auto max-w-[1240px] space-y-5 pb-12">
 <header className="erp-surface rounded-2xl p-6"><Link href={PURCHASE_ENTRY} className="inline-flex items-center gap-2 text-xs font-semibold text-primary"><ArrowLeft size={15}/> Voltar para Compras</Link><p className="mt-4 flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-muted-foreground"><ShieldCheck size={16}/> Acesso Master</p><h1 className="mt-2 text-3xl font-bold">Administração de compras</h1><p className="mt-2 text-sm text-muted-foreground">Área reservada para auditoria, parametrização e exceções. O portal operacional não exibe estas etapas do motor de cálculo.</p></header>
 {financialAccess&&<Link href={PURCHASE_MANAGEMENT} className="erp-surface flex items-center justify-between gap-3 rounded-xl border p-5 font-bold hover:border-primary"><span>Painel gerencial de compras</span><ArrowRight size={16} aria-hidden/></Link>}
 {adminSections.filter(section=>financialAccess||section.id==="operacao").map(section=><details key={section.id} id={section.id} open={section.id==="operacao"} className="erp-surface scroll-mt-6 rounded-xl border p-5"><summary className="cursor-pointer font-bold">{section.title}</summary><p className="mt-2 text-xs text-muted-foreground">{section.description}</p><div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{section.links.filter(([,href])=>financialAccess||href!=="/compras/despesas").map(([label,href,desc])=><Link key={href} href={href} className="rounded-xl border p-4 transition hover:border-primary"><div className="flex items-center justify-between gap-3"><h2 className="text-sm font-bold">{label}</h2><ArrowRight size={16} className="shrink-0"/></div><p className="mt-2 text-xs leading-5 text-muted-foreground">{desc}</p></Link>)}</div></details>)}
 <p className="text-xs text-muted-foreground">As permissões existentes do banco não foram alteradas. A organização das telas não concede acesso a novos perfis.</p>
 </main>}
type BuyerClient=NonNullable<Awaited<ReturnType<typeof createSupabaseServerClient>>>
async function BuyerSummary({supabase,now,start}:{supabase:BuyerClient;now:Date;start:string}){
 const signal=AbortSignal.timeout(15_000)
 try{
  const snapshot=await loadOtbSnapshot(supabase,{view:"buyer",signal,now})
  const ref=snapshot.automaticReference
  if(ref.state==="referencia_parcial")return <BuyerThreeMonths months={ref.result.months} start={start}/>
  const sourceDetail=snapshot.forecast.state==="indisponivel"?snapshot.forecast.reasons[0]:
   snapshot.subgroupPreview?.state==="indisponivel"?snapshot.subgroupPreview.reason:undefined
  const failed=snapshot.buyerSourceFailures.slice(0,3).map(f=>f.label)
  const notice=[ref.reason,sourceDetail!==ref.reason?sourceDetail:undefined,failed.length?("Consultas sem resposta válida: "+failed.join(", ")+"."):undefined].filter(Boolean).join(" ")
  console.warn("[compras/meu-painel] projeção indisponível",{base:snapshot.todayISO,reason:ref.reason,sourceDetail,sources:snapshot.buyerSourceFailures})
  return <BuyerThreeMonths months={[]} start={start} status="unavailable" notice={notice}/>
 }catch{
  const notice=signal.aborted?"A consulta levou mais de 15 segundos. Atualize o painel para tentar novamente.":"Não foi possível consultar as fontes de planejamento. Atualize o painel para tentar novamente."
  console.warn("[compras/meu-painel] consulta não concluída",{timeout:signal.aborted})
  return <BuyerThreeMonths months={[]} start={start} status="unavailable" notice={notice}/>
 }
}
async function BuyerCommitments({supabase,month}:{supabase:BuyerClient;month:string}){
 let total:number|null=null
 try{
  const r=await supabase.rpc("fn_gestao_pedido_interno_compromissos",{p_inicio:month,p_fim:month}).abortSignal(AbortSignal.timeout(8_000))
  const rows=Array.isArray(r.data)?r.data as {valor:number|string|null}[]:null
  if(!r.error&&rows&&rows.every(x=>x.valor!==null&&String(x.valor).trim()!==""&&Number.isFinite(Number(x.valor))&&Number(x.valor)>=0))total=rows.reduce((sum,x)=>sum+Number(x.valor),0)
 }catch{ /* Falha desta consulta não invalida a projeção da OTB. */ }
 return <section className="erp-surface rounded-xl p-4">
  <p className="text-xs text-muted-foreground">Compromissos internos ainda não vinculados · competência {month.slice(0,7)}</p>
  <p className="mt-2 text-xl font-bold">{total===null?"Indisponível":total.toLocaleString("pt-BR",{style:"currency",currency:"BRL"})}</p>
  <p className="mt-2 text-xs text-muted-foreground">Soma dos pedidos internos desta competência que ainda aguardam vínculo com o pedido correspondente no SISCOM.</p>
  {total===0&&<p className="mt-1 text-xs text-muted-foreground">R$ 0,00 indica que a consulta não encontrou valor nessa situação. Pode haver outros pedidos em aberto.</p>}
  <p className="mt-1 text-xs text-muted-foreground">Esse valor não é verba disponível nem autorização financeira.</p>
 </section>
}
