"use client"

import { SosalGestaoLogo } from "@/components/shared/sosal-gestao-logo"
import Link from "next/link"
import { usePathname } from "next/navigation"
import {Home,ShoppingCart,X} from "lucide-react"
import {cn} from "@/lib/utils"
import {PURCHASE_ENTRY} from "@/domains/compras/domain/purchase-portals"
import {ComprasSair} from "@/components/compras/compras-auth"

export interface SidebarProps {
  open?: boolean
  onToggle?: () => void
  allowUserAdmin?: boolean
  isHome?: boolean
}

export function Sidebar({open=false,onToggle,isHome=false}:SidebarProps){
  const pathname=usePathname()
  const isMobileOpen=open
  const close=()=>{if(open)onToggle?.()}
  const navClass=(active:boolean)=>cn("flex items-center gap-2 rounded-lg px-3 py-2.5 text-[13px] font-medium transition-colors",active?"bg-primary/10 text-primary font-semibold":"text-muted-foreground hover:bg-accent hover:text-foreground")

  return (
    <aside
      className={cn(
        "fixed left-0 top-0 z-30 h-screen border-r border-[#203047] bg-[#09111e] shadow-[20px_0_70px_-45px_rgba(0,0,0,.9)] transition-transform duration-300",
        isMobileOpen ? "translate-x-0 lg:translate-x-0" : "-translate-x-full lg:translate-x-0",
        "w-56 lg:w-48",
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
          <Link href="/" onClick={open?onToggle:undefined} className="flex min-w-0 flex-1 items-center rounded-lg focus-visible:outline-2 focus-visible:outline-primary" aria-label="Página inicial do Só Sal Gestão">
            <SosalGestaoLogo className="w-full max-w-40"/>
          </Link>
        </div>

        <div className="flex-1 overflow-y-auto px-3 py-5">
          <nav aria-label="Navegação por setor" className="space-y-1">
            <Link href="/" onClick={close} aria-current={pathname==="/"? "page":undefined} className={navClass(pathname==="/")}><Home size={17}/> Início</Link>
            <Link href={PURCHASE_ENTRY} onClick={close} aria-current={pathname.startsWith("/compras")?"page":undefined} className={cn(navClass(pathname.startsWith("/compras")),"font-semibold")}><ShoppingCart size={17}/> Compras</Link>
          </nav>
        </div>

        {isHome&&<div className="hidden border-t border-border p-4 lg:block"><ComprasSair/></div>}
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
