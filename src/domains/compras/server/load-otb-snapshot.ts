import {boundedOtbQueries,prioritizedOtbQueries} from "@/domains/compras/server/bounded-otb-queries"
import {readOverduePayables2314} from "@/domains/compras/domain/overdue-payables-2314"
import { createSupabaseServerClient } from "@/lib/supabase/server"
import { interpretOtbHistoricalSource, lastClosedMonthInCampoGrande } from "@/domains/compras/domain/otb-historical-source"
import { interpretOtbStockPosition } from "@/domains/compras/domain/otb-position-source"
import { interpretOtbPurchaseSource } from "@/domains/compras/domain/otb-source-status"
import { applyAuditedCash, buildPartialCashSeries, type ContractedWeek } from "@/domains/compras/domain/dashboard-cash-contracts"
import {resolveFinancialPremises} from "@/domains/compras/domain/financial-premises-observed"
import {withZacarini2314} from "@/domains/compras/domain/zacarini-2314-reference"
import { buildZacariniCashForecast } from "@/domains/compras/domain/zacarini-cash-forecast"
import { buildOtbAutomaticReference238 } from "@/domains/compras/domain/otb-automatic-reference-238"
import { interpretOtbOrderSource238 } from "@/domains/compras/domain/otb-order-source-238"
import { interpretOtbTiedSales238, interpretOtbDeliveryCalendar238 } from "@/domains/compras/domain/otb-manual-calendar-238"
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
import { simulateHistoricalCash } from "@/domains/compras/domain/historical-cash-simulation"
import {buildIndicativeFinance} from "@/domains/compras/domain/indicative-finance-2314"
import {physicalPlanningHorizon} from "@/domains/compras/domain/physical-planning-horizon"
import {buildStockPlan2314,resolveStockPlan2314,stockPlanMonths2314} from "@/domains/compras/domain/stock-plan-2314"
import {versionedCashScenario} from "@/domains/compras/domain/versioned-cash-scenario"
import {addPlanMonths,type MonthlyPlan} from "@/domains/compras/domain/otb-monthly-plan"

/** Datas civis no fuso de negócio, iguais no carregamento e no resultado. */
export function otbBuyingWindow(now=new Date()){
  const todayParts = new Intl.DateTimeFormat("en-US", {
    year: "numeric", month: "2-digit", day: "2-digit", timeZone: "America/Campo_Grande",
  }).formatToParts(now)
  const today = (type: string) => todayParts.find((part) => part.type === type)?.value ?? ""
  const todayISO = `${today("year")}-${today("month")}-${today("day")}`
  const firstOtbMonth=new Date(Date.UTC(Number(today("year")),Number(today("month")),1))
    .toISOString().slice(0,10)

  return {todayISO,purchaseStart:firstOtbMonth}
}

type Client=NonNullable<Awaited<ReturnType<typeof createSupabaseServerClient>>>
type SnapshotOptions={view?:"buyer";signal?:AbortSignal;now?:Date;onRead?:(source:string,state:"start"|"finish")=>void}
const skipped=()=>Promise.resolve({data:null,error:null})

/** A regra fixa dispensa a leitura remota; recorte misto mantém a validação completa. */
export function readOtbSubgroupPlansWhenNeeded(
 months:Parameters<typeof fetchOtbSubgroupPlans>[0],
 read:Parameters<typeof fetchOtbSubgroupPlans>[1],
):ReturnType<typeof fetchOtbSubgroupPlans>{
 if(months.every(month=>stockPlanMonths2314.some(fixed=>fixed===month))){
  return Promise.resolve({state:"conectado",plans:[]})
 }
 return fetchOtbSubgroupPlans(months,read)
}

/** Leitura de fontes protegidas por RPC Master. O comprador não espera pelas consultas de auditoria. */
export async function loadOtbSnapshot(supabase:Client,options:SnapshotOptions={}){
  const isBuyer=options.view==="buyer"
  const {todayISO,purchaseStart}=otbBuyingWindow(options.now)
  const firstOtbMonth=purchaseStart
  const lastClosedMonth=lastClosedMonthInCampoGrande(options.now)
  const [year,month]=lastClosedMonth.split("-").map(Number)
  const firstMonth=new Date(Date.UTC(year,month-24,1)).toISOString().slice(0,10)
  const withDeadline=<T extends {abortSignal(signal:AbortSignal):T}>(read:T)=>options.signal?read.abortSignal(options.signal):read
  const seasonal=()=>withDeadline(supabase.rpc("fn_otb_venda_sazonal_237",{p_mes_otb:purchaseStart}))
  const abc=()=>withDeadline(supabase.rpc("fn_otb_abc_previsao_237",{p_data_base:todayISO}))
  // Duas fontes agregadas, somente leitura, verificadas pelo banco como Master.
  // O histórico NÃO contém fluxo de caixa futuro nem substitui a Projeção 12M.
  const reads = [
    () => isBuyer?skipped():supabase.rpc("fn_listar_pedidos_compra", {
    p_busca: null,
    p_loja: null,
    p_inicio: null,
    p_fim: null,
    p_pagina: 1,
    p_tamanho: 1,
    }),
    () => withDeadline(supabase.rpc("fn_otb_historico_mensal", { p_inicio: firstMonth, p_fim: lastClosedMonth })),
    () => withDeadline(supabase.rpc("fn_otb_posicao_subgrupos", { p_data_base: todayISO })),
    () => withDeadline(supabase.rpc("fn_compras_dashboard_config_237")),
    () => withDeadline(supabase.rpc("fn_otb_extratos_posicao_237",{p_corte:todayISO})),
    () => withDeadline(supabase.rpc("fn_compras_agenda_26s_2314", { p_inicio: todayISO })),
    () => withDeadline(supabase.rpc("fn_compras_agenda_12m_2314", { p_inicio: `${todayISO.slice(0,7)}-01` })),
    () => withDeadline(supabase.rpc("fn_compras_dashboard_receber_recuperavel_237", { p_data_base: todayISO })),
    () => withDeadline(supabase.rpc("fn_otb_estoque_consignado_237")),
    () => withDeadline(supabase.rpc("fn_otb_situacao_homologacao")),
    () => isBuyer?skipped():supabase.rpc("fn_otb_projecao_rascunhos_listar",{p_limite:10}),
    () => withDeadline(supabase.rpc("fn_otb_carteira_subgrupos_238",{p_data_base:todayISO})),
    () => withDeadline(supabase.rpc("fn_otb_vendas_casadas_listar_238",{p_inicio:purchaseStart})),
    () => withDeadline(supabase.rpc("fn_otb_pedidos_vencimentos_238",{p_inicio:todayISO})),
    () => isBuyer?skipped():supabase.rpc("fn_otb_auditoria_pedidos_titulos_239",{p_data_base:todayISO}),
    () => withDeadline(supabase.rpc("fn_gestao_otb_planejamento_listar",{p_inicio:todayISO.slice(0,7)+"-01",p_fim:addPlanMonths(firstOtbMonth,11)})),
    () => isBuyer?skipped():supabase.from("v_metas_vendas_google_mensal").select("competencia,fonte,importado_em,meta_total,meta_saude,meta_nutricao,meta_outros,meta_pastagem,vendedores_com_meta,vendedores_sem_meta,registros_revisar").gte("competencia",firstOtbMonth).lte("competencia",addPlanMonths(firstOtbMonth,11)),
    () => withDeadline(supabase.rpc("fn_compras_pagar_vencido_2314",{p_data_base:todayISO})),
    () => isBuyer?skipped():supabase.rpc("fn_otb_premissas_listar",{p_inicio:todayISO.slice(0,7)+"-01"}),
    () => withDeadline(supabase.rpc("fn_gestao_otb_premissas_observadas",{p_data_base:todayISO})),
    () => isBuyer?seasonal():skipped(),
    () => isBuyer?abc():skipped(),
  ] as const
  // Ordem por custo observado (agenda semanal, estoque, premissas, histórico,
  // sazonalidade, agenda mensal, ABC, carteira), mantendo três vagas no máximo.
  const buyerPriority=[5,2,19,1,20,6,21,11] as const
  const buyerSources=[
    "resumo","histórico mensal","posição de estoque","configuração","posição de caixa",
    "agenda semanal","agenda mensal","recebíveis recuperáveis","estoque consignado","homologação",
    "rascunhos","carteira por subgrupo","vendas casadas","vencimentos de pedidos","auditoria de títulos",
    "planejamento mensal","metas","contas vencidas","versões financeiras","premissas observadas","sazonalidade","curva ABC",
  ] as const
  const [summary, historical, stock, config, bank, weeks, months, recovery, consigned, readiness, drafts, openOrders, tied, plannedDues, apAudit, monthlyPlans, googleGoals, overduePayables, financialVersions, observedPremises, buyerSeasonal, buyerAbc] = await (isBuyer
    ?prioritizedOtbQueries(reads,3,buyerPriority,options.signal,(index,state)=>options.onRead?.(buyerSources[index],state))
    :boundedOtbQueries(reads,2))
  options.signal?.throwIfAborted()
  const purchaseSource = interpretOtbPurchaseSource(summary.data, summary.error)
  const historicalSource = interpretOtbHistoricalSource(historical.data, historical.error, lastClosedMonth)
  const stockPosition = interpretOtbStockPosition(stock.data, stock.error)
  // OTB!I desconta a marca consignada de Liquidação Lojas!B7 (GALLAGHER).
  // A foto bruta é preservada para auditoria; só a projeção usa o líquido.
  const consignedPosition=subtractOtbConsignedStock(stockPosition,consigned.data,consigned.error)

  // Mesmo cenário operacional simulado da dashboard, sem teto oficial nem
  // autorizar compra. OTB!B7 inicia no mês SEGUINTE ao fluxo.
  let partialCash = buildPartialCashSeries(bank.error ? [] : (bank.data ?? []) as BankPositionRow[],
    weeks.error ? [] : (weeks.data ?? []) as ContractedWeek[],
    months.error ? [] : (months.data ?? []) as ContractedMonth[], todayISO)
  const ateste=readiness.error?null:(readiness.data as {ateste_atual?:{data_base:string;certificado:boolean;saldo_confirmado:number|string|null;contas:number}}|null)?.ateste_atual
  if(ateste?.certificado===true&&ateste.data_base===todayISO&&ateste.saldo_confirmado!==null){
    const current=buildPartialCashSeries(bank.error?[]:(bank.data??[]) as BankPositionRow[],weeks.error?[]:(weeks.data??[]) as ContractedWeek[],months.error?[]:(months.data??[]) as ContractedMonth[],todayISO,{reportedInventoryCount:ateste.contas})
    if(current.state==="parcial"&&current.openingCash!==null&&Math.round(current.openingCash*100)===Math.round(Number(ateste.saldo_confirmado)*100))partialCash={...current,base:todayISO,openingCash:Number(ateste.saldo_confirmado),warning:"Saldo atual atestado com evidência bancária independente; projeção requer aprovação das demais premissas."}
  }
  if(ateste?.certificado!==true&&!readiness.error){
    const inventoryCount=Number((readiness.data as {caixa?:{contas?:number}}|null)?.caixa?.contas??0)
    const latest=buildPartialCashSeries(bank.error?[]:(bank.data??[]) as BankPositionRow[],weeks.error?[]:(weeks.data??[]) as ContractedWeek[],months.error?[]:(months.data??[]) as ContractedMonth[],todayISO,{reportedInventoryCount:inventoryCount})
    const audited=applyAuditedCash(latest,ateste,todayISO,inventoryCount)
    if(audited.openingBasis==="extratos_auditados_conservador")partialCash=audited
  }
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
  const pastDue=readOverduePayables2314(overduePayables.data,overduePayables.error,todayISO,weeks.error?null:weeks.data?.[0]?.ultima_importacao_pagar)
  const financeReference=config.error?[]:withZacarini2314((config.data??[]) as DashboardReferenceRow[])
  const financialPremises=resolveFinancialPremises(todayISO,financeReference,observedPremises.data,observedPremises.error,"referencia")
  const forecastInput = {
    today:todayISO, monthlyPlans:monthlyPlans.error?null:(monthlyPlans.data??[]) as MonthlyPlan[], references:financialPremises.references,
    contracts:partialCash, overdue:recovered?.eligible ?? null,pastDuePayables:pastDue?.amount??null,
    stock:[...stocks.values()].filter(x=>!x.incompleto).map(x=>({linha:x.linha,estoque:x.estoque,cmv90:x.cmv90})),
  }
  const strictForecast = buildZacariniCashForecast(forecastInput)
  const indicativeFinance=buildIndicativeFinance(forecastInput,{banks:bank.error?[]:(bank.data??[]) as BankPositionRow[],weeks:weeks.error?[]:(weeks.data??[]) as ContractedWeek[],months:months.error?[]:(months.data??[]) as ContractedMonth[],inventoryCount:readiness.error?0:Number((readiness.data as {caixa?:{contas?:number}}|null)?.caixa?.contas??0),history:historical.error?null:historical.data,lastClosed:lastClosedMonth},strictForecast)
  const forecast=indicativeFinance.forecast.state==="simulado"?{...indicativeFinance.forecast,warnings:[...indicativeFinance.forecast.warnings,...financialPremises.warnings]}:indicativeFinance.forecast
  const manualCash=versionedCashScenario(financialVersions.error?null:financialVersions.data,forecast,todayISO.slice(0,7)+"-01")
  const historicalCash=simulateHistoricalCash(forecastInput,historical.error?null:historical.data,lastClosedMonth)
  const indicativeMonths = forecast.state === "simulado" ?
    nextOtbPurchaseNeeds(todayISO,forecast.monthLabels,forecast.monthlyNewPurchases.noventa) : null

  // OTB!B7: competência seguinte ao mês-base. A RPC entrega apenas quatro
  // janelas consolidadas de SAÍDA; não consulta diretamente vendas no navegador.
  const physical=physicalPlanningHorizon(todayISO.slice(0,7)+"-01",forecastInput.references,forecastInput.monthlyPlans)
  const seasonalMonth=purchaseStart
  const [seasonalResponse,abcResponse]=isBuyer?[buyerSeasonal,buyerAbc] as const:await Promise.all([seasonal(),abc()])
  const seasonalHistory=interpretOtbSeasonalHistory(seasonalResponse.data,seasonalResponse.error,seasonalMonth)
  const abcProjection=interpretOtbAbcProjection(abcResponse.data,abcResponse.error)

  let subgroupPreview:OtbSubgroupPreview|null=null
  let abcCoverageMissing:string[]=[]
  const referenceOrders=interpretOtbOrderSource238(openOrders.data,openOrders.error,todayISO)
  const stockPlan=buildStockPlan2314(stockPosition,abcProjection,referenceOrders)
  const physicalMonths=forecast.state==="simulado"?forecast.monthLabels:physical?.months
  const physicalCmv=forecast.state==="simulado"?forecast.monthlyCmvByLine.noventa:physical?.cmv
  const physicalDeliveries=forecast.state==="simulado"?forecast.monthlyDeliveriesByLine?.noventa:physical?.deliveries
  const nextMonths=[purchaseStart,addPlanMonths(purchaseStart,1),addPlanMonths(purchaseStart,2)] as [string,string,string]
  const strictPlanMonths=nextMonths.filter(m=>stockPlanMonths2314.some(p=>p===m))
  if(physicalMonths&&physicalCmv){
    if(stockPosition.status!=="conectado"||consignedPosition.state!=="conectado"||config.error){
      subgroupPreview={state:"indisponivel",reason:"Estoque líquido da marca consignada ou parâmetros de planejamento indisponíveis.",authorizesPurchases:false}
    }else{
      const planSource=await readOtbSubgroupPlansWhenNeeded(nextMonths,async competencia=>
        withDeadline(supabase.rpc("fn_compras_plano_estoque_237",{
          p_busca:null,p_competencia:competencia,p_pagina:1,p_tamanho:100,
        })))
      options.signal?.throwIfAborted()
      if(planSource.state==="indisponivel"&&strictPlanMonths.length!==3){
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
        const plans=(planSource.state==="conectado"?planSource.plans:[]).filter(p=>!strictPlanMonths.includes(p.competencia))
        for(const position of positions)for(const month of strictPlanMonths){
          const target=resolveStockPlan2314(stockPlan,position.subgroup,position.line,month)
          if(target?.days!==null&&target?.days!==undefined)plans.push({grupo_subgrupo:position.subgroup,competencia:month,dde_meta:target.days})
        }
        abcCoverageMissing=merged.missingAbc
        // Se ABC não abrange todos os subgrupos do estoque, o helper NÃO
        // inventa venda/CMV zero: a prévia assume o modo proxy, identificado
        // ao usuário no relatório de cobertura da fonte.
        subgroupPreview=buildOtbSubgroupPreview({
          months:nextMonths,referenceMonths:physicalMonths,
          projectedCmv:physicalCmv,
          ...(abcProjection.state==="conectado"&&physicalDeliveries?{projectedDeliveries:physicalDeliveries}:{}),
          positions,
          plans,strictPlanMonths,fallbackDde,fallbackMpDde:dashboardReference(references,"otb_mp_dde_final",null).valor??undefined,
          historicalSales:seasonalHistory.state==="conectado"?seasonalHistory.groups:undefined,
        })
      }
    }
  }

  // Fluxo completo em modo REFERÊNCIA: fontes SISCOM + projeção 12M +
  // vencimentos 3M e MP + teto do pior caso + orçamento por subgrupo.
  // NÃO autoriza pedidos e expõe lacunas de conciliação/entradas pendentes.
  const tiedSource=interpretOtbTiedSales238(tied.data,tied.error,purchaseStart)
  const plannedSource=interpretOtbDeliveryCalendar238(plannedDues.data,plannedDues.error,todayISO)
  const automaticInput={
    baseDate:todayISO,preview:subgroupPreview,forecast,
    references:financialPremises.references,
    orders:referenceOrders,
    tiedSales:tiedSource,
  }
  const baselineReference=buildOtbAutomaticReference238(automaticInput)
  const automaticReference=buildOtbAutomaticReference238({...automaticInput,existingOrderCalendar:plannedSource})


  const buyerSourceFailures=isBuyer?([
    ["posição de estoque",stock],["estoque consignado",consigned],["carteira de pedidos",openOrders],
    ["vendas casadas",tied],["posição de caixa",bank],["agenda mensal",months],
    ["agenda semanal",weeks],["planejamento mensal",monthlyPlans],["premissas financeiras",observedPremises],
  ] as const).filter(([,response])=>response.error).map(([label,response])=>({label,code:response.error?.code??""})):[]

  return {buyerSourceFailures,financialPremises,ateste,lastClosedMonth,todayISO,firstOtbMonth,purchaseStart,baselineReference,pastDue,config,monthlyPlans,googleGoals,historical,readiness,drafts,apAudit,purchaseSource,historicalSource,stockPosition,consignedPosition,forecast,strictForecast,indicativeFinance,manualCash,historicalCash,indicativeMonths,seasonalHistory,abcProjection,subgroupPreview,abcCoverageMissing,tiedSource,plannedSource,automaticReference}
}
