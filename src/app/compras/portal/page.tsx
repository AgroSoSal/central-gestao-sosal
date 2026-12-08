import Link from "next/link"
import { Suspense } from "react"
import { connection } from "next/server"
import { ArrowRight, ShoppingCart, ClipboardList, ChartNoAxesCombined, Settings } from "lucide-react"
import { createSupabaseServerClient } from "@/lib/supabase/server"
import { ComprasLogin } from "@/components/compras/compras-auth"
import { LoadingState } from "@/components/shared/mascot-loader"
import { purchasePortals, type PurchasePortal } from "@/domains/compras/domain/purchase-portals"

const icons={comprador:ShoppingCart,operador:ClipboardList,gerencial:ChartNoAxesCombined,administracao:Settings}
export default function Page(){return <Suspense fallback={<LoadingState label="Carregando áreas de compras..."/>}><Content/></Suspense>}
async function Content(){
 await connection()
 const supabase=await createSupabaseServerClient()
 if(!supabase)return <ComprasLogin configured={false}/>
 const {data:{user},error}=await supabase.auth.getUser()
 if(error||!user)return <ComprasLogin configured/>
 const {error:authz}=await supabase.rpc("fn_listar_decisoes_compra",{p_chaves:[]})
 if(authz)return <p role="alert">Acesso restrito ao Master ativo.</p>
 return <main className="mx-auto max-w-5xl space-y-6 pb-12">
 <header className="erp-surface rounded-2xl p-6 sm:p-8"><p className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">Só Sal · Compras</p><h1 className="mt-2 text-3xl font-bold">Qual é a sua atividade?</h1><p className="mt-2 text-sm text-muted-foreground">Escolha um ambiente de trabalho. Esta visão é exclusiva do Master; a concessão de perfis individuais ainda não está liberada.</p></header>
 <section className="grid gap-4 sm:grid-cols-2">{(Object.keys(purchasePortals) as PurchasePortal[]).map(key=>{const p=purchasePortals[key],Icon=icons[key];return <Link key={key} href={"/compras/portal/"+key} className="erp-surface flex items-start gap-4 rounded-2xl border p-6 transition hover:border-primary"><div className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary"><Icon size={22}/></div><div className="flex-1"><h2 className="text-lg font-bold">{p.title}</h2><p className="mt-2 text-sm text-muted-foreground">{p.description}</p></div><ArrowRight size={18}/></Link>})}</section>
 <p className="text-xs text-muted-foreground">As fórmulas e os registros existentes continuam nas fontes oficiais. A escolha de ambiente não concede nem altera permissões.</p>
 </main>
}
