import Link from "next/link"
import {
  ArrowRight, BarChart, Building, ClipboardList, CreditCard,
  Package, Plus, Settings, ShoppingCart, Store, Truck,
} from "lucide-react"
import { MODULES, isModuleAvailable } from "@/domains/shared/modules"

const moduleIcons: Record<string, typeof Building> = {
  ShoppingCart,
  Package,
  CreditCard,
  Store,
  BarChart,
  Building,
  Settings,
}

const shortcuts = [
  { label: "Novo pedido de compra", href: "/compras/atendimento?novo=1&filial=REDE", icon: Plus },
  { label: "Gerenciar pedidos", href: "/compras/gerenciar", icon: ClipboardList },
  { label: "Acompanhar entregas", href: "/compras/follow-up", icon: Truck },
]

const sectors = [
  { id: "operacoes", title: "Operações e Suprimentos", icon: Package, modules: ["compras", "estoque"] },
  { id: "financeiro", title: "Financeiro", icon: CreditCard, modules: ["financeiro", "inadimplencia"] },
  { id: "comercial", title: "Comercial", icon: Store, modules: ["comercial", "comissoes", "metas-remuneracao"] },
  { id: "gestao", title: "Planejamento e Gestão", icon: BarChart, modules: ["sop", "diretoria", "qualidade", "administracao"] },
]

const unassignedModules = MODULES.filter(module => !sectors.some(sector => sector.modules.includes(module.id)))

const moduleLink = "group flex min-h-12 items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-primary"

export default function Home() {
  return (
    <div className="mx-auto w-full max-w-[1320px] space-y-7 py-5 sm:py-8">
      <header className="relative isolate overflow-hidden rounded-2xl border border-[#214165] bg-[#102946] px-5 py-6 text-white sm:px-7">
        <div aria-hidden="true" className="pointer-events-none absolute inset-y-0 right-0 -z-10 w-2/3 bg-[radial-gradient(ellipse_at_right,_#28617f,_transparent_75%)]" />
        <div className="flex flex-wrap items-center justify-between gap-x-8 gap-y-4">
          <div>
            <p className="mb-1.5 text-xs font-medium text-sky-200">Central de Gestão Só Sal</p>
            <h1 className="text-[28px] font-semibold leading-tight tracking-tight sm:text-[34px]">Visão geral</h1>
          </div>
          <nav aria-label="Atalhos de Compras">
            <ul className="flex flex-wrap gap-2">
              {shortcuts.map(({ label, href, icon: Icon }, index) => (
                <li key={href}>
                  <Link href={href} className={"inline-flex min-h-10 items-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white " + (index === 0 ? "bg-white text-[#102946] hover:bg-sky-100" : "border border-white/25 bg-white/5 !text-white hover:bg-white/15")}>
                    <Icon size={15} aria-hidden="true" />
                    {label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        </div>
      </header>

      <section aria-labelledby="home-sectors">
        <h2 id="home-sectors" className="mb-3 text-sm font-semibold text-muted-foreground">Setores</h2>
        <div className="grid gap-4 sm:grid-cols-2 min-[1320px]:grid-cols-4">
          {[...sectors, { id: "outros", title: "Outros módulos", icon: Building, modules: unassignedModules.map(module => module.id) }].map(sector => {
            const modules = MODULES.filter(module => sector.modules.includes(module.id))
            if (!modules.length) return null
            const SectorIcon = sector.icon

            return (
              <nav key={sector.id} aria-labelledby={sector.id} className="overflow-hidden rounded-2xl border border-border bg-card text-card-foreground shadow-sm">
                <div className="flex min-h-[88px] items-center gap-3 border-b border-border bg-primary/[.045] px-4 py-4">
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary text-primary-foreground">
                    <SectorIcon size={19} aria-hidden="true" />
                  </span>
                  <h3 id={sector.id} className="text-[15px] font-semibold leading-snug tracking-tight">{sector.title}</h3>
                </div>
                <ul className="space-y-0.5 px-2.5 py-2.5">
                  {modules.map(module => {
                    const Icon = moduleIcons[module.icon] ?? Building
                    const content = <>
                      <Icon size={16} className="shrink-0 text-muted-foreground" aria-hidden="true" />
                      <span>{module.label}</span>
                    </>
                    return (
                      <li key={module.id}>
                        {isModuleAvailable(module) ? (
                          <Link href={module.path} className={moduleLink + " hover:bg-accent"}>
                            {content}
                            <ArrowRight size={14} className="ml-auto shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
                          </Link>
                        ) : (
                          <div className={moduleLink + " text-muted-foreground"}>
                            {content}
                            <span className="ml-auto shrink-0 text-[11px]">{module.status === "em-breve" ? "Em breve" : "Em desenvolvimento"}</span>
                          </div>
                        )}
                      </li>
                    )
                  })}
                </ul>
              </nav>
            )
          })}
        </div>
      </section>
    </div>
  )
}
