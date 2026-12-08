import Link from "next/link"
import {ArrowRight,BarChart,Building,CreditCard,Package,Settings,ShoppingCart,Store} from "lucide-react"
import {MODULE_SECTORS,sectorModules,moduleHref} from "@/domains/shared/modules"
const icons={ShoppingCart,Package,CreditCard,Store,BarChart,Building,Settings}
export default function Home(){
 return <main className="mx-auto max-w-[1180px] space-y-6 py-3 sm:py-7">
 <header className="border-b border-border pb-5"><p className="text-xs font-semibold uppercase tracking-widest text-primary">Central de Gestão Só Sal</p><h1 className="mt-2 text-3xl font-bold tracking-tight">Áreas de trabalho</h1><p className="mt-2 text-sm text-muted-foreground">Selecione o setor e acesse as ferramentas da sua rotina.</p></header>
 <section aria-label="Setores da empresa" className="grid gap-4 sm:grid-cols-2">{MODULE_SECTORS.map(sector=>{
 const Icon=icons[sector.icon],modules=sectorModules(sector.modules)
 return <section key={sector.id} className="erp-surface overflow-hidden rounded-2xl border border-border">
 <div className="flex items-start gap-3 border-b border-border bg-muted/30 p-5"><span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary"><Icon size={22}/></span><div><h2 className="font-bold">{sector.title}</h2><p className="mt-1 text-xs text-muted-foreground">{sector.description}</p></div></div>
 <div className="divide-y divide-border px-5">{modules.map(m=><Link key={m.id} href={moduleHref(m)} className="group flex min-h-12 items-center justify-between gap-3 py-3 text-sm font-medium hover:text-primary focus-visible:outline-2 focus-visible:outline-primary">{m.label}<ArrowRight size={16} className="text-muted-foreground transition-transform group-hover:translate-x-1"/></Link>)}</div>
 </section>})}</section>
 <p className="text-xs text-muted-foreground">As ferramentas de administração e permissões ficam no menu lateral, separadas da operação.</p>
 </main>
}
