import { BRANCH_REQUESTS_PATH } from "@/domains/compras/domain/branch-requests"
import { MasterBuyerQueue } from "@/components/compras/buyer-workstation"
import { isPilotBuyer } from "@/domains/compras/domain/buyer-onboarding"
import { BuyerAutoRefresh } from "@/components/compras/buyer-auto-refresh"
import { BuyerMonthlyBalances } from "@/components/compras/buyer-monthly-balances"
import Link from "next/link"
import { unstable_cache } from "next/cache"
import { cache, Suspense } from "react"
import { connection } from "next/server"
import { notFound,redirect } from "next/navigation"
import { ArrowRight, ArrowLeft, ShieldCheck } from "lucide-react"
import { createSupabaseServerClient } from "@/lib/supabase/server"
import { ComprasLogin } from "@/components/compras/compras-auth"
import { PurchasePageLoading } from "@/components/compras/purchase-page-loading"
import { isPurchasePortal,purchasePortals,PURCHASE_ENTRY,PURCHASE_ADMIN,PURCHASE_MANAGEMENT } from "@/domains/compras/domain/purchase-portals"
import { loadOtbSnapshot,otbBuyingWindow } from "@/domains/compras/server/load-otb-snapshot"
import { PurchaseRefreshButton } from "@/components/compras/purchase-loading"
import { BuyerOrderProjection } from "@/components/compras/buyer-order-projection"
import { BuyerThreeMonths } from "@/components/compras/buyer-three-months"
import { hasPurchaseFinancialAccess } from "@/domains/compras/server/purchase-financial-access"

import { buyerPanelRevalidateSeconds,makeBuyerPanelReference,readBuyerPanelReference } from "@/domains/compras/server/buyer-panel-reference"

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
 if(authz){
  if(perfil==="comprador"){
   const {data:state,error:stateError}=await supabase.rpc("erp_acesso_estado")
   if(!stateError&&isPilotBuyer(state))return <BuyerOperations/>
  }
  return <p role="alert">Acesso restrito a usuários autorizados de Compras.</p>
 }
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
 <MasterBuyerQueue/>
 <header className="erp-surface rounded-2xl p-6">
  <Link href={PURCHASE_ADMIN} className="inline-flex items-center gap-2 text-xs font-semibold text-primary"><ArrowLeft size={15}/> Administração de compras</Link>
  <p className="mt-4 text-xs font-semibold uppercase tracking-widest text-primary">S&amp;OP e Diretoria</p>
  <h1 className="mt-2 text-3xl font-bold">Painel gerencial de compras</h1>
  <p className="mt-2 text-sm text-muted-foreground">Acompanhe a projeção para a rede e os pedidos internos que ainda aguardam vínculo no SISCOM.</p>
 </header>
 <div className="flex flex-wrap items-center justify-end gap-2">
  <Link href="/compras/otb" className="rounded-lg border px-3 py-2 text-sm text-primary">Conferir fontes na OTB</Link>
  <PurchaseRefreshButton label="Atualizar painel" className="inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-sm"/>
 </div>
 <Suspense fallback={null}><MasterBranchRequestsLink supabase={supabase}/></Suspense>
 <Suspense fallback={<BuyerMonthlyBalances start={purchaseStart} months={[]} loading/>}><BuyerBalances supabase={supabase} now={now} start={purchaseStart} userId={user.id}/></Suspense>
 <Suspense fallback={<BuyerThreeMonths months={[]} start={purchaseStart} status="loading"/>}><BuyerSummary supabase={supabase} now={now} start={purchaseStart} userId={user.id}/></Suspense>
 <Suspense fallback={<BuyerOrderProjection start={purchaseStart} loading/>}><BuyerCommitments supabase={supabase} month={purchaseStart}/></Suspense>
 </main>
}
async function MasterBranchRequestsLink({supabase}:{supabase:NonNullable<Awaited<ReturnType<typeof createSupabaseServerClient>>>}){
 const {data,error}=await supabase.rpc("compras_solicitacoes_contexto")
 if(error||data?.perfil!=="master")return null
 return <Link href={BRANCH_REQUESTS_PATH} className="erp-surface flex items-center justify-between gap-4 rounded-xl border p-5 transition hover:border-primary">
  <div><h2 className="font-bold">Solicitações das filiais</h2><p className="mt-1 text-sm text-muted-foreground">Acompanhe os produtos solicitados pelos gerentes de toda a rede.</p></div><ArrowRight size={18} aria-hidden/>
 </Link>
}
function BuyerOperations(){return <main className="mx-auto max-w-[1240px] space-y-5 pb-12">
 <header className="erp-surface rounded-2xl p-6">
  <p className="text-xs font-semibold uppercase tracking-widest text-primary">Planejamento e operação</p>
  <h1 className="mt-2 text-3xl font-bold">Meu painel</h1>
  <p className="mt-2 text-sm text-muted-foreground">Consulte a reposição, monte pedidos e acompanhe as entregas.</p>
 </header>
 <Link href={BRANCH_REQUESTS_PATH} className="erp-surface flex items-center justify-between gap-4 rounded-xl border p-5 transition hover:border-primary"><div><h2 className="font-bold">Solicitações das filiais</h2><p className="mt-1 text-sm text-muted-foreground">Veja os produtos pedidos pelos gerentes e acompanhe o atendimento.</p></div><ArrowRight size={18} aria-hidden/></Link>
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
 <MasterBuyerQueue/>
 {adminSections.filter(section=>financialAccess||section.id==="operacao").map(section=><details key={section.id} id={section.id} open={section.id==="operacao"} className="erp-surface scroll-mt-6 rounded-xl border p-5"><summary className="cursor-pointer font-bold">{section.title}</summary><p className="mt-2 text-xs text-muted-foreground">{section.description}</p><div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{section.links.filter(([,href])=>financialAccess||href!=="/compras/despesas").map(([label,href,desc])=><Link key={href} href={href} className="rounded-xl border p-4 transition hover:border-primary"><div className="flex items-center justify-between gap-3"><h2 className="text-sm font-bold">{label}</h2><ArrowRight size={16} className="shrink-0"/></div><p className="mt-2 text-xs leading-5 text-muted-foreground">{desc}</p></Link>)}</div></details>)}
 <p className="text-xs text-muted-foreground">As permissões existentes do banco não foram alteradas. A organização das telas não concede acesso a novos perfis.</p>
 </main>}
type BuyerClient=NonNullable<Awaited<ReturnType<typeof createSupabaseServerClient>>>
async function calculateBuyerReference(supabase:BuyerClient,start:string){
 const now=new Date()
 const signal=AbortSignal.timeout(15_000)
 const started=performance.now()
 const reads=new Map<string,{start:number;end?:number}>()
 const onRead=(source:string,state:"start"|"finish")=>{
  if(state==="start"){reads.set(source,{start:performance.now()});return}
  const read=reads.get(source)
  if(read)read.end=performance.now()
 }
 const timings=()=>[...reads].map(([source,read])=>({
  source,ms:Math.round((read.end??performance.now())-read.start),pending:read.end===undefined,
 })).filter(read=>read.pending||read.ms>=500).sort((a,b)=>b.ms-a.ms)
 try{
  const snapshot=await loadOtbSnapshot(supabase,{view:"buyer",signal,now,onRead})
  const ref=snapshot.automaticReference
  if(ref.state==="referencia_parcial"){
   const result=makeBuyerPanelReference(start,ref.result.months)
   console.info("[compras/meu-painel] consulta concluída",{ms:Math.round(performance.now()-started)})
   return result
  }
  const sourceDetail=snapshot.forecast.state==="indisponivel"?snapshot.forecast.reasons[0]:
   snapshot.subgroupPreview?.state==="indisponivel"?snapshot.subgroupPreview.reason:undefined
  const failed=snapshot.buyerSourceFailures.slice(0,3).map(f=>f.label)
  const notice=[ref.reason,sourceDetail!==ref.reason?sourceDetail:undefined,failed.length?("Consultas sem resposta válida: "+failed.join(", ")+"."):undefined].filter(Boolean).join(" ")
  console.warn("[compras/meu-painel] projeção indisponível",{base:snapshot.todayISO,reason:ref.reason,sourceDetail,sources:snapshot.buyerSourceFailures,timings:timings()})
  throw new BuyerReferenceUnavailable(notice)
 }catch(error){
  if(error instanceof BuyerReferenceUnavailable)throw error
  const notice=signal.aborted?"A consulta levou mais de 15 segundos.":"Não foi possível consultar as fontes de planejamento."
  console.warn("[compras/meu-painel] consulta não concluída",{timeout:signal.aborted,ms:Math.round(performance.now()-started),timings:timings()})
  throw new BuyerReferenceUnavailable(notice)
 }
}
class BuyerReferenceUnavailable extends Error {}

type BuyerReferenceProps={supabase:BuyerClient;now:Date;start:string;userId:string}
const loadBuyerReference=cache(async (supabase:BuyerClient,now:Date,start:string,userId:string)=>{
 // The verified Master/management gates above run for every request. Keep
 // results isolated by authenticated user, environment and projection horizon.
 // Throw on refresh failure: Next keeps the previous successful cache entry.
 const read=unstable_cache(()=>calculateBuyerReference(supabase,start),
  ["compras-otb-ultima-projecao-v1",process.env.VERCEL_ENV??"local",userId,start],
  {revalidate:buyerPanelRevalidateSeconds})
 try{
  const entry=readBuyerPanelReference(await read(),start)
  if(!entry)return {months:[],notice:"O último cálculo válido tem mais de 48 horas e não é exibido."}
  const isPrevious=now.getTime()-Date.parse(entry.calculatedAt)>=buyerPanelRevalidateSeconds*1000
  return {months:entry.months,calculatedAt:entry.calculatedAt,isPrevious}
 }catch(error){
  return {months:[],notice:error instanceof BuyerReferenceUnavailable?error.message:"Não foi possível consultar a OTB agora."}
 }
})
async function BuyerSummary({supabase,now,start,userId}:BuyerReferenceProps){
 const {months,notice,calculatedAt,isPrevious}=await loadBuyerReference(supabase,now,start,userId)
 return <BuyerThreeMonths months={months} start={start} status={notice?"unavailable":"ready"} notice={notice} freshness={calculatedAt?{calculatedAt,isPrevious}:undefined}/>
}
const loadBuyerProjection=cache(async (supabase:BuyerClient,month:string)=>{
 try{
  const {data,error}=await supabase.rpc("fn_compras_evidencia_vencimentos",{p_inicio:month}).abortSignal(AbortSignal.timeout(8_000))
  return error?null:data
 }catch{return null}
})
async function BuyerBalances({supabase,now,start,userId}:BuyerReferenceProps){
 const [{months,calculatedAt,isPrevious},projection]=await Promise.all([loadBuyerReference(supabase,now,start,userId),loadBuyerProjection(supabase,start)])
 return <div>
  <BuyerMonthlyBalances start={start} months={months} projection={projection} freshness={calculatedAt?{calculatedAt,isPrevious}:undefined}/>
  <BuyerAutoRefresh key={start} needed={!calculatedAt||Boolean(isPrevious)||projection===null}/>
 </div>
}
async function BuyerCommitments({supabase,month}:{supabase:BuyerClient;month:string}){
 return <BuyerOrderProjection start={month} data={await loadBuyerProjection(supabase,month)}/>
}
