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

export default function Home() {
  return (
    <div className="mx-auto w-full max-w-6xl space-y-6 py-5 sm:py-8">
      <header className="border-b border-border pb-5">
        <h1 className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">Visão geral</h1>
      </header>

      <div className="grid items-start gap-4 lg:grid-cols-2">
        {[...sectors, { id: "outros", title: "Outros módulos", icon: Building, modules: unassignedModules.map(module => module.id) }].map(sector => {
          const modules = MODULES.filter(module => sector.modules.includes(module.id))
          if (!modules.length) return null
          const SectorIcon = sector.icon

          return (
            <nav key={sector.id} aria-labelledby={sector.id} className="rounded-2xl border border-border bg-card p-4 text-card-foreground sm:p-5">
              <h2 id={sector.id} className="mb-3 flex items-center gap-2.5 text-base font-semibold">
                <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                  <SectorIcon size={17} aria-hidden="true" />
                </span>
                {sector.title}
              </h2>
              <ul className="divide-y divide-border">
                {modules.map(module => {
                  const Icon = moduleIcons[module.icon] ?? Building
                  const name = <>
                    <Icon size={17} className="shrink-0 text-muted-foreground" aria-hidden="true" />
                    <span>{module.label}</span>
                  </>
                  const row = "flex min-h-11 items-center gap-3 rounded-lg px-2 py-2 text-sm font-medium"
                  return (
                    <li key={module.id}>
                      {isModuleAvailable(module) ? (
                        <Link href={module.path} className={row + " transition-colors hover:bg-accent focus-visible:outline-2 focus-visible:outline-primary"}>
                          {name}
                          <ArrowRight size={15} className="ml-auto shrink-0 text-muted-foreground" aria-hidden="true" />
                        </Link>
                      ) : (
                        <div className={row + " text-muted-foreground"}>
                          {name}
                          <span className="ml-auto shrink-0 text-xs">{module.status === "em-breve" ? "Em breve" : "Em desenvolvimento"}</span>
                        </div>
                      )}
                    </li>
                  )
                })}
              </ul>
              {sector.id === "operacoes" && (
                <div className="mt-3 border-t border-border pt-3">
                  <h3 className="mb-2 text-xs font-semibold text-muted-foreground">Atalhos de Compras</h3>
                  <ul className="flex flex-wrap gap-2">
                    {shortcuts.map(({ label, href, icon: Icon }, index) => (
                      <li key={href}>
                        <Link href={href} className={"inline-flex min-h-9 items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary " + (index === 0 ? "bg-primary text-primary-foreground hover:bg-primary/90" : "border border-border hover:bg-accent")}>
                          <Icon size={14} aria-hidden="true" />
                          {label}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </nav>
          )
        })}
      </div>
    </div>
  )
}
