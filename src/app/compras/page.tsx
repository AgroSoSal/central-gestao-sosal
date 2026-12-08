import Link from "next/link"
import { connection } from "next/server"
import { Suspense } from "react"
import { AlertCircle, ArrowUpRight, Boxes, CalendarDays, ChartNoAxesCombined, ChevronDown, ChevronLeft, ChevronRight, ClipboardList, Plus, Search, ShoppingCart, Truck, Wallet } from "lucide-react"
import { createSupabaseServerClient } from "@/lib/supabase/server"
import { ComprasLogin, ComprasSair } from "@/components/compras/compras-auth"
import { BranchFilterSelect } from "@/components/compras/branch-filter-select"
import { getBranchDisplayName } from "@/domains/compras/domain/branches"
import { AnimatedMetricValue } from "@/components/compras/animated-metric-value"
import { FilterSubmitButton } from "@/components/compras/filter-submit-button"
import { PurchaseStatus } from "@/components/compras/purchase-status"
import { purchaseFilteredHref } from "@/domains/compras/domain/purchase-management"
import { LoadingState } from "@/components/shared/mascot-loader"
import { purchaseQuality } from "@/domains/compras/domain/purchase-cash-exposure"
import {PurchaseQualityPanel} from "@/components/compras/purchase-cash-exposure-panel"

const workspaceLink = "inline-flex min-h-9 items-center gap-1.5 rounded-md px-2 py-1.5 text-sm font-medium hover:bg-accent focus-visible:outline-2 focus-visible:outline-primary"
const disclosureClass = "flex min-h-11 cursor-pointer list-none items-center gap-2 px-4 py-2.5 text-sm font-semibold hover:bg-accent/50 focus-visible:outline-2 focus-visible:outline-primary [&::-webkit-details-marker]:hidden"
const toolLink = "block rounded-md px-2 py-1.5 hover:bg-accent"

type SearchParams = Record<string, string | string[] | undefined>
type Props = { searchParams: Promise<SearchParams> }

type PurchaseItem = {
  importacao_id: number | null
  linha_excel: number | null
  importado_em: string | null
  loja: string | null
  fornecedor_codigo: string | null
  fornecedor_nome: string | null
  pedido: string | null
  data_pedido: string | null
  condicao_pagamento: string | null
  produto_codigo: string | null
  descricao: string | null
  quantidade: number | string | null
  custo_unitario: number | string | null
  valor_total: number | string | null
  quantidade_recebida: number | string | null
  quantidade_pendente: number | string | null
  valor_pendente: number | string | null
  situacao_recebimento: string | null
  total_itens: number | string
  total_pedidos: number | string
  soma_total: number | string
  ultima_importacao: string | null
  ultima_entrada: string | null
}

const shops = ["CAMPO GRANDE", "SO SAL", "RIO VERDE", "COXIM", "PEDRO GOMES", "ANASTACIO"] as const
const brl = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" })
const whole = new Intl.NumberFormat("pt-BR")
const amount = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 2 })

function first(value: string | string[] | undefined): string {
  return typeof value === "string" ? value : Array.isArray(value) ? (value[0] ?? "") : ""
}

function safeDate(value: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null
  const date = new Date(value + "T00:00:00Z")
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value) ? value : null
}

function num(value: number | string | null | undefined): number {
  const result = Number(value ?? 0)
  return Number.isFinite(result) ? result : 0
}

function dateBR(value: string | null): string {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value.slice(0, 10))) return "—"
  const [y, m, d] = value.slice(0, 10).split("-")
  return d + "/" + m + "/" + y
}

function dateTimeBR(value: string | null | undefined): string {
  if (!value) return "—"
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return "—"
  return date.toLocaleString("pt-BR", {
    timeZone: "America/Campo_Grande",
    day: "2-digit", month: "2-digit", year: "numeric",
    hour: "2-digit", minute: "2-digit",
  })
}

function pageHref(values: { busca: string; loja: string; inicio: string; fim: string }, page: number) {
  const params = new URLSearchParams()
  if (values.busca) params.set("busca", values.busca)
  if (values.loja) params.set("loja", values.loja)
  if (values.inicio) params.set("inicio", values.inicio)
  if (values.fim) params.set("fim", values.fim)
  params.set("pagina", String(page))
  return "/compras?" + params.toString()
}

export default function ComprasPage({ searchParams }: Props) {
  return (
    <Suspense fallback={<LoadingState label="Consultando os pedidos..." />}>
      <ComprasContent searchParams={searchParams} />
    </Suspense>
  )
}

export async function ComprasContent({ searchParams }: Props) {
  // Supabase Auth pode consultar Date.now() para renovar a sessão. A página é
  // dinâmica e precisa esperar um request real antes de carregar o usuário.
  await connection()
  const supabase = await createSupabaseServerClient()
  if (!supabase) return <ComprasLogin configured={false} />

  // Confere a identidade com Supabase Auth; não confia em metadados editáveis do navegador.
  const { data: { user }, error: authError } = await supabase.auth.getUser()
  if (authError || !user) return <ComprasLogin configured />

  const params = await searchParams
  const busca = first(params.busca).trim().slice(0, 90)
  const loja = shops.find((item) => item === first(params.loja)) ?? ""
  const inicio = safeDate(first(params.inicio)) ?? ""
  const fim = safeDate(first(params.fim)) ?? ""
  const pagina = Math.min(1000, Math.max(1, Number.parseInt(first(params.pagina), 10) || 1))
  const tamanho = 25
  const filters = { busca, loja, inicio, fim }
  const manageHref = purchaseFilteredHref("/compras/gerenciar", filters)
  const followUpHref = purchaseFilteredHref("/compras/follow-up", filters)
  const forecastHref = purchaseFilteredHref("/compras/previsao", filters)
  const branchCodes: Record<string,string> = {"SO SAL":"BDS","CAMPO GRANDE":"CG","RIO VERDE":"RIO","COXIM":"CX","PEDRO GOMES":"PG","ANASTACIO":"AN"}
  const newOrderHref = "/compras/novo-pedido?" + new URLSearchParams({filial:branchCodes[loja]??"REDE"})

  // A função PostgreSQL exige JWT válido e profile Master ativo, devolvendo apenas leitura.
  // A nova RPC devolve a conciliação calculada em contexto completo, nunca
  // somente pelas 25 linhas da página (o que duplicaria entradas de NFs).
  const codigosGenericos = (process.env.SOSAL_COMPRAS_CODIGOS_GENERICOS ?? "545,105329")
    .split(",")
    .map((code) => code.trim())
    .filter(Boolean)
  const { data: dataConciliada, error: erroConciliacao } = await supabase.rpc("fn_listar_pedidos_compra_conciliados", {
    p_busca: busca || null,
    p_loja: loja || null,
    p_inicio: inicio || null,
    p_fim: fim || null,
    p_pagina: pagina,
    p_tamanho: tamanho,
    p_codigos_genericos: codigosGenericos,
  })

  // Se a consulta de NFs falhar por indisponibilidade, a listagem antiga
  // continua acessível, mas NUNCA apresenta quantidades recebidas presumidas.
  let data = dataConciliada
  let error = erroConciliacao
  let conciliacaoDisponivel = !erroConciliacao
  if (erroConciliacao && erroConciliacao.code !== "42501") {
    const anterior = await supabase.rpc("fn_listar_pedidos_compra", {
      p_busca: busca || null,
      p_loja: loja || null,
      p_inicio: inicio || null,
      p_fim: fim || null,
      p_pagina: pagina,
      p_tamanho: tamanho,
    })
    if (!anterior.error) {
      data = anterior.data
      error = null
      conciliacaoDisponivel = false
    }
  }

  if (error) {
    return (
      <div className="mx-auto max-w-2xl py-10">
        <div className="flex justify-end"><ComprasSair /></div>
        <div role="alert" className="mt-5 rounded-2xl border border-amber-500/30 bg-amber-950/40 p-7 text-amber-100">
          <AlertCircle size={27} className="mb-4" />
          <h1 className="text-xl font-semibold">{error.code === "42501" ? "Acesso restrito ao Master" : "Não foi possível consultar os pedidos"}</h1>
          <p className="mt-2 text-sm leading-6">
            {error.code === "42501"
              ? "Sua conta está autenticada, mas não tem autorização de Master ativo no módulo Compras."
              : "A consulta de pedidos e recebimentos está indisponível. Nenhum saldo foi presumido. Peça ao administrador para verificar a função de conciliação no Supabase."}
          </p>
        </div>
      </div>
    )
  }

  const [quality,operacionais]=await Promise.all([supabase.rpc("fn_compras_dashboard_pedidos_qualidade_237"),supabase.rpc("fn_gestao_pedidos_operacionais_listar",{p_limite:100})])
  const networkQuality = purchaseQuality(quality.error ? null : quality.data)
  const internos=operacionais.error?null:Array.isArray(operacionais.data)?operacionais.data as {id:number;cotacao_id:number;filial:string;competencia:string;total:number|string;fornecedor:string;itens:number;estado:string;pedido_siscom:string|null;registrado_em:string}[]:null
  const situacoes:Record<string,string>={REGISTRADO:"Gravado · comprometido na OTB",RESERVA_FINANCEIRA:"Verba reservada",VINCULADO_SISCOM:"Vinculado ao SISCOM",CANCELADO:"Cancelado",DEVOLVIDO:"Devolvido"}
  const rows = (data ?? []) as PurchaseItem[]
  const summary = rows[0]
  const items = rows.filter((row) => row.pedido !== null)
  const total = num(summary?.total_itens)
  const totalPages = Math.max(1, Math.ceil(total / tamanho))
  const from = total === 0 || items.length === 0 ? 0 : (pagina - 1) * tamanho + 1
  const to = Math.min(total, pagina * tamanho)

  return (
    <div className="mx-auto max-w-[1520px] space-y-4 pb-12 text-slate-100">
      {!conciliacaoDisponivel && (
        <div role="alert" className="rounded-2xl border border-amber-500/30 bg-amber-950/30 px-5 py-4 text-sm text-amber-100">
          A conferência com as NFs está temporariamente indisponível. Os pedidos continuam visíveis, mas os saldos recebidos e pendentes não foram calculados.
        </div>
      )}
      <section aria-labelledby="compras-title" className="overflow-hidden rounded-2xl border border-border bg-card text-card-foreground shadow-sm">
        <header className="flex flex-wrap items-center justify-between gap-4 px-4 py-4 sm:px-6">
          <div className="flex items-center gap-3">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
              <ShoppingCart size={20} aria-hidden="true" />
            </span>
            <h1 id="compras-title" className="text-2xl font-semibold tracking-tight sm:text-[28px]">Pedidos de compra</h1>
          </div>
          <Link href={newOrderHref} className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:bg-primary/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary">
            <Plus size={17} aria-hidden="true" /> Novo pedido
          </Link>
        </header>
        <div className="grid gap-y-3 border-t border-border bg-muted/35 px-4 py-3 sm:px-6 lg:grid-cols-[max-content_minmax(0,1fr)] lg:gap-x-6">
          <nav aria-labelledby="compras-operacao">
            <h2 id="compras-operacao" className="mb-1 px-2 text-xs font-semibold text-muted-foreground">Operação</h2>
            <div className="flex flex-wrap gap-0.5">
              <Link href={manageHref} className={workspaceLink}><ClipboardList size={15} aria-hidden="true" /> Gerenciar pedidos</Link>
              <Link href="/compras/pedidos-web" className={workspaceLink}><ClipboardList size={15} aria-hidden="true"/> Pedidos web · lançar no SISCOM</Link>
              <Link href={followUpHref} className={workspaceLink}><Truck size={15} aria-hidden="true" /> Acompanhar entregas</Link>
            </div>
          </nav>
          <nav aria-labelledby="compras-planejamento" className="lg:border-l lg:border-border lg:pl-5">
            <h2 id="compras-planejamento" className="mb-1 px-2 text-xs font-semibold text-muted-foreground">Indicadores e planejamento</h2>
            <div className="flex flex-wrap gap-0.5">
              {[
                { href: "/compras/dashboard", label: "Dashboard", icon: ChartNoAxesCombined },
                { href: "/compras/otb", label: "OTB / Verba", icon: Wallet },
                { href: forecastHref, label: "Previsão de pagamentos", icon: CalendarDays },
                { href: "/compras/plano-estoque", label: "Plano de estoque", icon: Boxes },
              ].map(({ href, label, icon: Icon }) => (
                <Link key={href} href={href} className={workspaceLink}><Icon size={15} aria-hidden="true" />{label}</Link>
              ))}
            </div>
          </nav>
        </div>
      </section>

      <div className="grid items-start gap-2 md:grid-cols-3">
        <details className="group min-w-0 rounded-xl border border-border bg-card text-card-foreground md:open:col-span-3">
          <summary className={disclosureClass}>
            Pedidos internos
            <span className="ml-auto text-xs font-normal text-muted-foreground">{internos === null ? "Indisponível" : internos.length === 100 ? "100 recentes" : whole.format(internos.length)}</span>
            <ChevronDown size={15} className="shrink-0 group-open:rotate-180" aria-hidden="true" />
          </summary>
          <div className="border-t border-border p-4">
            <p className="text-xs text-muted-foreground">Até 100 registros internos. Reserva, situação e vínculo com o SISCOM ficam no detalhe do pedido.</p>
            {internos===null?<p className="mt-4 text-sm text-amber-200">Consulta indisponível.</p>:internos.length===0?<p className="mt-4 text-sm text-slate-400">Nenhum pedido interno gravado.</p>:<div className="mt-4 overflow-x-auto"><table className="erp-table w-full min-w-[800px] text-xs"><thead><tr>{["Pedido interno","Filial","Fornecedor","Itens","Valor","Situação","SISCOM","Registrado em"].map(h=><th key={h} className="p-3 text-left">{h}</th>)}</tr></thead><tbody>{internos.map(i=><tr key={i.id}><td className="p-3"><Link className="font-bold text-cyan-300 underline" href={`/compras/atendimento/rascunho/${i.cotacao_id}`}>#{i.id}</Link></td><td className="p-3">{i.filial}</td><td className="p-3">{i.fornecedor}</td><td className="p-3">{i.itens}</td><td className="p-3 tabular-nums">{brl.format(Number(i.total))}</td><td className="p-3">{situacoes[i.estado]??i.estado}</td><td className="p-3">{i.pedido_siscom??"—"}</td><td className="p-3">{dateTimeBR(i.registrado_em)}</td></tr>)}</tbody></table></div>}
          </div>
        </details>
        <details className="group min-w-0 rounded-xl border border-border bg-card text-card-foreground md:open:col-span-3">
          <summary className={disclosureClass}>
            Pendências da rede
            {networkQuality && <span className="ml-auto text-xs font-normal tabular-nums text-muted-foreground">{brl.format(networkQuality.pending)}</span>}
            <ChevronDown size={15} className={networkQuality ? "shrink-0 group-open:rotate-180" : "ml-auto shrink-0 group-open:rotate-180"} aria-hidden="true" />
          </summary>
          <div className="border-t border-border p-2">
            <PurchaseQualityPanel raw={quality.error ? null : quality.data} />
          </div>
        </details>
        <details className="group min-w-0 rounded-xl border border-border bg-card text-card-foreground md:open:col-span-3">
          <summary className={disclosureClass}>
            Ferramentas de Compras
            <ChevronDown size={15} className="ml-auto shrink-0 group-open:rotate-180" aria-hidden="true" />
          </summary>
          <div className="grid gap-3 border-t border-border p-4 text-sm sm:grid-cols-2">
            <section aria-label="Operação">
              <h2 className="mb-1 text-xs font-semibold text-muted-foreground">Operação</h2>
              {[
                { href: "/compras/despesas", label: "Despesas de compras" },
                { href: "/compras/recebimentos", label: "Notas fiscais de entrada" },
                { href: "/compras/entradas-manuais", label: "Entradas manuais SISCOM" },
              ].map(tool => <Link key={tool.href} href={tool.href} className={toolLink}>{tool.label}</Link>)}
            </section>
            <section aria-label="Planejamento">
              <h2 className="mb-1 text-xs font-semibold text-muted-foreground">Consultas e planejamento</h2>
              {[
                { href: "/compras/atendimento", label: "Consulta de produtos e fornecedores" },
                { href: "/compras/estoque-parado", label: "Estoque parado" },
                { href: "/compras/liquidacao-lojas", label: "Liquidação por loja" },
                { href: "/compras/liquidacao-linhas", label: "Liquidação por linha" },
                { href: "/compras/producao-propria", label: "Produção própria" },
              ].map(tool => <Link key={tool.href} href={tool.href} className={toolLink}>{tool.label}</Link>)}
            </section>
          </div>
        </details>
      </div>

      <section aria-labelledby="consulta-pedidos" className="overflow-hidden rounded-2xl border border-border bg-card text-card-foreground">
        <div className="border-b border-border p-4 sm:p-5">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 id="consulta-pedidos" className="text-lg font-semibold">Consulta SISCOM</h2>
            <p className="text-xs text-muted-foreground">NFs até {dateBR(summary?.ultima_entrada ?? null)}</p>
          </div>
          <form action="/compras" method="get" role="search" className="mt-4 grid items-end gap-3 sm:grid-cols-2 xl:grid-cols-[minmax(180px,1fr)_185px_160px_160px_auto]">
            <div>
              <label htmlFor="busca" className="mb-2 block text-xs font-semibold text-slate-300">Buscar</label>
              <div className="relative">
                <Search size={17} className="pointer-events-none absolute left-3.5 top-3.5 text-slate-500" />
                <input id="busca" name="busca" type="search" maxLength={90} defaultValue={busca} placeholder="Pedido, fornecedor, produto..." className="erp-field pl-10 pr-3 text-[13px]" />
              </div>
            </div>
            <div>
              <label htmlFor="loja" className="mb-2 block text-xs font-semibold text-slate-300">Filial</label>
              <BranchFilterSelect branches={shops} selectedBranch={loja} />
            </div>
            <div>
              <label htmlFor="inicio" className="mb-2 block text-xs font-semibold text-slate-300">Data inicial</label>
              <input id="inicio" name="inicio" type="date" defaultValue={inicio} className="erp-field px-3 text-[13px]" />
            </div>
            <div>
              <label htmlFor="fim" className="mb-2 block text-xs font-semibold text-slate-300">Data final</label>
              <input id="fim" name="fim" type="date" defaultValue={fim} className="erp-field px-3 text-[13px]" />
            </div>
            <FilterSubmitButton />
          </form>
          {(busca || loja || inicio || fim) && (
            <div className="mt-2 flex justify-end"><Link href="/compras" className="text-xs font-medium text-muted-foreground underline">Limpar filtros</Link></div>
          )}
          <dl aria-label="Totais da consulta" className="mt-4 flex flex-wrap gap-x-6 gap-y-2 border-t border-border pt-3 text-sm">
            <div className="flex items-baseline gap-1.5"><dt className="text-muted-foreground">Pedidos</dt><dd className="font-semibold tabular-nums"><AnimatedMetricValue value={num(summary?.total_pedidos)} format="integer" /></dd></div>
            <div className="flex items-baseline gap-1.5"><dt className="text-muted-foreground">Itens</dt><dd className="font-semibold tabular-nums"><AnimatedMetricValue value={total} format="integer" /></dd></div>
            <div className="flex items-baseline gap-1.5"><dt className="text-muted-foreground" title="Valor dos itens filtrados. Não equivale ao saldo a pagar.">Valor nominal</dt><dd className="font-semibold tabular-nums"><AnimatedMetricValue value={num(summary?.soma_total)} format="currency" /></dd></div>
            <div className="flex items-baseline gap-1.5 sm:ml-auto"><dt className="text-muted-foreground" title="Horário de Campo Grande (MS)">Última importação</dt><dd>{dateTimeBR(summary?.ultima_importacao)}</dd></div>
          </dl>
        </div>

        <div className="overflow-x-auto">
          <table className="erp-table w-full min-w-[1270px] text-left text-[13px]">
            <thead className="bg-[#121e30] text-[10px] uppercase tracking-wide text-slate-400">
              <tr className="border-b border-[#26354c]">
                <th className="px-3 py-3 font-semibold">Pedido</th>
                <th className="px-3 py-3 font-semibold">Data</th>
                <th className="px-3 py-3 font-semibold">Filial</th>
                <th className="px-3 py-3 font-semibold">Fornecedor</th>
                <th className="px-3 py-3 font-semibold">Produto</th>
                <th className="px-3 py-3 text-right font-semibold">Pedida</th>
                <th className="px-3 py-3 text-right font-semibold">Recebida</th>
                <th className="px-3 py-3 text-right font-semibold">Pendente</th>
                <th className="px-3 py-3 text-right font-semibold">Valor pedido</th>
                <th className="px-3 py-3 text-right font-semibold">Valor pendente</th>
                <th className="px-3 py-3 font-semibold">Situação</th>
                <th className="px-3 py-3 font-semibold">Detalhes</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1c2b40]">
              {items.map((item, index) => (
                <tr key={String(item.importacao_id) + "-" + String(item.linha_excel) + "-" + String(index)} className="align-top text-slate-200">
                  <td className="whitespace-nowrap px-3 py-3 font-bold text-cyan-300">#{item.pedido}</td>
                  <td className="whitespace-nowrap px-3 py-3 text-slate-400">{dateBR(item.data_pedido)}</td>
                  <td className="whitespace-nowrap px-3 py-3"><span className="rounded-lg border border-slate-600/30 bg-slate-700/30 px-2.5 py-1 text-[10px] font-bold tracking-wide text-slate-200">{item.loja ? getBranchDisplayName(item.loja) : "—"}</span></td>
                  <td className="max-w-56 px-3 py-3"><p className="max-w-56 truncate font-medium text-slate-100" title={item.fornecedor_nome ?? ""}>{item.fornecedor_nome || "Não informado"}</p><p className="mt-1 text-xs text-slate-500">Cód. {item.fornecedor_codigo ?? "—"}</p></td>
                  <td className="max-w-64 px-3 py-3"><p className="max-w-64 truncate" title={item.descricao ?? ""}>{item.descricao || "Não informado"}</p><p className="mt-1 text-xs text-slate-500">SKU {item.produto_codigo ?? "—"}</p></td>
                  <td className="whitespace-nowrap px-3 py-3 text-right font-medium tabular-nums">{amount.format(num(item.quantidade))}</td>
                  <td className="whitespace-nowrap px-3 py-3 text-right font-medium tabular-nums text-cyan-200">{item.quantidade_recebida == null ? "—" : amount.format(num(item.quantidade_recebida))}</td>
                  <td className="whitespace-nowrap px-3 py-3 text-right font-medium tabular-nums text-amber-200">{item.quantidade_pendente == null ? "—" : amount.format(num(item.quantidade_pendente))}</td>
                  <td className="whitespace-nowrap px-3 py-3 text-right font-semibold tabular-nums text-white">{brl.format(num(item.valor_total))}</td>
                  <td className="whitespace-nowrap px-3 py-3 text-right font-semibold tabular-nums text-amber-200">{item.valor_pendente == null ? "—" : brl.format(num(item.valor_pendente))}</td>
                  <td className="px-3 py-3"><PurchaseStatus status={item.situacao_recebimento} /></td>
                  <td className="px-3 py-3">
                    <details className="group/details">
                      <summary className="inline-flex cursor-pointer list-none items-center gap-1.5 rounded-md text-xs font-semibold text-cyan-300 transition-colors hover:text-cyan-100 focus-visible:outline-2 focus-visible:outline-cyan-300">Ver detalhes <ArrowUpRight size={13} className="transition-transform group-open/details:rotate-45" /></summary>
                      <div className="mt-3 w-64 rounded-xl border border-[#34445e] bg-[#101d2d] p-4 text-xs shadow-[0_12px_30px_-15px_rgba(0,0,0,.8)]">
                        <dl className="space-y-2">
                          <div><dt className="text-slate-400">Pagamento</dt><dd className="mt-1 font-semibold text-slate-100">{item.condicao_pagamento || "Não informado"}</dd></div>
                          <div><dt className="text-slate-400">Custo unitário</dt><dd className="mt-1 font-semibold text-slate-100">{brl.format(num(item.custo_unitario))}</dd></div>
                          <div><dt className="text-slate-400">Importado em</dt><dd className="mt-1 font-semibold text-slate-100">{dateTimeBR(item.importado_em)}</dd></div>
                        </dl>
                      </div>
                    </details>
                  </td>
                </tr>
              ))}
              {items.length === 0 && (
                <tr>
                  <td colSpan={12} className="px-5 py-16 text-center">
                    <Search className="mx-auto mb-3 text-cyan-400/40" size={28} />
                    <p className="font-semibold text-slate-100">Nenhum item encontrado</p>
                    <p className="mt-1 text-sm text-slate-400">Tente alterar os filtros ou o período.</p>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#25354e] px-5 py-4 text-sm sm:px-7">
          <p className="text-slate-400">Exibindo <strong className="text-white">{whole.format(from)}–{whole.format(to)}</strong> de <strong className="text-white">{whole.format(total)}</strong> itens</p>
          <div className="flex items-center gap-2">
            {pagina > 1 ? <Link href={pageHref(filters, pagina - 1)} className="inline-flex items-center gap-1 rounded-lg border border-[#2c425f] px-3 py-2 text-xs font-semibold text-slate-200 transition-colors hover:bg-cyan-400/10 hover:text-cyan-200"><ChevronLeft size={14} /> Anterior</Link> : <span className="rounded-lg border border-[#243248] px-3 py-2 text-xs text-slate-500">Anterior</span>}
            <span className="px-2 text-xs text-slate-400">{pagina} / {totalPages}</span>
            {pagina < totalPages ? <Link href={pageHref(filters, pagina + 1)} className="inline-flex items-center gap-1 rounded-lg border border-[#2c425f] px-3 py-2 text-xs font-semibold text-slate-200 transition-colors hover:bg-cyan-400/10 hover:text-cyan-200">Próxima <ChevronRight size={14} /></Link> : <span className="rounded-lg border border-[#243248] px-3 py-2 text-xs text-slate-500">Próxima</span>}
          </div>
        </div>
      </section>

      <section className="grid gap-4 lg:grid-cols-2">
        <div className="erp-surface flex items-start gap-3 rounded-2xl p-5 text-sm">
          <CalendarDays size={20} className="mt-0.5 shrink-0 text-cyan-400" />
          <div><h3 className="font-semibold text-slate-100">Origem e atualização</h3><p className="mt-1 leading-6 text-slate-400">Pedidos das extrações RPA e entradas de NFs do SISCOM. O saldo recebido considera as entradas até {dateBR(summary?.ultima_entrada ?? null)}; dados posteriores ainda não carregados não entram no cálculo.</p></div>
        </div>
        <div className="erp-surface flex items-start gap-3 rounded-2xl p-5 text-sm">
          <AlertCircle size={20} className="mt-0.5 shrink-0 text-amber-400" />
          <div><h3 className="font-semibold text-slate-100">Decisões em tela dedicada</h3><p className="mt-1 leading-6 text-slate-400">Para aprovar, segurar ou cancelar, use <Link href={manageHref} className="font-semibold text-cyan-300 hover:text-cyan-100">Gerenciar pedidos</Link>. As decisões ficam auditadas; não cancelam automaticamente no SISCOM e ainda não alteram OTB ou caixa.</p></div>
        </div>
      </section>
    </div>
  )
}
