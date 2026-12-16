"use client"
import Link from "next/link"
import { SosalGestaoLogo } from "@/components/shared/sosal-gestao-logo"
import {usePathname} from "next/navigation"
import {ChevronRight,Menu,X} from "lucide-react"
import {ComprasSair} from "@/components/compras/compras-auth"
import {OPERATIONAL_USER_ENROLLMENT_PATH} from "@/domains/shared/operational-user-enrollment"
import {activeModule} from "@/domains/shared/modules"
export interface HeaderProps{mobileOpen:boolean;onToggleMobile:()=>void}
export function Header({mobileOpen,onToggleMobile}:HeaderProps){
 const pathname=usePathname(),current=activeModule(pathname),Icon=mobileOpen?X:Menu
 const label=pathname===OPERATIONAL_USER_ENROLLMENT_PATH?"Cadastrar usuário":pathname.startsWith("/compras/portal/administracao")?"Administração de compras":pathname.startsWith("/metas-remuneracao/acessos")?"Usuários e permissões":current?.label
 return <header className="sticky top-0 z-10 flex min-h-[64px] shrink-0 items-center justify-between gap-3 border-b border-border bg-background/95 px-4 backdrop-blur-xl sm:px-6 lg:px-9">
 <div className="flex min-w-0 items-center gap-3"><button id="central-mobile-menu-trigger" type="button" onClick={onToggleMobile} className="rounded-lg p-2 text-muted-foreground hover:bg-accent lg:hidden" aria-haspopup="dialog" aria-expanded={mobileOpen} aria-label={mobileOpen?"Fechar menu":"Abrir menu"}><Icon size={21}/></button><Link href="/" className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-white p-1 lg:hidden"><SosalGestaoLogo variant="símbolo" className="w-full"/></Link><div className="flex min-w-0 items-center gap-2 text-sm"><Link href="/" className="shrink-0 font-medium text-muted-foreground hover:text-primary">Central</Link>{label&&<><ChevronRight size={14} className="shrink-0 text-muted-foreground"/><span className="truncate font-semibold">{label}</span></>}</div></div>
 <div className="flex shrink-0 items-center gap-3"><span className="hidden text-xs text-muted-foreground sm:inline">Ambiente corporativo</span><ComprasSair/></div>
 </header>
}
