"use client"

import Link from "next/link"
import {usePathname} from "next/navigation"
import * as Dialog from "@radix-ui/react-dialog"
import {ArrowRight,Home,ShoppingCart,UserRoundPlus,X} from "lucide-react"
import {OPERATIONAL_USER_ENROLLMENT_PATH} from "@/domains/shared/operational-user-enrollment"
import {cn} from "@/lib/utils"
import {PURCHASE_ENTRY} from "@/domains/compras/domain/purchase-portals"
import {ComprasSair} from "@/components/compras/compras-auth"
import {SosalGestaoLogo} from "@/components/shared/sosal-gestao-logo"

export interface SidebarProps{
 open?:boolean
 onToggle?:()=>void
 allowUserAdmin?:boolean
 allowOperationalEnrollment?:boolean
 isHome?:boolean
}

export function Sidebar({open=false,onToggle,isHome=false,allowOperationalEnrollment=false}:SidebarProps){
 const pathname=usePathname()
 const links=[
  {href:"/",title:"Início",subtitle:"Tela institucional",icon:Home,active:pathname==="/"},
  {href:PURCHASE_ENTRY,title:"Compras",subtitle:"Pedidos e acompanhamento",icon:ShoppingCart,active:pathname.startsWith("/compras")},
  ...(allowOperationalEnrollment?[{href:OPERATIONAL_USER_ENROLLMENT_PATH,title:"Cadastrar usuário",subtitle:"Convites de Compras",icon:UserRoundPlus,active:pathname===OPERATIONAL_USER_ENROLLMENT_PATH}]:[]),
 ]
 const body=(mobile:boolean)=><div className="flex h-full min-h-0 flex-col">
  <div className="flex min-h-[84px] items-center justify-between gap-2 border-b border-[#e0e9f3] px-4">
   <Link href="/" onClick={mobile?onToggle:undefined} className="rounded-lg focus-visible:outline-2 focus-visible:outline-primary" aria-label="Página inicial do Só Sal Gestão">
    <SosalGestaoLogo className={mobile?"w-40":"w-[152px]"}/>
   </Link>
   {mobile&&<Dialog.Close className="grid size-11 shrink-0 place-items-center rounded-xl border border-[#dce6f1] text-[#36516d]" aria-label="Fechar menu"><X size={20}/></Dialog.Close>}
  </div>
  <div className="min-h-0 flex-1 overflow-y-auto px-3 py-4">
   <p className="mb-2 px-2 text-[10px] font-bold uppercase tracking-[.14em] text-[#526980]">Navegação</p>
   <nav aria-label="Navegação por setor" className="grid gap-1.5">
    {links.map(({href,title,subtitle,icon:Icon,active})=><Link key={href} href={href} onClick={mobile?onToggle:undefined} aria-current={active?"page":undefined}
     className={cn("group flex min-h-[54px] items-center gap-2 rounded-xl border px-2 py-1.5 text-[#173554] transition-colors focus-visible:outline-2 focus-visible:outline-primary",
       active?"border-[#d4e4f5] bg-[#edf4fb]":"border-transparent hover:border-[#dce8f4] hover:bg-[#f4f8fc]")}>
     <span className={cn("grid size-8 shrink-0 place-items-center rounded-lg",active?"bg-[#164575] text-white":"bg-[#e8f1fa] text-[#245681]")}><Icon size={16} aria-hidden/></span>
     <span className="min-w-0 flex-1"><span className="block text-sm font-bold">{title}</span><span className="block text-[10px] leading-3 text-[#496079]">{subtitle}</span></span>
     <ArrowRight size={13} aria-hidden className="shrink-0 text-[#507599]"/>
    </Link>)}
   </nav>
  </div>
  {(isHome||mobile)&&<div className="flex shrink-0 items-center justify-between gap-1 border-t border-[#e0e9f3] px-3 py-3">
   {mobile&&<span className="text-xs font-medium text-[#496079]">Ambiente corporativo</span>}
   <ComprasSair/>
  </div>}
 </div>
 return <>
  <aside className="fixed inset-y-0 left-0 z-30 hidden w-48 border-r border-[#dce7f2] bg-white lg:block" aria-label="Menu principal de navegação">{body(false)}</aside>
  <Dialog.Root open={open} onOpenChange={next=>{if(next!==open)onToggle?.()}}>
   <Dialog.Portal>
    <Dialog.Overlay className="fixed inset-0 z-40 bg-[#06223c]/45 lg:hidden"/>
    <Dialog.Content className="fixed inset-y-0 left-0 z-50 w-[min(82vw,19rem)] bg-white shadow-xl outline-none lg:hidden"
     aria-describedby={undefined} onCloseAutoFocus={event=>{event.preventDefault();document.getElementById("central-mobile-menu-trigger")?.focus()}}>
     <Dialog.Title className="sr-only">Menu do Só Sal Gestão</Dialog.Title>
     {body(true)}
    </Dialog.Content>
   </Dialog.Portal>
  </Dialog.Root>
 </>
}
