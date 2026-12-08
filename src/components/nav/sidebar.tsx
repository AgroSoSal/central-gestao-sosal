"use client"

import * as React from "react"
import Image from "next/image"
import Link from "next/link"
import { usePathname } from "next/navigation"
import {
  ShoppingCart,
  Package,
  CreditCard,
  Store,
  BarChart,
  Building,
  Settings,
  UsersRound,
  X,
  ChevronDown,
  Home,
} from "lucide-react"
import { cn } from "@/lib/utils"
import { MODULE_SECTORS,sectorModules,moduleHref,activeModule } from "@/domains/shared/modules"

import { PURCHASE_ADMIN } from "@/domains/compras/domain/purchase-portals"

const Icons: Record<string, React.ElementType> = {
  ShoppingCart,
  Package,
  CreditCard,
  Store,
  BarChart,
  Building,
  Settings,
}

export interface SidebarProps {
  open?: boolean
  onToggle?: () => void
  allowUserAdmin?: boolean
}

export function Sidebar({ open = false, onToggle, allowUserAdmin = false }: SidebarProps) {
  const pathname = usePathname()
  const isMobileOpen = open
  const current=activeModule(pathname)
  const adminActive=pathname===PURCHASE_ADMIN||pathname.startsWith("/metas-remuneracao/acessos")
  const activeSector=adminActive?"admin":MODULE_SECTORS.find(s=>current&&s.modules.some(id=>id===current.id))?.id??null
  const [selection,setSelection]=React.useState<{path:string;sector:string|null}>({path:pathname,sector:activeSector})
  const expanded=selection.path===pathname?selection.sector:activeSector
  const toggle=(id:string)=>setSelection({path:pathname,sector:expanded===id?null:id})
  const close=()=>{if(open)onToggle?.()}
  const navClass=(active:boolean)=>cn("flex items-center gap-2 rounded-lg px-3 py-2.5 text-[13px] font-medium transition-colors",active?"bg-primary/10 text-primary font-semibold":"text-muted-foreground hover:bg-accent hover:text-foreground")

  return (
    <aside
      className={cn(
        "fixed left-0 top-0 z-30 h-screen border-r border-[#203047] bg-[#09111e] shadow-[20px_0_70px_-45px_rgba(0,0,0,.9)] transition-transform duration-300",
        isMobileOpen ? "translate-x-0 lg:translate-x-0" : "-translate-x-full lg:translate-x-0",
        "w-64 lg:w-64",
      )}
      aria-label="Menu principal de navegação"
    >
      <div className="flex h-full flex-col">
        <div className="flex items-center gap-3 h-[86px] px-5 border-b border-[#1e3049]">
          <button
            onClick={onToggle}
            className="-mr-2 lg:hidden p-1 rounded-md text-muted-foreground hover:bg-accent"
            aria-label="Fechar menu"
            aria-expanded={isMobileOpen}
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
          <Link href="/" onClick={open ? onToggle : undefined} className="group flex flex-1 items-center gap-3 rounded-lg focus-visible:outline-2 focus-visible:outline-cyan-300" aria-label="Página inicial da Central de Gestão Só Sal">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-white p-1 shadow-[0_0_24px_-7px_rgba(34,211,238,.45)] transition-transform duration-300 group-hover:rotate-[-4deg] group-hover:scale-105">
              <Image src="/brand/sosal-logo.png" alt="Só Sal Produtos Agropecuários" width={200} height={200} className="h-full w-full object-contain" />
            </div>
            <div>
              <span className="block text-[17px] font-bold tracking-tight text-white">Só Sal</span>
              <span className="block text-[9px] font-bold uppercase tracking-[.18em] text-cyan-400/80">Central de Gestão</span>
            </div>
          </Link>
        </div>

        <div className="flex-1 overflow-y-auto px-3 py-5">
          <nav aria-label="Navegação por setor" className="space-y-1">
            <Link href="/" onClick={close} aria-current={pathname==="/"? "page":undefined} className={navClass(pathname==="/")}><Home size={17}/> Início</Link>
            <p className="px-3 pb-2 pt-5 text-[10px] font-bold uppercase tracking-widest text-muted-foreground">Setores</p>
            {MODULE_SECTORS.map(sector=>{
              const Icon=Icons[sector.icon]??Settings,isOpen=expanded===sector.id
              return <div key={sector.id}><button type="button" aria-expanded={isOpen} onClick={()=>toggle(sector.id)} className={cn(navClass(activeSector===sector.id),"w-full text-left")}><Icon size={17} className="shrink-0"/><span className="flex-1">{sector.title}</span><ChevronDown size={15} className={cn("shrink-0 transition-transform",isOpen&&"rotate-180")}/></button>
              {isOpen&&<div className="ml-5 mt-1 space-y-0.5 border-l border-border pl-2">{sectorModules(sector.modules).map(m=><Link key={m.id} href={moduleHref(m)} onClick={close} aria-current={!adminActive&&current?.id===m.id?"page":undefined} className={navClass(!adminActive&&current?.id===m.id)}>{m.label}</Link>)}</div>}</div>
            })}
            <div className="mt-5 border-t border-border pt-3">
            <button type="button" aria-expanded={expanded==="admin"} onClick={()=>toggle("admin")} className={cn(navClass(adminActive),"w-full text-left")}><Settings size={17}/><span className="flex-1">Administração</span><ChevronDown size={15} className={cn("transition-transform",expanded==="admin"&&"rotate-180")}/></button>
            {expanded==="admin"&&<div className="ml-5 mt-1 space-y-1 border-l border-border pl-2"><Link href={PURCHASE_ADMIN} onClick={close} className={navClass(pathname===PURCHASE_ADMIN)}>Administração de compras</Link>{allowUserAdmin&&<Link href="/metas-remuneracao/acessos" onClick={close} className={navClass(pathname.startsWith("/metas-remuneracao/acessos"))}><UsersRound size={15}/> Usuários e permissões</Link>}</div>}
            </div>
          </nav>
        </div>

        <div className="border-t border-[#1e3049] p-5">
          <div className="rounded-xl border border-[#243750] bg-[#111d2e] px-4 py-3">
            <p className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-[.15em] text-slate-400"><span className="h-1.5 w-1.5 rounded-full bg-cyan-400" /> Plataforma</p>
            <p className="mt-1.5 text-xs font-semibold text-slate-200">Ambiente corporativo</p>
          </div>
        </div>
      </div>
    </aside>
  )
}

export function MobileBackdrop({ open, onToggle }: { open: boolean; onToggle: () => void }) {
  if (!open) return null
  return (
    <div
      className="fixed inset-0 z-20 bg-black/70 lg:hidden backdrop-blur-sm"
      onClick={onToggle}
      aria-hidden="true"
    />
  )
}
