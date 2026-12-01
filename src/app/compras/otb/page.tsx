import Link from "next/link"
import { connection } from "next/server"
import { Suspense } from "react"
import { AlertTriangle, ArrowLeft } from "lucide-react"
import { ComprasLogin, ComprasSair } from "@/components/compras/compras-auth"
import { OtbDashboard } from "@/components/compras/otb-dashboard"
import { LoadingState } from "@/components/shared/mascot-loader"
import { createSupabaseServerClient } from "@/lib/supabase/server"
import { interpretOtbHistoricalSource, lastClosedMonthInCampoGrande } from "@/domains/compras/domain/otb-historical-source"
import { interpretOtbStockPosition } from "@/domains/compras/domain/otb-position-source"
import { interpretOtbPurchaseSource } from "@/domains/compras/domain/otb-source-status"
import { buildPartialCashSeries, type ContractedWeek } from "@/domains/compras/domain/dashboard-cash-contracts"
import { addPlanMonths, assessMonthlyPlanHorizon, type MonthlyPlan } from "@/domains/compras/domain/otb-monthly-plan"
import {withZacarini2314} from "@/domains/compras/domain/zacarini-2314-reference"
import { buildZacariniCashForecast } from "@/domains/compras/domain/zacarini-cash-forecast"
import { buildOtbAutomaticReference238 } from "@/domains/compras/domain/otb-automatic-reference-238"
import { interpretOtbOrderSource238 } from "@/domains/compras/domain/otb-order-source-238"
import { interpretOtbTiedSales238, interpretOtbDeliveryCalendar238 } from "@/domains/compras/domain/otb-manual-calendar-238"
import { interpretOtbApAudit239 } from "@/domains/compras/domain/otb-ap-reconciliation-239"
import { resolveReceivablesRecovery, type RecoverableReceivablesLine } from "@/domains/compras/domain/receivables-recovery-237"
import { nextOtbPurchaseNeeds } from "@/domains/compras/domain/otb-indicative-months"
import { dashboardReference, type DashboardReferenceRow } from "@/domains/compras/domain/dashboard-zacarini-237"
import { buildOtbSubgroupPreview, type OtbSubgroupPreview } from "@/domains/compras/domain/otb-subgroup-preview"
import { interpretOtbSeasonalHistory } from "@/domains/compras/domain/otb-seasonal-source"
import { interpretOtbAbcProjection } from "@/domains/compras/domain/otb-abc-projection-237"
import { mergeOtbAbcStock238 } from "@/domains/compras/domain/otb-abc-stock-merge-238"
import { subtractOtbConsignedStock } from "@/domains/compras/domain/otb-consigned-stock-237"
import { fetchOtbSubgroupPlans } from "@/domains/compras/domain/otb-subgroup-plan-source"
import type { BankPositionRow, ContractedMonth } from "@/domains/compras/domain/otb-bank-readiness"
import type { OtbGoLiveStatus } from "@/domains/compras/domain/otb-go-live-readiness"
import type { Otb12mDraftHeader } from "@/domains/compras/domain/otb-projection-draft-12m"
import type { GoogleMetaRow } from "@/domains/compras/domain/google-sales-goals"
import { buildCommercialScenarios } from "@/domains/compras/domain/commercial-scenarios-12m"
import { simulateHistoricalCash } from "@/domains/compras/domain/historical-cash-simulation"

export default function ComprasOtbPage() {
  return <Suspense fallback={<LoadingState label="Autenticando acesso ao OTB..." />}><OtbContent /></Suspense>
}

export async function OtbContent() {
  await connection()
  const supabase = await createSupabaseServerClient()
  if (!supabase) return <ComprasLogin configured={false} />

  const { data: { user }, error: authError } = await supabase.auth.getUser()
  if (authError || !user) return <ComprasLogin configured />

  // Reaproveita a verificação de Master ATIVO dentro da própria função PostgreSQL
  // existente; passar [] não consulta nenhum pedido nem altera dados.
  // Nunca autorizar a página apenas pelo e-mail ou metadados do navegador.
  const { error: permissionError } = await supabase.rpc("fn_listar_decisoes_compra", { p_chaves: [] })
  if (permissionError) {
    return <div className="mx-auto max-w-3xl space-y-4 pb-12 pt-8 text-slate-100">
      <div className="flex justify-end"><ComprasSair /></div>
      <section role="alert" className="rounded-2xl border border-amber-400/30 bg-amber-950/30 p-7 text-amber-100">
        <AlertTriangle size={25} />
        <h1 className="mt-4 text-xl font-bold">{permissionError.code === "42501" ? "Acesso exclusivo ao Master" : "Não foi possível verificar seu acesso"}</h1>
        <p className="mt-2 text-sm leading-6">
          {permissionError.code === "42501"
            ? "O planejamento OTB exige perfil Master ativo na Só Sal."
            : "A verificação de permissão no Supabase falhou. Por segurança, o OTB não foi carregado."}
        </p>
        <Link href="/compras" className="mt-5 inline-flex items-center gap-2 text-sm font-semibold text-cyan-200 underline"><ArrowLeft size={15} /> Voltar a Compras</Link>
      </section>
    </div>
  }

  // A RPC de listagem antiga é suficiente para a telemetria de importação
  // e evita o custo da conciliação integral de NFs a cada abertura da OTB.
  // Isto NÃO constitui saldo a receber, Projeção 12M, DDE nem meta de MP.
  const lastClosedMonth = lastClosedMonthInCampoGrande()
  const [year, month] = lastClosedMonth.split("-").map(Number)
  const firstMonth = new Date(Date.UTC(year, month - 24, 1)).toISOString().slice(0, 10)
  const todayParts = new Intl.DateTimeFormat("en-US", {
    year: "numeric", month: "2-digit", day: "2-digit", timeZone: "America/Campo_Grande",
  }).formatToParts(new Date())
  const today = (type: string) => todayParts.find((part) => part.type === type)?.value ?? ""
  const todayISO = `${today("year")}-${today("month")}-${today("day")}`
  const firstOtbMonth=new Date(Date.UTC(Number(today("year")),Number(today("month")),1))
    .toISOString().slice(0,10)

  // Duas fontes agregadas, somente leitura, verificadas pelo banco como Master.
  // O histórico NÃO contém fluxo de caixa futuro nem substitui a Projeção 12M.
  const [summary, historical, stock, config, bank, weeks, months, recovery, consigned, readiness, drafts, openOrders, tied, plannedDues, apAudit, monthlyPlans, googleGoals] = await Promise.all([
    supabase.rpc("fn_listar_pedidos_compra", {
    p_busca: null,
    p_loja: null,
    p_inicio: null,
    p_fim: null,
    p_pagina: 1,
    p_tamanho: 1,
    }),
    supabase.rpc("fn_otb_historico_mensal", { p_inicio: firstMonth, p_fim: lastClosedMonth }),
    supabase.rpc("fn_otb_posicao_subgrupos", { p_data_base: todayISO }),
    supabase.rpc("fn_compras_dashboard_config_237"),
    supabase.rpc("fn_otb_extratos_posicao_237",{p_corte:todayISO}),
    supabase.rpc("fn_compras_dashboard_agenda_26s_237", { p_inicio: todayISO }),
    supabase.rpc("fn_otb_agenda_contratada_12m_237", { p_inicio: `${todayISO.slice(0,7)}-01` }),
    supabase.rpc("fn_compras_dashboard_receber_recuperavel_237", { p_data_base: todayISO }),
    supabase.rpc("fn_otb_estoque_consignado_237"),
    supabase.rpc("fn_otb_situacao_homologacao"),
    supabase.rpc("fn_otb_projecao_rascunhos_listar",{p_limite:10}),
    supabase.rpc("fn_otb_carteira_subgrupos_238",{p_data_base:todayISO}),
    supabase.rpc("fn_otb_vendas_casadas_listar_238",{p_inicio:firstOtbMonth}),
    supabase.rpc("fn_otb_pedidos_vencimentos_238",{p_inicio:todayISO}),
    supabase.rpc("fn_otb_auditoria_pedidos_titulos_239",{p_data_base:todayISO}),
    supabase.rpc("fn_gestao_otb_planejamento_listar",{p_inicio:todayISO.slice(0,7)+"-01",p_fim:addPlanMonths(firstOtbMonth,11)}),
    supabase.from("v_metas_vendas_google_mensal").select("competencia,fonte,importado_em,meta_total,meta_saude,meta_nutricao,meta_outros,meta_pastagem,vendedores_com_meta,vendedores_sem_meta,registros_revisar").gte("competencia",firstOtbMonth).lte("competencia",addPlanMonths(firstOtbMonth,11)),
  ])
  const purchaseSource = interpretOtbPurchaseSource(summary.data, summary.error)
  const historicalSource = interpretOtbHistoricalSource(historical.data, historical.error, lastClosedMonth)
  const stockPosition = interpretOtbStockPosition(stock.data, stock.error)
  // OTB!I desconta a marca consignada de Liquidação Lojas!B7 (GALLAGHER).
  // A foto bruta é preservada para auditoria; só a projeção usa o líquido.
  const consignedPosition=subtractOtbConsignedStock(stockPosition,consigned.data,consigned.error)

  // Mesmo cenário operacional simulado da dashboard, sem teto oficial nem
  // autorizar compra. OTB!B7 inicia no mês SEGUINTE ao fluxo.
  const partialCash = buildPartialCashSeries(bank.error ? [] : (bank.data ?? []) as BankPositionRow[],
    weeks.error ? [] : (weeks.data ?? []) as ContractedWeek[],
    months.error ? [] : (months.data ?? []) as ContractedMonth[], todayISO)
  const stocks = new Map<number,{linha:number;estoque:number;cmv90:number;incompleto:boolean}>()
  if (consignedPosition.state === "conectado") for (const row of consignedPosition.subgroups) {
    if (row.line < 1 || row.line > 4) continue
    const group = stocks.get(row.line) ?? {linha:row.line,estoque:0,cmv90:0,incompleto:false}
    group.estoque += row.stockCost
    if (row.cmv90d===null) group.incompleto=true
    else group.cmv90+=row.cmv90d
    stocks.set(row.line,group)
  }
  const recovered = recovery.error ? null : resolveReceivablesRecovery((recovery.data ?? []) as RecoverableReceivablesLine[])
  const forecastInput = {
    today:todayISO, monthlyPlans:monthlyPlans.error?null:(monthlyPlans.data??[]) as MonthlyPlan[], references:config.error ? [] : withZacarini2314((config.data ?? []) as DashboardReferenceRow[]),
    contracts:partialCash, overdue:recovered?.eligible ?? null,
    stock:[...stocks.values()].filter(x=>!x.incompleto).map(x=>({linha:x.linha,estoque:x.estoque,cmv90:x.cmv90})),
  }
  const forecast = buildZacariniCashForecast(forecastInput)
  const historicalCash=simulateHistoricalCash(forecastInput,historical.error?null:historical.data,lastClosedMonth)
  const indicativeMonths = forecast.state === "simulado" ?
    nextOtbPurchaseNeeds(todayISO,forecast.monthLabels,forecast.monthlyNewPurchases.noventa) : null

  // OTB!B7: competência seguinte ao mês-base. A RPC entrega apenas quatro
  // janelas consolidadas de SAÍDA; não consulta diretamente vendas no navegador.
  const seasonalMonth=indicativeMonths?.[0]?.month??new Date(Date.UTC(Number(today("year")),Number(today("month")),1))
    .toISOString().slice(0,10)
  const [seasonalResponse,abcResponse]=await Promise.all([
    supabase.rpc("fn_otb_venda_sazonal_237",{p_mes_otb:seasonalMonth}),
    supabase.rpc("fn_otb_abc_previsao_237",{p_data_base:todayISO}),
  ])
  const seasonalHistory=interpretOtbSeasonalHistory(seasonalResponse.data,seasonalResponse.error,seasonalMonth)
  const abcProjection=interpretOtbAbcProjection(abcResponse.data,abcResponse.error)

  let subgroupPreview:OtbSubgroupPreview|null=null
  let abcCoverageMissing:string[]=[]
  if(indicativeMonths?.length===3&&forecast.state==="simulado"){
    if(stockPosition.status!=="conectado"||consignedPosition.state!=="conectado"||config.error){
      subgroupPreview={state:"indisponivel",reason:"Estoque líquido da marca consignada ou parâmetros de planejamento indisponíveis.",authorizesPurchases:false}
    }else{
      const nextMonths=indicativeMonths.map(item=>item.month) as [string,string,string]
      const planSource=await fetchOtbSubgroupPlans(nextMonths,async competencia=>
        supabase.rpc("fn_compras_plano_estoque_237",{
          p_busca:null,p_competencia:competencia,p_pagina:1,p_tamanho:100,
        }))
      if(planSource.state==="indisponivel"){
        subgroupPreview={state:"indisponivel",reason:planSource.reason,authorizesPurchases:false}
      }else{
        const references=withZacarini2314((config.data??[]) as DashboardReferenceRow[])
        const fallbackDde:Record<number,number>={}
        for(let line=1;line<=4;line++){
          const target=dashboardReference(references,`dde_alvo_linha_${line}`,null).valor
          if(target!==null&&target>=0)fallbackDde[line]=target
        }
        const merged=mergeOtbAbcStock238(
          consignedPosition.subgroups
            .filter(row=>row.line>=1&&row.line<=4)
            .map(row=>({line:row.line,subgroup:row.subgroup,stockCost:row.stockCost,cmv90d:row.cmv90d})),
          abcProjection,
        )
        const positions=merged.positions
        abcCoverageMissing=merged.missingAbc
        // Se ABC não abrange todos os subgrupos do estoque, o helper NÃO
        // inventa venda/CMV zero: a prévia assume o modo proxy, identificado
        // ao usuário no relatório de cobertura da fonte.
        subgroupPreview=buildOtbSubgroupPreview({
          months:nextMonths,referenceMonths:forecast.monthLabels,
          projectedCmv:forecast.monthlyCmvByLine.noventa,
          ...(abcProjection.state==="conectado"?{
            projectedDeliveries:forecast.monthlyDeliveriesByLine.noventa,
          }:{}),
          positions,
          plans:planSource.plans,fallbackDde,
          historicalSales:seasonalHistory.state==="conectado"?seasonalHistory.groups:undefined,
        })
      }
    }
  }

  // Fluxo completo em modo REFERÊNCIA: fontes SISCOM + projeção 12M +
  // vencimentos 3M e MP + teto do pior caso + orçamento por subgrupo.
  // NÃO autoriza pedidos e expõe lacunas de conciliação/entradas pendentes.
  const tiedSource=interpretOtbTiedSales238(tied.data,tied.error,firstOtbMonth)
  const plannedSource=interpretOtbDeliveryCalendar238(plannedDues.data,plannedDues.error,todayISO)
  const automaticReference=buildOtbAutomaticReference238({
    baseDate:todayISO,preview:subgroupPreview,forecast,
    references:config.error?[]:withZacarini2314((config.data??[]) as DashboardReferenceRow[]),
    orders:interpretOtbOrderSource238(openOrders.data,openOrders.error,todayISO),
    tiedSales:tiedSource,
  })

  const commercialHorizon=buildCommercialScenarios({goals:googleGoals.error?[]:(googleGoals.data??[]) as GoogleMetaRow[],history:historical.error?null:historical.data,lastClosed:lastClosedMonth,start:firstOtbMonth,references:config.error?[]:withZacarini2314((config.data??[]) as DashboardReferenceRow[]),plans:monthlyPlans.error?null:(monthlyPlans.data??[]) as MonthlyPlan[]})
  const planHorizon=assessMonthlyPlanHorizon(config.error?[]:withZacarini2314((config.data??[]) as DashboardReferenceRow[]),monthlyPlans.error?null:(monthlyPlans.data??[]) as MonthlyPlan[],todayISO.slice(0,7)+"-01")
  const completePlanMonths=planHorizon.filter(row=>row.complete).length
  const fullCommercialMonths=commercialHorizon.filter(row=>row.target!==null).length
  const money=(value:number|null)=>value===null?"—":value.toLocaleString("pt-BR",{style:"currency",currency:"BRL"})
  return <>
    <section aria-label="Cobertura comercial da Projeção 12M" className="erp-surface mx-auto mb-5 max-w-[1600px] rounded-[24px] p-5 sm:p-7">
      <h2 className="text-xl font-bold text-white">Planejamento comercial · próximos 12 meses</h2>
      <p className="mt-2 text-xs leading-6 text-slate-400">Metas Google, faturamento planejado e cenário sazonal SISCOM são fontes distintas. O cenário histórico usa o último mês fechado equivalente, sem crescimento presumido. Nenhuma estimativa altera metas oficiais, caixa ou autoriza compras.</p>
      {googleGoals.error&&<p role="alert" className="mt-3 text-sm text-amber-200">Fonte de metas indisponível. O histórico continua independente.</p>}
      {historical.error&&<p role="alert" className="mt-3 text-sm text-amber-200">Histórico SISCOM indisponível. Nenhuma estimativa foi inventada.</p>}
      <>
        <p role="status" className="mt-3 text-sm font-semibold text-cyan-200">{fullCommercialMonths}/12 competências com cobertura comercial completa</p>
        <p className="mt-2 text-sm font-semibold text-emerald-200">{commercialHorizon.filter(row=>row.seasonal!==null).length}/12 competências com cenário histórico disponível</p>
        <div className="mt-3 overflow-x-auto"><table className="erp-table w-full min-w-[1150px] text-left text-xs">
          <thead><tr><th className="p-3">Competência</th><th className="p-3">Subtotal registrado</th><th className="p-3">Meta consolidada</th><th className="p-3">Faturamento planejado</th><th className="p-3">Venda sazonal estimada</th><th className="p-3">Entregas estimadas</th><th className="p-3">CMV estimado</th><th className="p-3">Conferência da meta</th></tr></thead>
          <tbody>{commercialHorizon.map(row=><tr key={row.competencia}><td className="p-3">{row.competencia.slice(0,7).split("-").reverse().join("/")}</td><td className="p-3">{money(row.recorded)}</td><td className="p-3">{money(row.target)}</td><td className="p-3">{money(row.planned)}</td><td className="p-3 text-cyan-200">{money(row.seasonal?.sold??null)}{row.seasonal&&<span className="mt-1 block text-[10px] text-slate-400">Base SISCOM: {row.seasonal.month.slice(0,7).split("-").reverse().join("/")}</span>}</td><td className="p-3">{money(row.seasonal?.delivered??null)}</td><td className="p-3">{money(row.seasonal?.cmv??null)}</td><td className={`p-3 ${row.target===null?"text-amber-200":"text-emerald-200"}`}>{row.target!==null?"Cobertura completa":[row.missing.length?"Fontes ausentes ou duplicadas: "+row.missing.join(", "):null,row.review?"Revisar inconsistências":null, !row.missing.length&&!row.review?"Valor não confirmado":null].filter(Boolean).join(" · ")}</td></tr>)}</tbody>
        </table></div>
      </>
    </section>
    <section aria-label="Simulação financeira sazonal" className="erp-surface mx-auto mb-5 max-w-[1600px] rounded-[24px] p-5 sm:p-7">
      <div className="flex flex-wrap items-start justify-between gap-3"><div><h2 className="text-xl font-bold text-white">Simulação financeira · histórico SISCOM</h2><p className="mt-2 max-w-4xl text-xs leading-6 text-slate-400">Estima recebimentos, pagamentos, despesas, CMV e reposição usando o último mês fechado equivalente, a carteira contratada e as premissas gerais de referência. É um cenário independente, não altera metas, versões oficiais ou liberações de compras.</p></div><span className="rounded-lg border border-amber-400/25 bg-amber-400/10 px-3 py-2 text-xs font-bold text-amber-200">Não homologado</span></div>
      {historicalCash.state==="indisponivel"?<div role="status" className="mt-4 rounded-xl border border-amber-400/25 p-4 text-sm text-amber-200">{historicalCash.reasons.join(" ")} <Link className="font-semibold underline" href="/compras/otb/fluxo-caixa">Conferir fontes financeiras</Link></div>:<>
        <div className="mt-4 grid gap-3 sm:grid-cols-3"><div className="rounded-xl border border-slate-700 p-4"><p className="text-xs text-slate-400">Menor saldo mensal estimado</p><p className="mt-2 text-xl font-bold text-cyan-200">{money(historicalCash.minimum)}</p></div><div className="rounded-xl border border-slate-700 p-4"><p className="text-xs text-slate-400">Piso de referência</p><p className="mt-2 text-xl font-bold">{money(historicalCash.safetyFloor)}</p></div><div className="rounded-xl border border-slate-700 p-4"><p className="text-xs text-slate-400">Necessidade bruta de reposição · próximos 3 meses</p><p className="mt-2 text-xl font-bold">{money(historicalCash.rows.slice(1,4).reduce((s,r)=>s+r.purchaseNeed,0))}</p><p className="text-xs text-amber-200">Não é verba OTB.</p></div></div>
        <div className="mt-4 overflow-x-auto"><table className="erp-table w-full min-w-[1200px] text-left text-xs"><thead><tr>{["Mês","Base SISCOM","Faturamento estimado","CMV","Recebimentos","Saídas previstas","Reposição bruta","Saldo final estimado"].map(h=><th key={h} className="p-3">{h}</th>)}</tr></thead><tbody>{historicalCash.rows.map(r=><tr key={r.month}><td className="p-3">{r.month.slice(0,7)}</td><td className="p-3">{r.sourceMonth.slice(0,7)}</td><td className="p-3">{money(r.delivered)}</td><td className="p-3">{money(r.cmv)}</td><td className="p-3">{money(r.ledger.titulosReceber+r.ledger.recebimentosVendas+r.ledger.recuperacaoVencidos)}</td><td className="p-3">{money(r.ledger.titulosPagar+r.ledger.despesas+r.ledger.impostos+r.ledger.pessoal+r.ledger.comprasNovasVencidas)}</td><td className="p-3">{money(r.purchaseNeed)}</td><td className={`p-3 font-semibold ${r.ledger.saldoFinal<historicalCash.safetyFloor?"text-amber-200":"text-cyan-200"}`}>{money(r.ledger.saldoFinal)}</td></tr>)}</tbody></table></div>
        <details className="mt-3 text-xs text-amber-200"><summary className="cursor-pointer">Premissas e limitações da simulação</summary><ul className="mt-2 list-disc space-y-1 pl-4">{historicalCash.warnings.map(w=><li key={w}>{w}</li>)}</ul></details>
      </>}
    </section>
    <section aria-label="Diagnóstico de premissas da Projeção 12M" className="erp-surface mx-auto mb-5 max-w-[1600px] rounded-[24px] p-5 sm:p-7">
      <div className="flex flex-wrap items-start justify-between gap-4"><div><h2 className="text-xl font-bold text-white">Preparação da Projeção 12M · Zacarini 2.3.14</h2><p className="mt-2 text-xs leading-6 text-slate-400">Conferência das 21 entradas por mês: faturamento, entregas, CMV, meta comercial e venda extra de Saúde. O diagnóstico não equivale à aprovação do caixa.</p></div><Link href="/compras/otb/fluxo-caixa" className="text-sm font-semibold text-cyan-300 underline">Conferir caixa e extratos</Link></div>
      {(config.error||monthlyPlans.error)&&<p role="alert" className="mt-3 text-sm text-amber-200">Uma fonte de premissas está indisponível; revise a conexão antes de registrar alterações.</p>}
      <p role="status" className="mt-4 text-sm font-semibold text-cyan-200">{completePlanMonths}/12 competências com 21 premissas disponíveis</p>
      <div className="mt-3 overflow-x-auto"><table className="erp-table w-full min-w-[740px] text-left text-xs"><thead><tr><th className="p-3">Competência</th><th className="p-3">Origem</th><th className="p-3">Cobertura</th><th className="p-3">Pendências</th><th className="p-3">Ação</th></tr></thead><tbody>{planHorizon.map(row=><tr key={row.mes}><td className="p-3">{row.mes.slice(0,7).split("-").reverse().join("/")}</td><td className="p-3">{row.source==="versionado"?"Versão #"+row.versionId:row.source==="referencia"?"Referência Zacarini":row.source==="invalido"?"Versão inconsistente":"Indisponível"}</td><td className="p-3">{row.available}/21</td><td className="p-3">{row.complete?<span className="text-emerald-200">Entradas completas · sem homologação</span>:<details><summary className="cursor-pointer text-amber-200">{row.missing.length} entradas a conferir</summary><ul className="mt-2 list-disc space-y-1 pl-4 text-slate-300">{row.missing.map(f=><li key={f.key}>{f.group} · {f.label}</li>)}</ul></details>}</td><td className="p-3"><Link className="font-semibold text-cyan-300 underline" href={`/compras/otb/premissas?mes=${row.mes.slice(0,7)}`}>Revisar mês</Link></td></tr>)}</tbody></table></div>
    </section>
    {abcCoverageMissing.length>0&&<div role="status" className="mx-auto max-w-[1600px] rounded-xl border border-amber-400/30 bg-amber-400/10 p-4 text-xs leading-6 text-amber-100">
      <strong>Projeção ABC incompleta em {abcCoverageMissing.length} subgrupo(s).</strong> Não foram presumidas vendas ou CMV zerados. O planejamento mostra a estimativa pelo histórico (proxy), sem homologação. Conferir correspondência de nomes do SISCOM no cadastro.
    </div>}
  <OtbDashboard email={user.email ?? ""} purchaseSource={purchaseSource} historicalSource={historicalSource}
    stockPosition={stockPosition} indicativeMonths={indicativeMonths} subgroupPreview={subgroupPreview}
    seasonalHistory={seasonalHistory} abcProjection={abcProjection} consignedPosition={consignedPosition}
    simulationBaseDate={todayISO} forecast={forecast} automaticReference={automaticReference}
    plannedDeliveries={plannedSource} tiedSales={tiedSource} tiedSalesStart={firstOtbMonth}
    apReconciliation={interpretOtbApAudit239(apAudit.data,apAudit.error,todayISO)}
    readinessStatus={readiness.error?null:(readiness.data as OtbGoLiveStatus|null)}
    recentDrafts={drafts.error?[]:((drafts.data??[]) as Otb12mDraftHeader[])} draftSourceError={!!drafts.error}
    forecastIssues={forecast.state==="indisponivel"?forecast.reasons:
      indicativeMonths?[]:["A referência da Projeção 12M não contém os três meses seguintes completos."]}  /></>
}
