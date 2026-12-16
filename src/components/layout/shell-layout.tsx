"use client"

import * as React from "react"
import { usePathname } from "next/navigation"
import Link from "next/link"
import { SosalGestaoLogo } from "@/components/shared/sosal-gestao-logo"
import { LayoutDashboard, ClipboardCheck, MessageSquareText, ShoppingCart, FileText, Truck, Plus, ArrowLeftRight, Settings, Home, ListChecks, UserRoundPlus } from "lucide-react"
import { BRANCH_REQUESTS_PATH } from "@/domains/compras/domain/branch-requests"
import { ComprasSair } from "@/components/compras/compras-auth"
import { getPurchaseCommandLinks,isBuyerPreviewPath,PURCHASE_ADMIN,PURCHASE_ENTRY,PURCHASE_MANAGEMENT,PURCHASE_REVIEW_QUEUE } from "@/domains/compras/domain/purchase-portals"
import { isMobilePurchaseMainLink } from "@/domains/compras/domain/purchase-mobile-navigation"
import { isCommercialReviewPath } from "@/domains/compras/domain/commercial-review"
import { Sidebar } from "@/components/nav/sidebar"
import { Header } from "@/components/nav/header"
import {PurchaseLinkStatus} from "@/components/compras/purchase-loading"
import {OPERATIONAL_USER_ENROLLMENT_PATH} from "@/domains/shared/operational-user-enrollment"
import { cn } from "@/lib/utils"

const buyerCommandIcons:Record<string,typeof LayoutDashboard> = {
  "/compras/portal/comprador":LayoutDashboard,
  "/compras/comprador/necessidades":ClipboardCheck,
  [BRANCH_REQUESTS_PATH]:MessageSquareText,
  "/compras/comprador/transferencias":ArrowLeftRight,
  "/compras/novo-pedido":ShoppingCart,
  "/compras/comprador/pedidos":FileText,
  "/compras/comprador/entregas":Truck,
  [PURCHASE_REVIEW_QUEUE]:ListChecks,
}

export interface ShellLayoutProps {
  children: React.ReactNode
  className?: string
  allowUserAdmin?: boolean
  purchaseManagement?: boolean
  purchaseOnly?: boolean
  purchaseReview?: boolean
  allowOperationalEnrollment?: boolean
}

export function ShellLayout({ children, className, allowUserAdmin = false, purchaseManagement = false, purchaseOnly = false, purchaseReview = false, allowOperationalEnrollment = false }: ShellLayoutProps) {
  const pathname = usePathname()
  const isHome = pathname === "/"
  const [mobileOpen, setMobileOpen] = React.useState(false)
  const [expandedCommands,setExpandedCommands] = React.useState<string | null>(null)
  const purchaseCommandsOpen=expandedCommands===pathname
  const purchaseCommandsId=React.useId()

  const onToggleMobile = React.useCallback(() => {
    setMobileOpen((prev) => !prev)
  }, [])

  const reviewAccess=purchaseReview&&!purchaseOnly
  if(purchaseOnly || isBuyerPreviewPath(pathname) || (purchaseManagement && pathname===PURCHASE_MANAGEMENT) || (reviewAccess && isCommercialReviewPath(pathname))){
    return <div className={cn("erp-workspace mobile-compras-shell min-h-screen bg-background",pathname==="/compras/novo-pedido"&&"novo-pedido-shell")}>
      <header className={cn("mobile-compras-header border-b border-border bg-background/95 shadow-sm backdrop-blur-xl",
        pathname !== "/compras/novo-pedido" && "sticky top-0 z-30")}>
        <div className="mx-auto max-w-[1440px] px-4 sm:px-7">
          <div className="mobile-compras-brandbar flex min-h-[65px] items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3 sm:gap-4">
              <SosalGestaoLogo className="w-24 rounded-md sm:w-32"/>
              <div className="mobile-compras-title border-l border-border pl-3 sm:pl-4">
                <p className="text-[10px] font-semibold uppercase tracking-[.15em] text-muted-foreground">{purchaseOnly ? "Compras · Comprador" : reviewAccess ? "Compras · Acesso Master" : "Compras · Operação"}</p>
                <p className="text-base font-bold tracking-tight text-foreground">Portal de Compras</p>
              </div>
            </div>
            <div className="mobile-compras-account flex flex-wrap items-center justify-end gap-2">{!purchaseOnly&&<><Link href="/" title="Voltar à Central de Gestão" className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold text-muted-foreground hover:text-foreground"><Home size={15}/> Central</Link><Link href={PURCHASE_ADMIN} title="Administração de compras · Master" className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold text-muted-foreground hover:text-foreground"><Settings size={15}/> Administração</Link>{allowOperationalEnrollment&&<Link href={OPERATIONAL_USER_ENROLLMENT_PATH} className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold text-primary"><UserRoundPlus size={15}/> Cadastrar usuário</Link>}</>}<ComprasSair/></div>
          </div>
          <div className="mobile-compras-controls border-t border-border/70 pb-3 pt-2.5">
            <nav id={purchaseCommandsId} aria-label="Comandos de compras" data-expanded={purchaseCommandsOpen} className="flex min-w-0 flex-wrap gap-1 rounded-xl border border-border bg-muted/40 p-1.5 shadow-sm sm:gap-2">
              {getPurchaseCommandLinks({reviewAccess,purchaseOnly}).map(([label,href,description])=>{
                const Icon=buyerCommandIcons[href] ?? FileText
                const destination=href===PURCHASE_ENTRY && purchaseManagement?PURCHASE_MANAGEMENT:href
                const active=pathname===destination||pathname.startsWith(destination+"/")
                const primaryAction=href==="/compras/novo-pedido"
                return <Link key={href} data-mobile-main={isMobilePurchaseMainLink(href,reviewAccess)} href={href===PURCHASE_REVIEW_QUEUE?destination+"?situacao=aprovacao":destination} title={href===PURCHASE_ENTRY&&purchaseManagement?"Verba, saldo e projeções de compras":description} aria-current={active?"page":undefined}
                  className={cn("group relative flex min-h-[64px] min-w-0 max-w-full flex-1 basis-28 flex-col items-center justify-center gap-1.5 rounded-lg border px-3 py-2 text-center transition-colors focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-primary sm:basis-32",
                    active?"border-primary bg-primary text-primary-foreground shadow-sm":"border-transparent text-foreground hover:border-border hover:bg-background hover:shadow-sm",
                    !active&&primaryAction&&"border-primary/20 bg-primary/[.045]")}>
                  <span className={cn("relative flex size-9 items-center justify-center rounded-lg transition-transform motion-safe:group-hover:-translate-y-0.5",active?"bg-white/15 text-primary-foreground":"bg-primary/10 text-primary")}>
                    <Icon size={22} strokeWidth={1.8} aria-hidden="true"/>
                    {primaryAction&&<span className={cn("absolute -right-1 -top-1 flex size-4 items-center justify-center rounded-full ring-2",active?"bg-primary-foreground text-primary ring-primary":"bg-primary text-primary-foreground ring-background")}><Plus size={11} strokeWidth={2.5} aria-hidden="true"/></span>}
                  </span>
                  <span className="min-w-0 text-wrap break-words text-[11px] font-semibold leading-4 sm:text-xs">{label}</span><PurchaseLinkStatus/>
                </Link>
              })}
            </nav>
            <button type="button" className="mobile-compras-more min-h-11 rounded-md px-2 text-xs font-semibold text-primary lg:hidden" aria-expanded={purchaseCommandsOpen} aria-controls={purchaseCommandsId} onClick={()=>setExpandedCommands(purchaseCommandsOpen?null:pathname)}>
              {purchaseCommandsOpen?"Mostrar menos":"Mais opções de Compras"}
            </button>
          </div>
        </div>
      </header>
      <div className={cn("mobile-compras-content px-4 py-6 sm:px-7",pathname==="/compras/novo-pedido"&&"novo-pedido-host")}>{children}</div>
    </div>
  }
  return (
    <div className={cn(isHome?"relative h-dvh bg-[#f3f1ef]":"relative h-screen bg-background", className)}>
      <Sidebar open={mobileOpen} onToggle={onToggleMobile} allowUserAdmin={allowUserAdmin} allowOperationalEnrollment={allowOperationalEnrollment} isHome={isHome} />

      <main
        className={cn(
          "erp-workspace flex flex-col h-full min-w-0 overflow-hidden lg:ml-48",
          className,
        )}
      >
        {isHome?<div className="shrink-0 lg:hidden"><Header mobileOpen={mobileOpen} onToggleMobile={onToggleMobile}/></div>:<Header mobileOpen={mobileOpen} onToggleMobile={onToggleMobile} />}
        <div className={cn(isHome?"flex min-h-0 flex-1 flex-col overflow-y-auto bg-[#f3f1ef] lg:overflow-hidden":"flex-1 overflow-y-auto px-4 py-6 sm:px-6 lg:px-9 lg:py-8",pathname==="/compras/novo-pedido"&&"novo-pedido-host")}>
          {children}
        </div>
      </main>
    </div>
  )
}
