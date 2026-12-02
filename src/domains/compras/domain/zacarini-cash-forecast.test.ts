import { describe, expect, it } from "vitest"
import { simulateHistoricalCash } from "./historical-cash-simulation"
import { buildZacariniCashForecast, type ForecastStockLine } from "./zacarini-cash-forecast"
import { cashLedgerView238, cashLedgerIncome238, cashLedgerOutflow238 } from "./cash-forecast-ledger-238"
import type { DashboardReferenceRow } from "./dashboard-zacarini-237"
import type { PartialCashSeries } from "./dashboard-cash-contracts"

const start = "2026-11-19"

function ref(codigo: string, valor: number, competencia: string | null = null): DashboardReferenceRow {
  return { codigo, valor, competencia, grupo: "caixa", dimensao: null, rotulo: codigo,
    unidade: "R$", origem_aba: "Fluxo de Caixa", origem_celula: "B9", versao: "2.3.7", situacao: "referencia" }
}

function fixtures(sales = 3000) {
  const rows: DashboardReferenceRow[] = [
    ref("minimo_caixa", 500000), ref("vendas_a_vista", .15), ref("recuperacao_vencidos_semana", .015),
    ref("fator_vendas_previstas", .9),
    ref("folha_mensal", 0), ref("encargos_mensais", 0), ref("decimo_terceiro_2026", 0),
    ref("salarios_base_2026", 0), ref("decimo_terceiro_parcela_1", 0), ref("decimo_terceiro_parcela_2", 0),
    ref("despesas_pct", 0), ref("impostos_pct", 0),
    ...[.349,.228,.31,.113].map((v,i) => ref(`curva_recebimento_faixa_${i+1}`,v)),
    ...[3,6,12,20].map((v,i) => ref(`atraso_recebimento_semanas_${i+1}`,v)),
    ...[1,2,3,4].map(i => ref(`prazo_pagamento_linha_${i}`, 47)),
    ...[1,2,3,4].map(i => ref(`dde_alvo_linha_${i}`, 60)),
  ]
  for (let m=0; m<12; m++) {
    const day = new Date(Date.UTC(2026, 10 + m, 1)).toISOString().slice(0,10)
    rows.push(ref("fluxo_meta_comercial_mes", sales, day))
    rows.push(ref("fluxo_extra_saude_mes", 0, day))
    for (const scenario of ["noventa", "plano", "historico"]) {
      rows.push(ref(`proj_faturamento_${scenario}`, sales, day))
      for (let line=1; line<=4; line++) rows.push(ref(`proj_entrega_${scenario}_linha_${line}`, 100, day))
    }
    for (let line=1; line<=4; line++) rows.push(ref(`proj_cmv_base_linha_${line}`, 50, day))
  }
  const partial: PartialCashSeries = { state: "parcial", base: "2026-11-11", openingCash: 1000000,
    warning: "Conciliação pendente.", weeklyReceivables: Array(26).fill(0), weeklyPayables: Array(26).fill(0),
    monthlyReceivables: Array(12).fill(0), monthlyPayables: Array(12).fill(0),
    receivables13: 0,payables13:0,receivables12:0,payables12:0,net12:0,lastPayablesImport:null }
  const stock: ForecastStockLine[] = [1,2,3,4].map(linha => ({ linha, estoque: 3000, cmv90: 150 }))
  return { rows, partial, stock }
}

describe("projeção de caixa Zacarini 2.3.7", () => {
  it("não calcula qualquer saldo quando falta uma premissa, carteira ou posição de estoque", () => {
    const f = fixtures()
    expect(buildZacariniCashForecast({ today:start, references:f.rows.slice(1), contracts:f.partial, stock:f.stock, overdue:0 }).state).toBe("indisponivel")
    expect(buildZacariniCashForecast({ today:start, references:f.rows, contracts:f.partial, stock:f.stock.slice(1), overdue:0 }).state).toBe("indisponivel")
    expect(buildZacariniCashForecast({ today:start, references:f.rows, contracts:{ ...f.partial, state:"indisponivel" }, stock:f.stock, overdue:0 }).state).toBe("indisponivel")
  })

  it("conserva 15% à vista e aplica a curva completa de 3/6/12/20 semanas sem recebimento duplicado", () => {
    const f = fixtures(3100)
    const result = buildZacariniCashForecast({ today:start, references:f.rows, contracts:f.partial, stock:f.stock, overdue:0 })
    expect(result.state).toBe("simulado")
    if (result.state !== "simulado") return
    // Fluxo B34: mês comercial NOV tem 31 dias (26/10 a 25/11), fator 90%.
    expect(result.weekly["noventa"].withoutPurchases[0]).toBeCloseTo(1000000 + 7*3100*.9/31*.15, 4)
    expect(result.weekly["noventa"].withoutPurchases[3] - result.weekly["noventa"].withoutPurchases[2]).toBeGreaterThan(7*3100*.9/31*.15)
    expect(result.monthly.noventa.length).toBe(12)
    expect(result.weekly.noventa.withPurchases.length).toBe(26)
  })

  it("pagamentos de compras novas só reduzem o cenário com compras, no prazo configurado", () => {
    const f = fixtures(0)
    // A referência de CMV já gera necessidade de reposição, mesmo com faturamento zero.
    const result = buildZacariniCashForecast({ today:start, references:f.rows, contracts:f.partial,
      stock:[1,2,3,4].map(linha => ({ linha, estoque:0, cmv90:150 })), overdue:0 })
    expect(result.state).toBe("simulado")
    if (result.state !== "simulado") return
    expect(result.weekly.noventa.withPurchases[4]).toBeCloseTo(result.weekly.noventa.withoutPurchases[4], 4)
    expect(result.weekly.noventa.withPurchases[8]).toBeLessThan(result.weekly.noventa.withoutPurchases[8])
    expect(result.minimum13WithoutPurchases).toBeGreaterThanOrEqual(result.minimum13WithPurchases)
  })

  it("projeções de 12 meses calculam piso e saldo final, mas nunca aprovam OTB", () => {
    const f = fixtures(3000)
    const result = buildZacariniCashForecast({ today:start, references:f.rows, contracts:f.partial, stock:f.stock, overdue:5000 })
    expect(result.state).toBe("simulado")
    if (result.state !== "simulado") return
    expect(result.minimum12).toBe(Math.min(...result.monthly.noventa))
    expect(result.final12).toBe(result.monthly.noventa.at(-1))
    expect(result.authorizesPurchases).toBe(false)
    expect(result.warnings.join(" ")).toMatch(/concilia|homolog/i)
  })

  it("expõe os quatro componentes mensais de CMV e reposição para a OTB sem duplicar o total",()=>{
    const f=fixtures(3000)
    const result=buildZacariniCashForecast({today:start,references:f.rows,contracts:f.partial,
      stock:[1,2,3,4].map(linha=>({linha,estoque:0,cmv90:150})),overdue:0})
    expect(result.state).toBe("simulado")
    if(result.state!=="simulado")return
    expect(result.monthlyCmvByLine.noventa).toHaveLength(12)
    expect(result.monthlyDeliveriesByLine.noventa).toHaveLength(12)
    expect(result.monthlyNewPurchasesByLine.noventa).toHaveLength(12)
    for(let month=0;month<12;month++){
      expect(result.monthlyCmvByLine.noventa[month]).toEqual([50,50,50,50])
      expect(result.monthlyDeliveriesByLine.noventa[month]).toHaveLength(4)
      expect(result.monthlyNewPurchasesByLine.noventa[month]).toHaveLength(4)
      expect(result.monthlyNewPurchasesByLine.noventa[month].reduce((a,b)=>a+b,0))
        .toBeCloseTo(result.monthlyNewPurchases.noventa[month],6)
    }
    expect(result.authorizesPurchases).toBe(false)
  })

  it("repete a recuperação de vencidos em valor fixo a cada semana, como Fluxo B38", () => {
    const f = fixtures(0)
    const result = buildZacariniCashForecast({ today:start, references:f.rows, contracts:f.partial,
      stock:f.stock, overdue:1000 })
    expect(result.state).toBe("simulado")
    if (result.state !== "simulado") return
    expect(result.weekly.noventa.withoutPurchases[0]).toBeCloseTo(1000015, 3)
    expect(result.weekly.noventa.withoutPurchases[1]).toBeCloseTo(1000030, 3)
  })

  it("separa salários, encargos semanais e duas parcelas reais do 13º, sem duplicar a folha", () => {
    const f = fixtures(0)
    const set = (code:string, value:number) => { f.rows.find(r => r.codigo===code)!.valor=value }
    set("salarios_base_2026", 500)
    set("encargos_mensais", 520)
    set("folha_mensal", 1020)
    set("decimo_terceiro_2026", 400)
    set("decimo_terceiro_parcela_1", 100)
    set("decimo_terceiro_parcela_2", 300)
    const result = buildZacariniCashForecast({ today:start, references:f.rows, contracts:f.partial,
      stock:f.stock, overdue:0 })
    expect(result.state).toBe("simulado")
    if (result.state !== "simulado") return
    const curve = result.weekly.noventa.withoutPurchases
    expect(curve[0]).toBeCloseTo(1000000-520*12/52,3)
    expect(curve[1]).toBeCloseTo(1000000-2*520*12/52-100,3)
    expect(curve[2]).toBeCloseTo(1000000-3*520*12/52-100-500,3)
    expect(curve[4]).toBeCloseTo(1000000-5*520*12/52-100-500-300,3)
  })

  it("segue a meta do mês comercial 26–25 e a venda extra de Saúde do Fluxo B34", () => {
    const f = fixtures(0)
    const nov = f.rows.find(r=>r.codigo==="fluxo_meta_comercial_mes"&&r.competencia==="2026-11-01")!
    nov.valor=10000000
    f.rows.find(r=>r.codigo==="fluxo_extra_saude_mes"&&r.competencia==="2026-11-01")!.valor=2559288.2193603679
    const result = buildZacariniCashForecast({today:start,references:f.rows,contracts:f.partial,stock:f.stock,overdue:0})
    expect(result.state).toBe("simulado")
    if (result.state !== "simulado") return
    const weeklySale = (10000000*.9+2559288.2193603679)*7/31
    expect(weeklySale).toBeCloseTo(2610161.8559845993,5) // Fluxo de Caixa!B34 da Zacarini
    expect(result.weekly.noventa.withoutPurchases[0]).toBeCloseTo(1000000+weeklySale*.15,3)
  })

  it("aplica o PIOR CASO CORRETO: Saúde compra pelo plano mas não recebe o extra projetado", () => {
    const f=fixtures(3100)
    f.rows.find(r=>r.codigo==="fluxo_extra_saude_mes"&&r.competencia==="2026-11-01")!.valor=930
    const result=buildZacariniCashForecast({today:start,references:f.rows,contracts:f.partial,stock:f.stock,overdue:0})
    expect(result.state).toBe("simulado")
    if(result.state!=="simulado") return
    // Novembro: 12 dias futuros, somente 15% do extra cai à vista no próprio mês.
    expect(result.monthly.noventa[0]-result.monthlyWorst[0]).toBeCloseTo(930*12/30*.15,2)
    expect(result.monthlyWorst[1]).toBeLessThan(result.monthly.noventa[1])
    expect(result.minimumWorst12).toBe(Math.min(...result.monthlyWorst))
    expect(result.authorizesPurchases).toBe(false)
  })
})


describe("Projeção 12M Zacarini 2.3.8 — razão mensal sem alterar o saldo",()=>{
  it("reconcilia os 12 meses dos quatro cenários, mantendo o mesmo fechamento do motor",()=>{
    const f=fixtures(3100)
    f.partial.monthlyReceivables=Array(12).fill(1200)
    f.partial.monthlyPayables=Array(12).fill(500)
    f.rows.find(r=>r.codigo==="despesas_pct")!.valor=.09
    f.rows.find(r=>r.codigo==="impostos_pct")!.valor=.04
    f.rows.find(r=>r.codigo==="recuperacao_vencidos_semana")!.valor=.015
    const result=buildZacariniCashForecast({
      today:start,references:f.rows,contracts:f.partial,
      stock:[1,2,3,4].map(linha=>({linha,estoque:0,cmv90:150})),overdue:2000,
    })
    expect(result.state).toBe("simulado")
    if(result.state!=="simulado")return
    for(const scenario of ["noventa","plano","historico","pior"] as const){
      const view=cashLedgerView238(result,scenario)
      expect(view,scenario).not.toBeNull()
      if(!view)continue
      expect(view.months).toHaveLength(12)
      expect(view.saldoInicial).toBeCloseTo(1000000,5)
      const reference=scenario==="pior"?result.monthlyWorst:result.monthly[scenario]
      for(let i=0;i<12;i++){
        const row=view.months[i]
        expect(row.saldoFinal,scenario+" "+i).toBeCloseTo(reference[i],2)
        expect(row.saldoInicial+cashLedgerIncome238(row)-cashLedgerOutflow238(row),
          scenario+" "+i).toBeCloseTo(row.saldoFinal,2)
      }
      expect(view.saldoInicial+view.totalRecebimentos-view.totalSaidas).toBeCloseTo(view.saldoFinal,2)
      expect(view.minimo).toBe(Math.min(...reference))
    }
    const nov=cashLedgerView238(result,"noventa")!
    expect(nov.months[0].titulosReceber).toBeGreaterThan(0)
    expect(nov.months[0].titulosPagar).toBeGreaterThan(0)
    expect(nov.months[0].despesas).toBeGreaterThan(0)
    expect(nov.months[0].impostos).toBeGreaterThan(0)
    expect(nov.months.some(r=>r.comprasNovasVencidas>0)).toBe(true)
    expect(result.authorizesPurchases).toBe(false)
  })

  it("no pior caso mantém as mesmas compras e elimina somente recebimento EXTRA de Saúde",()=>{
    const f=fixtures(3100)
    f.rows.find(r=>r.codigo==="fluxo_extra_saude_mes"&&r.competencia==="2026-11-01")!.valor=930
    const result=buildZacariniCashForecast({today:start,references:f.rows,contracts:f.partial,stock:f.stock,overdue:0})
    expect(result.state).toBe("simulado")
    if(result.state!=="simulado")return
    const normal=cashLedgerView238(result,"noventa")!
    const worst=cashLedgerView238(result,"pior")!
    expect(worst.months[0].extraSaudeNaoRecebido).toBeCloseTo(930*12/30*.15,2)
    for(let i=0;i<12;i++){
      expect(worst.months[i].comprasNovasVencidas).toBeCloseTo(normal.months[i].comprasNovasVencidas,5)
      expect(worst.months[i].titulosPagar).toBeCloseTo(normal.months[i].titulosPagar,5)
    }
    expect(worst.saldoFinal).toBeCloseTo(result.monthlyWorst[11],2)
    expect(worst.saldoFinal).toBeLessThan(normal.saldoFinal)
  })

  it("impede exibição do razão se o saldo, um mês ou uma rubrica for adulterado",()=>{
    const f=fixtures()
    const result=buildZacariniCashForecast({today:start,references:f.rows,contracts:f.partial,stock:f.stock,overdue:0})
    expect(result.state).toBe("simulado")
    if(result.state!=="simulado")return
    const original=result.monthlyLedger.noventa[0]
    expect(cashLedgerView238(result,"noventa")).not.toBeNull()
    result.monthlyLedger.noventa[0]={...original,saldoFinal:original.saldoFinal+5}
    expect(cashLedgerView238(result,"noventa")).toBeNull()
    result.monthlyLedger.noventa[0]={...original,mes:"2025-09-01"}
    expect(cashLedgerView238(result,"noventa")).toBeNull()
    result.monthlyLedger.noventa[0]={...original,titulosPagar:Number.NaN}
    expect(cashLedgerView238(result,"noventa")).toBeNull()
  })
})

describe("simulação sazonal independente de metas futuras",()=>{
 const history=Array.from({length:12},(_,i)=>new Date(Date.UTC(2025,10+i,1)).toISOString().slice(0,10)).flatMap(mes=>[1,2,3,4].flatMap(linha=>["vendido","saida"].map(visao=>({mes,linha,visao,venda_bruta:visao==="vendido"?1000:500,cmv:300,registros:5}))))
 it("usa saídas e CMV históricos sem preencher as referências ou autorizar compras",()=>{
  const f=fixtures()
  const refs=f.rows.filter(r=>r.competencia===null)
  const result=simulateHistoricalCash({today:start,references:refs,contracts:f.partial,stock:f.stock,overdue:100},history,"2026-10-01")
  expect(result.state).toBe("simulado")
  if(result.state!=="simulado")return
  expect(result.rows).toHaveLength(12)
  expect(result.rows[0]).toMatchObject({month:"2026-11-01",sourceMonth:"2025-11-01",sold:4000,delivered:2000,cmv:1200})
  expect(result.rows[0].ledger.recebimentosVendas).toBeCloseTo(2000*12/30*.15,4)
  expect(result.rows.reduce((s,r)=>s+r.ledger.recuperacaoVencidos,0)).toBeLessThanOrEqual(100.000001)
  expect(result.authorizesPurchases).toBe(false)
  expect(refs.every(r=>r.competencia===null)).toBe(true)
  for(const row of result.rows)expect(row.ledger.saldoInicial+cashLedgerIncome238(row.ledger)-cashLedgerOutflow238(row.ledger)).toBeCloseTo(row.ledger.saldoFinal,2)
 })
 it("não inventa caixa, histórico incompleto nem curva de recebimento",()=>{
  const f=fixtures()
  const input={today:start,references:f.rows,contracts:f.partial,stock:f.stock,overdue:0}
  expect(simulateHistoricalCash(input,history.slice(1),"2026-10-01").state).toBe("indisponivel")
  expect(simulateHistoricalCash({...input,contracts:{...f.partial,state:"indisponivel"}},history,"2026-10-01").state).toBe("indisponivel")
  expect(simulateHistoricalCash({...input,references:[]},history,"2026-10-01").state).toBe("indisponivel")
 })
})

it("inclui títulos vencidos uma única vez em cada cenário, no primeiro dia",()=>{
 const f=fixtures(3000),input={today:start,references:f.rows,contracts:f.partial,stock:f.stock,overdue:0}
 const baseline=buildZacariniCashForecast(input)
 const stressed=buildZacariniCashForecast({...input,pastDuePayables:3300848.10})
 expect(stressed.state).toBe("simulado")
 if(baseline.state!=="simulado"||stressed.state!=="simulado")throw Error("cenário indisponível")
 for(const s of ["noventa","plano","historico"] as const){
  expect(stressed.monthlyLedger[s][0].titulosPagar-baseline.monthlyLedger[s][0].titulosPagar).toBeCloseTo(3300848.10,2)
  for(let i=1;i<12;i++)expect(stressed.monthlyLedger[s][i].titulosPagar).toBeCloseTo(baseline.monthlyLedger[s][i].titulosPagar,2)
  for(let i=0;i<12;i++)expect(baseline.monthly[s][i]-stressed.monthly[s][i]).toBeCloseTo(3300848.10,2)
  expect(baseline.weekly[s].withoutPurchases[0]-stressed.weekly[s].withoutPurchases[0]).toBeCloseTo(3300848.10,2)
 }
 expect(buildZacariniCashForecast({...input,pastDuePayables:null}).state).toBe("indisponivel")
})
