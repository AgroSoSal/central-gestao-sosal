import Link from "next/link"
import { Suspense } from "react"
import { connection } from "next/server"
import { notFound,redirect } from "next/navigation"
import { ArrowRight, ArrowLeft, ShieldCheck } from "lucide-react"
import { createSupabaseServerClient } from "@/lib/supabase/server"
import { ComprasLogin } from "@/components/compras/compras-auth"
import { PurchasePageLoading } from "@/components/compras/purchase-page-loading"
import { isPurchasePortal,purchasePortals,PURCHASE_ENTRY,PURCHASE_ADMIN } from "@/domains/compras/domain/purchase-portals"
import { loadOtbSnapshot,otbBuyingWindow } from "@/domains/compras/server/load-otb-snapshot"
import { PurchaseRefreshButton } from "@/components/compras/purchase-loading"
import { BuyerThreeMonths } from "@/components/compras/buyer-three-months"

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
 if(perfil==="operador"||perfil==="gerencial")redirect(PURCHASE_ADMIN+(perfil==="operador"?"#operacao":"#auditoria"))
 if(perfil==="administracao")return <Administration/>
 const now=new Date(),{purchaseStart}=otbBuyingWindow(now)
 return <main className="mx-auto max-w-[1240px] space-y-5 pb-12">
 <header className="erp-surface rounded-2xl p-6"><p className="text-xs font-semibold uppercase tracking-widest text-primary">Planejamento e operação</p><h1 className="mt-2 text-3xl font-bold">Meu painel</h1><p className="mt-2 text-sm text-muted-foreground">Acompanhe a verba calculada e utilize os comandos acima para planejar, registrar e consultar compras.</p><p className="mt-3 text-xs text-muted-foreground">Acesso Master · rede consolidada. As aprovações financeiras automáticas permanecem em simulação.</p></header>
 <div className="flex flex-wrap items-center justify-end gap-2">
  <Link href="/compras/otb" className="rounded-lg border px-3 py-2 text-sm text-primary">Conferir fontes na OTB</Link>
  <PurchaseRefreshButton label="Atualizar painel" className="inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-sm"/>
 </div>
 <Suspense fallback={<BuyerThreeMonths months={[]} start={purchaseStart} status="loading"/>}><BuyerSummary supabase={supabase} now={now} start={purchaseStart}/></Suspense>
 <Suspense fallback={<p role="status" className="erp-surface rounded-xl p-4 text-sm text-muted-foreground">Consultando compromissos internos…</p>}><BuyerCommitments supabase={supabase} month={purchaseStart}/></Suspense>
 </main>
}
const adminSections=[
 {id:"operacao",title:"Aprovações e exceções operacionais",description:"Conferir autorizações, vínculo e entregas. Apenas responsáveis autorizados.",links:[
  ...purchasePortals.operador.links,
  ...purchasePortals.gerencial.links.filter(([,href])=>["/compras/gerenciar","/compras/follow-up","/compras/despesas","/compras/liquidacao-acoes","/compras/consulta-siscom"].includes(href))
 ]},
 {id:"auditoria",title:"Motor de compras · auditoria e conferência",description:"Telas técnicas de apoio, fora da rotina do comprador. Os cálculos continuam ativos independentemente da abertura destas telas.",links:purchasePortals.gerencial.links.filter(([,href])=>!["/compras/gerenciar","/compras/follow-up","/compras/despesas","/compras/liquidacao-acoes","/compras/consulta-siscom"].includes(href))},
 {id:"parametros",title:"Parâmetros e fontes de dados",description:"Manter premissas, produção própria e entradas complementares.",links:purchasePortals.administracao.links}
] as const
function Administration(){return <main className="mx-auto max-w-[1240px] space-y-5 pb-12">
 <header className="erp-surface rounded-2xl p-6"><Link href={PURCHASE_ENTRY} className="inline-flex items-center gap-2 text-xs font-semibold text-primary"><ArrowLeft size={15}/> Portal do comprador</Link><p className="mt-4 flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-muted-foreground"><ShieldCheck size={16}/> Acesso Master</p><h1 className="mt-2 text-3xl font-bold">Administração de compras</h1><p className="mt-2 text-sm text-muted-foreground">Área reservada para auditoria, parametrização e exceções. O portal operacional não exibe estas etapas do motor de cálculo.</p></header>
 {adminSections.map(section=><details key={section.id} id={section.id} open={section.id==="operacao"} className="erp-surface scroll-mt-6 rounded-xl border p-5"><summary className="cursor-pointer font-bold">{section.title}</summary><p className="mt-2 text-xs text-muted-foreground">{section.description}</p><div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{section.links.map(([label,href,desc])=><Link key={href} href={href} className="rounded-xl border p-4 transition hover:border-primary"><div className="flex items-center justify-between gap-3"><h2 className="text-sm font-bold">{label}</h2><ArrowRight size={16} className="shrink-0"/></div><p className="mt-2 text-xs leading-5 text-muted-foreground">{desc}</p></Link>)}</div></details>)}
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
  <p className="mt-2 text-xs text-muted-foreground">Valores separados para não presumir um saldo financeiro aprovado.</p>
 </section>
}
