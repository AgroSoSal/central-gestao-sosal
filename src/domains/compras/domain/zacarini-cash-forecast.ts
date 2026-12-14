import {modelPaymentFractions} from "./otb-model-payment-30d"
import { type DashboardReferenceRow } from "./dashboard-zacarini-237"
import { plannedValue, type MonthlyPlan } from "./otb-monthly-plan"
import type { PartialCashSeries } from "./dashboard-cash-contracts"
import type { SeasonalSales } from "./commercial-scenarios-12m"

/** Projeção OPERACIONAL a partir de premissas versionadas. Não é conciliação nem liberação OTB.
 * A planilha não é consultada durante a execução. Fluxos de investimentos, captação,
 * liquidação de estoque, pedidos em trânsito e despesas não importadas são lacunas explícitas.
 */
export const CASH_SCENARIOS = ["noventa", "plano", "historico"] as const
export type CashScenario = typeof CASH_SCENARIOS[number]
export type ForecastStockLine = { linha: number; estoque: number; cmv90: number }
export type CashForecastInput = {
  today: string
  references: readonly DashboardReferenceRow[]
  contracts: PartialCashSeries
  stock: readonly ForecastStockLine[]
  overdue: number | null
  /** Títulos a pagar anteriores à data-base, fora da agenda futura. */
  pastDuePayables?:number|null
  monthlyPlans?: readonly MonthlyPlan[] | null
  /** Uso exclusivo do adaptador de simulação sazonal, nunca do cenário oficial. */
  historicalScenario?: readonly { competencia:string; seasonal:SeasonalSales }[]
  /** Somente simulação alternativa: completa lacunas explícitas, sem persistir ou substituir valores existentes. */
  scenarioExtension?: Readonly<Record<string,Readonly<Record<string,number>>>>
}

type ScenarioSeries = Record<CashScenario, number[]>
type LineSeries = Record<CashScenario, number[][]>
type WeekSeries = Record<CashScenario, { withPurchases: number[]; withoutPurchases: number[] }>

/** Abertura, movimentações e fechamento de cada competência da simulação.
 * Cada parcela é apurada no MESMO laço diário do saldo projetado, sem
 * redistribuição ou fórmulas financeiras alternativas.
 */
export type CashForecastLedgerMonth238 = {
  mes: string
  saldoInicial: number
  titulosReceber: number
  recebimentosVendas: number
  recuperacaoVencidos: number
  titulosPagar: number
  despesas: number
  impostos: number
  pessoal: number
  comprasNovasVencidas: number
  /** Apenas pior caso: projeção de Saúde não recebida, mantidas as compras. */
  extraSaudeNaoRecebido: number
  saldoFinal: number
}
type LedgerSeries238 = Record<CashScenario, CashForecastLedgerMonth238[]>
export type CashForecastResult =
  | { state: "indisponivel"; reasons: string[]; authorizesPurchases: false }
  | { state: "simulado"; warnings: string[]; authorizesPurchases: false;
    monthLabels: string[]; weekly: WeekSeries; monthly: ScenarioSeries;
    minimum13WithPurchases: number; minimum13WithoutPurchases: number;
    minimum12: number; minimumWorst12: number; monthlyWorst: number[];
    final12: number; safetyFloor: number;
    monthlyNewPurchases: ScenarioSeries;
    /** CMV por competência e linha 1–4; entrada da prévia da OTB. */
    monthlyCmvByLine: LineSeries;
    /** Vendas entregues projetadas por linha: OTB!P/Y/AH aplica BH/BI/BJ sobre esta base. */
    monthlyDeliveriesByLine: LineSeries;
    /** Reposição por competência e linha 1–4, sem entradas pendentes confirmadas. */
    monthlyNewPurchasesByLine: LineSeries
    /** Detalhamento mensal que reconcilia com monthly e monthlyWorst. */
    monthlyLedger: LedgerSeries238
    worstLedger: CashForecastLedgerMonth238[] }

const DAY = 86400000
const dateMs = (iso: string) => Date.parse(`${iso}T00:00:00.000Z`)
const isoDate = (ms: number) => new Date(ms).toISOString().slice(0,10)
const startMonth = (ms: number) => new Date(ms).toISOString().slice(0,7) + "-01"
const dayInMonth = (ms: number) => new Date(ms).getUTCDate()
const monthLength = (ms: number) => {
  const d = new Date(ms)
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth()+1, 0)).getUTCDate()
}
const addMonths = (ms: number, months: number) => {
  const d = new Date(ms)
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + months, 1)
}

function unavailable(reason: string): CashForecastResult {
  return { state: "indisponivel", reasons: [reason], authorizesPurchases: false }
}

type MonthData = { month: string; invoicing: Record<CashScenario, number>; deliveries: Record<CashScenario, number[]>; cmv: Record<CashScenario, number[]> }

export function buildZacariniCashForecast(input: CashForecastInput): CashForecastResult {
  const { today, references, contracts, stock, overdue, monthlyPlans = [], historicalScenario, scenarioExtension, pastDuePayables } = input
  if(monthlyPlans===null)return unavailable("Cadastro versionado de premissas mensais indisponível; não presumir valores.")
  const todayMs = dateMs(today)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(today) || !Number.isFinite(todayMs) || isoDate(todayMs) !== today) return unavailable("Data-base inválida.")
  if (contracts.state !== "parcial" || contracts.openingCash === null || !Number.isFinite(contracts.openingCash) ||
    contracts.weeklyReceivables.length !== 26 || contracts.weeklyPayables.length !== 26 ||
    contracts.monthlyReceivables.length !== 12 || contracts.monthlyPayables.length !== 12 || !contracts.base) {
    return unavailable("Saldo bancário e agenda de títulos completos são necessários para a simulação.")
  }
  if(pastDuePayables!==undefined&&(pastDuePayables===null||!Number.isFinite(pastDuePayables)||pastDuePayables<0))return unavailable("Títulos a pagar vencidos sem carga válida; não presumir zero.")
  if (overdue === null || !Number.isFinite(overdue) || overdue < 0) return unavailable("Carteira vencida indisponível.")
  if (stock.length !== 4 || new Set(stock.map(s => s.linha)).size !== 4 ||
    stock.some(s => s.linha < 1 || s.linha > 4 || !Number.isFinite(s.estoque) || s.estoque < 0 || !Number.isFinite(s.cmv90) || s.cmv90 < 0)) {
    return unavailable("Estoque a custo e CMV observados das quatro linhas são necessários.")
  }
  const lookup = (code: string, month: string | null = null) => {
    const existing=plannedValue(references,monthlyPlans,code,month)
    if(existing!==null||month===null||monthlyPlans.some(p=>p.mes===month))return existing
    const alternative=scenarioExtension?.[month]?.[code]
    return typeof alternative==="number"&&Number.isFinite(alternative)&&alternative>=0&&alternative<=1e12?alternative:null
  }
  const required = (code: string) => lookup(code)
  const config: Record<string, number> = {}
  for (const code of ["minimo_caixa", "vendas_a_vista", "fator_vendas_previstas", "recuperacao_vencidos_semana", "folha_mensal",
    "encargos_mensais", "decimo_terceiro_2026", "salarios_base_2026",
    "decimo_terceiro_parcela_1", "decimo_terceiro_parcela_2", "despesas_pct", "impostos_pct",
    ...Array.from({length:4}, (_,i) => `curva_recebimento_faixa_${i+1}`),
    ...Array.from({length:4}, (_,i) => `atraso_recebimento_semanas_${i+1}`),
    ...Array.from({length:4}, (_,i) => `prazo_pagamento_linha_${i+1}`),
    ...Array.from({length:4}, (_,i) => `dde_alvo_linha_${i+1}`)]) {
    const value = required(code)
    if (value === null || !Number.isFinite(value) || value < 0) return unavailable(`Premissa ${code} não encontrada na versão ativa da referência Zacarini.`)
    config[code] = value
  }
  if (config.vendas_a_vista > 1 || config.fator_vendas_previstas > 1 || config.recuperacao_vencidos_semana > 1 ||
    Math.abs([1,2,3,4].reduce((sum,i) => sum + config[`curva_recebimento_faixa_${i}`], 0) - 1) > 0.00001 ||
    [1,2,3,4].some(i => !Number.isInteger(config[`atraso_recebimento_semanas_${i}`]) || !Number.isInteger(config[`prazo_pagamento_linha_${i}`]))) {
    return unavailable("Percentuais e prazos da curva de recebimento ou dos pagamentos inválidos.")
  }
  if (Math.abs(config.folha_mensal-config.salarios_base_2026-config.encargos_mensais)>0.02 ||
    Math.abs(config.decimo_terceiro_2026-config.decimo_terceiro_parcela_1-config.decimo_terceiro_parcela_2)>0.02) {
    return unavailable("As parcelas de folha e 13º não reconciliam com os totais da Zacarini.")
  }

  const baseMonthMs = dateMs(startMonth(todayMs))
  const months: MonthData[] = []
  if (historicalScenario && historicalScenario.length !== 12) return unavailable("Histórico sazonal exige 12 competências completas.")
  for (let m=0; m<12; m++) {
    const month = isoDate(addMonths(baseMonthMs, m))
    const invoicing = {} as Record<CashScenario, number>
    const deliveries = {} as Record<CashScenario, number[]>
    const cmv = {} as Record<CashScenario, number[]>
    const hist=historicalScenario?.[m]
    if(historicalScenario){
      if(!hist||hist.competencia!==month||!/^20\d{2}-(0[1-9]|1[0-2])-01$/.test(hist.seasonal.month)||hist.seasonal.month>=month||hist.seasonal.month.slice(5,7)!==month.slice(5,7)||hist.seasonal.lines.length!==4||
         hist.seasonal.lines.some((l,i)=>l.line!==i+1||![l.sold,l.delivered,l.cmv].every(v=>Number.isFinite(v)&&v>=0)))return unavailable("Histórico sazonal incompleto em "+month+".")
    }
    for (const scenario of CASH_SCENARIOS) {
      if(hist){
        // Faturamento usa SAÍDA (entregas), nunca a soma com pedidos vendidos.
        invoicing[scenario]=hist.seasonal.lines.reduce((sum,l)=>sum+l.delivered,0)
        deliveries[scenario]=hist.seasonal.lines.map(l=>l.delivered)
        cmv[scenario]=hist.seasonal.lines.map(l=>l.cmv)
        continue
      }
      const invoice = lookup(`proj_faturamento_${scenario}`,month)
      if (invoice === null || invoice < 0) return unavailable(`Sem faturamento do cenário ${scenario} em ${month}.`)
      invoicing[scenario] = invoice
      deliveries[scenario] = []
      cmv[scenario] = []
      for (let l=1;l<=4;l++) {
        const delivered = lookup(`proj_entrega_${scenario}_linha_${l}`,month)
        const baseDelivered = lookup(`proj_entrega_noventa_linha_${l}`,month)
        const baseCost = lookup(`proj_cmv_base_linha_${l}`,month)
        if (delivered === null || baseDelivered === null || baseCost === null || delivered < 0 || baseDelivered <= 0 || baseCost < 0) {
          return unavailable(`Projeção de entrega ou CMV da linha ${l} incompleta em ${month}.`)
        }
        deliveries[scenario].push(delivered)
        cmv[scenario].push(baseCost * delivered / baseDelivered)
      }
    }
    months.push({month,invoicing,deliveries,cmv})
  }
  // A consulta é sempre uma janela móvel. Nenhum mês fora da referência 2026/27 é inventado.
  const endMs = addMonths(baseMonthMs,12)
  const dayCount = Math.round((endMs-todayMs)/DAY)
  if (dayCount < 182) return unavailable("A referência precisa cobrir integralmente 26 semanas futuras.")
  // Fluxo B33/B34/B225: mês comercial de 26 a 25, determinado pelo MEIO da semana.
  // Não é a mesma série de faturamento em meses calendário usada na Projeção 12M.
  const weeklyInvoices: number[] = []
  for (let week=0;week<26;week++) {
    if(historicalScenario){
      // Cenário histórico civil: distribui o faturamento entregue por dia,
      // sem transformar vendas históricas em metas comerciais 26–25.
      let sum=0
      for(let d=0;d<7;d++){
        const ms=todayMs+(week*7+d)*DAY
        const value=months.find(m=>m.month===startMonth(ms))
        if(!value)return unavailable("Semana fora da cobertura sazonal.")
        sum+=value.invoicing.historico/monthLength(ms)
      }
      weeklyInvoices.push(sum)
      continue
    }
    const midpoint = todayMs+(week*7+3)*DAY
    const commercialBasis = midpoint-25*DAY
    const commercialMonth = isoDate(addMonths(dateMs(startMonth(commercialBasis)),1))
    const target = lookup("fluxo_meta_comercial_mes",commercialMonth)
    const healthExtra = lookup("fluxo_extra_saude_mes",commercialMonth)
    if (target === null || target < 0 || healthExtra === null || healthExtra < 0) {
      return unavailable(`Meta comercial ou ajuste de Saúde incompleto em ${commercialMonth}.`)
    }
    weeklyInvoices.push((target*config.fator_vendas_previstas+healthExtra)*7/monthLength(commercialBasis))
  }

  const weekly = {} as WeekSeries
  const monthly = {} as ScenarioSeries
  const monthlyLedger = {} as LedgerSeries238
  const monthlyNewPurchases = {} as ScenarioSeries
  const monthlyCmvByLine = {} as LineSeries
  const monthlyDeliveriesByLine = {} as LineSeries
  const monthlyNewPurchasesByLine = {} as LineSeries
  const calendarMonths = months.map(m => m.month)
  const floor = config.minimo_caixa
  // Projeção 12M!C801:C807 (PIOR CASO CORRETO): o plano de compras se mantém,
  // mas deixam de entrar as cobranças projetadas da venda EXTRA de Saúde.
  // Aplica-se a mesma curva de recebimentos ao extra para não excluir toda a
  // receita na data do faturamento (parte a prazo vence nos meses seguintes).
  const receiptsOf = (invoices: readonly number[]) => {
    const receipts = new Array<number>(invoices.length).fill(0)
    for (let day=0;day<invoices.length;day++) {
      const invoice = invoices[day]
      receipts[day] += invoice*config.vendas_a_vista
      for (let band=1;band<=4;band++) {
        const dueDay = day + config[`atraso_recebimento_semanas_${band}`]*7
        if (dueDay<invoices.length) receipts[dueDay] += invoice*(1-config.vendas_a_vista)*config[`curva_recebimento_faixa_${band}`]
      }
    }
    return receipts
  }
  const healthExtraDaily: number[] = []
  for (let day=0;day<dayCount;day++) {
    const ms = todayMs+day*DAY
    // O cenário sazonal não inclui acréscimo extraordinário de Saúde.
    const extra = historicalScenario?0:lookup("fluxo_extra_saude_mes",startMonth(ms))
    if (extra === null || extra < 0) return unavailable(`Venda extra de Saúde incompleta em ${startMonth(ms)}.`)
    healthExtraDaily.push(extra/monthLength(ms))
  }
  for (const scenario of CASH_SCENARIOS) {
    const invoiceByDay = new Array<number>(dayCount).fill(0)
    const monthOfDay = new Array<number>(dayCount).fill(0)
    for (let day=0; day<dayCount; day++) {
      const ms = todayMs + day*DAY
      const m = (new Date(ms).getUTCFullYear()-new Date(baseMonthMs).getUTCFullYear()) * 12 +
        new Date(ms).getUTCMonth()-new Date(baseMonthMs).getUTCMonth()
      monthOfDay[day] = m
      invoiceByDay[day] = months[m].invoicing[scenario]/monthLength(ms)
    }
    const weeklyInvoiceByDay = Array.from({length:182},(_,day)=>weeklyInvoices[Math.floor(day/7)]/7)
    const monthlyReceipts = receiptsOf(invoiceByDay)
    const weeklyReceipts = receiptsOf(weeklyInvoiceByDay)

    // O estoque inicial é o SISCOM atual (não o estoque histórico do arquivo Excel).
    // Faz o DDE convergir linearmente até o alvo, segundo as linhas 98-127 da Projeção 12M.
    const inventory = [1,2,3,4].map(l => stock.find(s => s.linha === l)!.estoque)
    const openingDde = [1,2,3,4].map(l => {
      const line = stock.find(s => s.linha === l)!
      return line.cmv90 > 0 ? line.estoque*90/line.cmv90 : 0
    })
    const purchasePayments = new Array<number>(dayCount).fill(0)
    const modelMonthlyPayments = new Array<number>(12).fill(0)
    const purchases = new Array<number>(12).fill(0)
    const purchasesByLine = Array.from({length:12},()=>[0,0,0,0])
    for (let m=0;m<12;m++) {
      const ms = addMonths(baseMonthMs,m)
      const activeStart = Math.max(ms,todayMs)
      const activeDays = monthLength(ms) - (dayInMonth(activeStart)-1)
      for (let l=1;l<=4;l++) {
        const cost = months[m].cmv[scenario][l-1] * activeDays / monthLength(ms)
        let nextCost=0, nextDays=0
        for (let offset=1;offset<=3;offset++) {
          const next = months[Math.min(11,m+offset)]
          const d = addMonths(baseMonthMs,m+offset)
          nextCost += next.cmv[scenario][l-1]
          nextDays += monthLength(d)
        }
        const goal = config[`dde_alvo_linha_${l}`]
        const desiredDde = openingDde[l-1] + (goal-openingDde[l-1])*(m+1)/12
        const targetStock = Math.max(0, desiredDde*nextCost/nextDays)
        const toOrder = Math.max(0,cost+targetStock-inventory[l-1])
        inventory[l-1] = Math.max(0,inventory[l-1]+toOrder-cost)
        purchases[m] += toOrder
        purchasesByLine[m][l-1] = toOrder
        const delay = config[`prazo_pagamento_linha_${l}`]
        const dueIndex = Math.round((activeStart+delay*DAY-todayMs)/DAY)
        if (dueIndex>=0 && dueIndex<dayCount) purchasePayments[dueIndex] += toOrder
        const {offset,first,second}=modelPaymentFractions(delay)
        if(m+offset<12)modelMonthlyPayments[m+offset]+=toOrder*first
        if(m+offset+1<12)modelMonthlyPayments[m+offset+1]+=toOrder*second
      }
    }
    monthlyNewPurchases[scenario] = purchases
    monthlyNewPurchasesByLine[scenario] = purchasesByLine
    monthlyCmvByLine[scenario] = months.map(m => [...m.cmv[scenario]])
    monthlyDeliveriesByLine[scenario] = months.map(m => [...m.deliveries[scenario]])

    const ledger: CashForecastLedgerMonth238[] = []
    const simulate = (source: "weekly"|"monthly", buy: boolean) => {
      let balance = contracts.openingCash!
      let remainingOverdue=overdue
      const weeklyEnds: number[] = []
      const monthlyEnds: number[] = []
      for (let day=0;day<(source==="weekly"?182:dayCount);day++) {
        const ms = todayMs+day*DAY
        const month = monthOfDay[day]
        let ar=0, ap=0
        if (source === "weekly") {
          ar = contracts.weeklyReceivables[Math.floor(day/7)]/7
          ap = contracts.weeklyPayables[Math.floor(day/7)]/7
        } else {
          const first = month===0
          const activeDays = monthLength(ms) - (first ? dayInMonth(todayMs)-1 : 0)
          ar = contracts.monthlyReceivables[month]/activeDays
          ap = contracts.monthlyPayables[month]/activeDays
        }
        if(day===0&&pastDuePayables!==undefined&&pastDuePayables!==null)ap+=pastDuePayables
        const invoicing = source === "weekly" ? weeklyInvoiceByDay[day] : invoiceByDay[day]
        const newReceipts = source === "weekly" ? weeklyReceipts[day] : monthlyReceipts[day]
        // Fluxo B38: valor FIXO por semana (não decai geometricamente).
        const dailyRecovery = overdue*config.recuperacao_vencidos_semana/7
        const recovered = historicalScenario?Math.min(remainingOverdue,dailyRecovery):dailyRecovery
        if(historicalScenario)remainingOverdue-=recovered
        // Fluxo B52/B53: salários apenas no dia 5, demais gastos de pessoal
        // distribuídos a cada semana como encargo mensal × 12 ÷ 52.
        let personnel = config.encargos_mensais*12/(52*7)
        if (dayInMonth(ms) === 5) personnel += config.salarios_base_2026
        const iso = isoDate(ms)
        if (iso === "2026-11-30") personnel += config.decimo_terceiro_parcela_1
        if (iso === "2026-12-18") personnel += config.decimo_terceiro_parcela_2
        if (source==="monthly" && buy && !ledger[month]) {
          ledger[month] = {
            mes:calendarMonths[month],saldoInicial:balance,
            titulosReceber:0,recebimentosVendas:0,recuperacaoVencidos:0,
            titulosPagar:0,despesas:0,impostos:0,pessoal:0,
            comprasNovasVencidas:0,extraSaudeNaoRecebido:0,saldoFinal:balance,
          }
        }
        // A agenda real continua usando datas contratuais. Só a reposição
        // estimada da projeção mensal usa as frações de 30 dias da planilha.
        const activeDays=monthLength(ms)-(month===0?dayInMonth(todayMs)-1:0)
        const modelPayment=source==="monthly"?modelMonthlyPayments[month]/activeDays:purchasePayments[day]
        balance += ar+newReceipts+recovered-ap-
          invoicing*(config.despesas_pct+config.impostos_pct)-personnel-(buy?modelPayment:0)
        if (source==="monthly" && buy) {
          const row=ledger[month]
          row.titulosReceber+=ar
          row.recebimentosVendas+=newReceipts
          row.recuperacaoVencidos+=recovered
          row.titulosPagar+=ap
          row.despesas+=invoicing*config.despesas_pct
          row.impostos+=invoicing*config.impostos_pct
          row.pessoal+=personnel
          row.comprasNovasVencidas+=modelPayment
          row.saldoFinal=balance
        }
        if ((day+1)%7===0 && source==="weekly") weeklyEnds.push(balance)
        if ((day+1===dayCount || monthOfDay[day+1]!==month) && source==="monthly") monthlyEnds.push(balance)
      }
      return source==="weekly"?weeklyEnds:monthlyEnds
    }
    weekly[scenario] = { withPurchases: simulate("weekly",true), withoutPurchases: simulate("weekly",false) }
    monthly[scenario] = simulate("monthly",true)
    monthlyLedger[scenario] = ledger
  }
  const missingReceipts = receiptsOf(healthExtraDaily)
  let lostCollections = 0
  const monthlyWorst: number[] = []
  const missingReceiptsByMonth: number[] = []
  let priorLostCollections = 0
  for (let day=0, m=0;day<dayCount;day++) {
    lostCollections += missingReceipts[day]
    const currentMonth = startMonth(todayMs+day*DAY)
    if (day===dayCount-1 || startMonth(todayMs+(day+1)*DAY)!==currentMonth) {
      monthlyWorst.push(monthly.noventa[m]-lostCollections)
      missingReceiptsByMonth.push(lostCollections-priorLostCollections)
      priorLostCollections=lostCollections
      m++
    }
  }
  // PIOR CASO da Projeção 12M!C801:C807: mesmas obrigações e compras do
  // cenário 90%, com perda apenas do recebimento adicional previsto de Saúde.
  const worstLedger:CashForecastLedgerMonth238[] = monthlyLedger.noventa.map((row,i)=>({
    ...row,
    saldoInicial:i===0?row.saldoInicial:monthlyWorst[i-1],
    extraSaudeNaoRecebido:missingReceiptsByMonth[i],
    saldoFinal:monthlyWorst[i],
  }))
  const warnings = [
    ...(historicalScenario?["Simulação sazonal separada: faturamento por saídas históricas, sem crescimento, meta oficial ou venda extraordinária adicional de Saúde. Premissas gerais da Zacarini mantidas como referência; 13º de 2027 não parametrizado. Reposição aproximada sem dedução integral de pedidos pendentes; últimos meses repetem CMV terminal para DDE. Revisar sobreposição de títulos e recebimentos projetados."]:[]),
    ...(monthlyPlans.length?["Premissas manuais mensais em uso: "+monthlyPlans.map(p=>p.mes+" (#"+p.id+")").join(", ")+". São versões de planejamento, não homologação."]:[]),
    ...(contracts.warning?[contracts.warning]:[]),
    ...(scenarioExtension?["Extensão sazonal de competências sem referência: "+Object.keys(scenarioExtension).join(", ")+". Mesmo mês fechado do SISCOM, sem crescimento ou venda extraordinária de Saúde presumida. Não é premissa homologada."]:[]),
    ...(pastDuePayables!==undefined&&pastDuePayables!==null?["Títulos a pagar vencidos fora da agenda futura: reserva integral de R$ "+pastDuePayables.toFixed(2)+" no primeiro dia, sem registrar pagamento."]:[]),
    "Simulação de referência: compras e caixa NÃO homologados; nenhuma verba é liberada.",
    "Saldo-base bancário de " + contracts.base + " não reconciliado até a data da projeção; mudanças posteriores podem alterar todo o fluxo.",
    "Faltam entradas e saídas futuras não importadas: empréstimos, investimentos, pedidos a chegar, matéria-prima sazonal, liquidação de estoque e orçamento de despesas por categoria.",
    "Valores contratuais por competência distribuídos por dia no 12M; fluxo semanal usa títulos por semana.",
  ]
  return {
    state: "simulado", authorizesPurchases: false, warnings, monthLabels: calendarMonths,
    weekly, monthly, monthlyWorst, monthlyNewPurchases, monthlyCmvByLine,monthlyDeliveriesByLine,
    monthlyNewPurchasesByLine, monthlyLedger, worstLedger, safetyFloor: floor,
    minimum13WithPurchases: Math.min(...weekly.noventa.withPurchases.slice(0,13)),
    minimum13WithoutPurchases: Math.min(...weekly.noventa.withoutPurchases.slice(0,13)),
    minimum12: Math.min(...monthly.noventa), minimumWorst12: Math.min(...monthlyWorst),
    final12: monthly.noventa[11],
  }
}
