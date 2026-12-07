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

export default function Home() {
  return (
    <div className="mx-auto w-full max-w-6xl space-y-8 py-5 sm:py-8">
      <header className="border-b border-border pb-5">
        <h1 className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">Visão geral</h1>
      </header>

      <nav aria-labelledby="home-shortcuts">
        <h2 id="home-shortcuts" className="mb-3 text-sm font-semibold text-foreground">Atalhos de Compras</h2>
        <ul className="grid gap-3 sm:grid-cols-3">
          {shortcuts.map(({ label, href, icon: Icon }, index) => (
            <li key={href}>
              <Link href={href} className={index === 0
                ? "flex min-h-12 items-center gap-3 rounded-xl bg-primary px-4 py-3 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                : "flex min-h-12 items-center gap-3 rounded-xl border border-border bg-card px-4 py-3 text-sm font-medium text-card-foreground transition-colors hover:bg-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"}>
                <Icon size={17} className="shrink-0" aria-hidden="true" />
                <span>{label}</span>
                <ArrowRight size={15} className="ml-auto shrink-0" aria-hidden="true" />
              </Link>
            </li>
          ))}
        </ul>
      </nav>

      <nav aria-labelledby="home-modules">
        <h2 id="home-modules" className="mb-3 text-sm font-semibold text-foreground">Módulos</h2>
        <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {MODULES.map(module => {
            const Icon = moduleIcons[module.icon] ?? Building
            const name = <>
              <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">
                <Icon size={17} aria-hidden="true" />
              </span>
              <span>{module.label}</span>
            </>
            const row = "flex min-h-16 items-center gap-3 rounded-xl border border-border bg-card px-4 py-3 text-sm font-medium"
            return (
              <li key={module.id}>
                {isModuleAvailable(module) ? (
                  <Link href={module.path} className={row + " text-card-foreground transition-colors hover:border-primary/40 hover:bg-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"}>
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
      </nav>
    </div>
  )
}
