"use client"

import * as React from "react"
import { usePathname } from "next/navigation"
import Link from "next/link"
import { ComprasSair } from "@/components/compras/compras-auth"
import { isBuyerPreviewPath,purchasePortals } from "@/domains/compras/domain/purchase-portals"
import { Sidebar, MobileBackdrop } from "@/components/nav/sidebar"
import { Header } from "@/components/nav/header"
import { cn } from "@/lib/utils"

export interface ShellLayoutProps {
  children: React.ReactNode
  className?: string
  allowUserAdmin?: boolean
}

export function ShellLayout({ children, className, allowUserAdmin = false }: ShellLayoutProps) {
  const pathname = usePathname()
  const [mobileOpen, setMobileOpen] = React.useState(false)

  const onToggleMobile = React.useCallback(() => {
    setMobileOpen((prev) => !prev)
  }, [])

  // A entrada de pedidos é um espaço operacional sem menu global ou atalhos.
  // Isto não altera a autorização do usuário para outras rotas.
  if (pathname === "/compras/novo-pedido" || pathname === "/compras/novo-pedido/") {
    return <div className="min-h-screen bg-background erp-workspace px-4 py-6 sm:px-6 lg:px-9 lg:py-8">{children}</div>
  }
  if(isBuyerPreviewPath(pathname)){
    return <div className="erp-workspace min-h-screen bg-background">
      <header className="sticky top-0 z-30 border-b bg-background px-4 py-3 sm:px-7"><div className="mx-auto flex max-w-[1240px] flex-wrap items-center justify-between gap-3"><div><p className="text-xs text-muted-foreground">Só Sal · Prévia Master</p><p className="font-bold">Comprador</p></div><ComprasSair/></div><nav aria-label="Portal do comprador" className="mx-auto mt-3 flex max-w-[1240px] gap-2 overflow-x-auto">{purchasePortals.comprador.links.map(([label,href])=><Link key={href} href={href} aria-current={pathname===href?"page":undefined} className={cn("shrink-0 rounded-lg px-3 py-2 text-xs font-semibold",pathname===href?"bg-primary text-primary-foreground":"hover:bg-muted")}>{label}</Link>)}</nav></header>
      <div className="px-4 py-6 sm:px-7">{children}</div>
    </div>
  }
  return (
    <div className={cn("relative h-screen bg-background", className)}>
      <MobileBackdrop open={mobileOpen} onToggle={onToggleMobile} />
      <Sidebar open={mobileOpen} onToggle={onToggleMobile} allowUserAdmin={allowUserAdmin} />

      <main
        className={cn(
          "erp-workspace flex flex-col h-full min-w-0 overflow-hidden lg:ml-64",
          className,
        )}
      >
        <Header mobileOpen={mobileOpen} onToggleMobile={onToggleMobile} />
        <div className="flex-1 overflow-y-auto px-4 py-6 sm:px-6 lg:px-9 lg:py-8">
          {children}
        </div>
      </main>
    </div>
  )
}
