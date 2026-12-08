import Link from "next/link"
import { Suspense } from "react"
import { connection } from "next/server"
import { notFound } from "next/navigation"
import { ArrowRight, ArrowLeft } from "lucide-react"
import { createSupabaseServerClient } from "@/lib/supabase/server"
import { ComprasLogin } from "@/components/compras/compras-auth"
import { LoadingState } from "@/components/shared/mascot-loader"
import { isPurchasePortal,purchasePortals } from "@/domains/compras/domain/purchase-portals"
import { loadOtbSnapshot } from "@/domains/compras/server/load-otb-snapshot"
import { OtbBuyer238Panel } from "@/components/compras/otb-buyer-238-panel"

export default function Page({params}:{params:Promise<{perfil:string}>}){
 return <Suspense fallback={<LoadingState label="Carregando ambiente de trabalho..."/>}><Content params={params}/></Suspense>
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
 const p=purchasePortals[perfil]
 return <main className="mx-auto max-w-[1240px] space-y-5 pb-12">
 <header className="erp-surface rounded-2xl p-6"><Link href="/compras/portal" className="inline-flex items-center gap-2 text-xs font-medium text-muted-foreground"><ArrowLeft size={14}/> Trocar ambiente (Master)</Link><h1 className="mt-4 text-3xl font-bold">{p.title}</h1><p className="mt-2 text-sm text-muted-foreground">{p.description}</p><p className="mt-3 text-xs text-muted-foreground">Prévia administrativa · escopo da rede · não concede acesso a novos perfis.</p></header>
 {perfil==="comprador"&&<Suspense fallback={<LoadingState label="Calculando referência da verba..."/>}><BuyerSummary/></Suspense>}
 <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{p.links.filter(([,href])=>href!=="/compras/portal/comprador").map(([label,href,desc])=><Link key={href} href={href} className="erp-surface rounded-xl border p-5 transition hover:border-primary"><div className="flex items-center justify-between gap-3"><h2 className="font-bold">{label}</h2><ArrowRight size={17}/></div><p className="mt-2 text-xs leading-5 text-muted-foreground">{desc}</p></Link>)}</section>
 </main>
}
async function BuyerSummary(){
 const supabase=await createSupabaseServerClient()
 if(!supabase)return null
 try{
  const snapshot=await loadOtbSnapshot(supabase)
  const ref=snapshot.automaticReference
  if(ref.state!=="referencia_parcial")return <p role="status" className="erp-surface rounded-xl p-5">Verba indicativa indisponível. Solicite conferência ao S&OP.</p>
  const month=ref.result.months[0]
  if(!month)return <p role="status">Competência de compra indisponível.</p>
  const r=await supabase.rpc("fn_gestao_pedido_interno_compromissos",{p_inicio:month.month,p_fim:month.month})
  const rows=Array.isArray(r.data)?r.data as {valor:number|string}[]:null
  const total=!r.error&&rows&&rows.every(x=>Number.isFinite(Number(x.valor))&&Number(x.valor)>=0)?rows.reduce((sum,x)=>sum+Number(x.valor),0):null
  return <><OtbBuyer238Panel month={month} simulated compact/><section className="erp-surface rounded-xl p-4"><p className="text-xs text-muted-foreground">Compromissos internos ainda não vinculados · competência {month.month.slice(0,7)}</p><p className="mt-2 text-xl font-bold">{total===null?"Indisponível":total.toLocaleString("pt-BR",{style:"currency",currency:"BRL"})}</p><p className="mt-2 text-xs text-muted-foreground">Valores separados para não presumir um saldo financeiro aprovado.</p></section></>
 }catch{return <p role="status" className="erp-surface rounded-xl p-5">Não foi possível calcular a referência da verba.</p>}
}
