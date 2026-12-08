"use client"

import * as React from "react"
import { usePathname } from "next/navigation"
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
