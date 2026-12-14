import { PURCHASE_BUYER_SHARE } from "./purchase-budget-policy"
import {existingOrderReserve2314,type OrderReserve2314} from "./otb-existing-order-reserve-2314"
import type {OtbDeliveryCalendar238} from "./otb-manual-calendar-238"
import { calculateOtb, type OtbResult, type OtbSubgroupInput, type OtbTriple } from "./otb-calculation"
import { calculateWorstCaseOtbCaps, type OtbWorstCashResult } from "./otb-cash-projection"
import { dashboardReference, type DashboardReferenceRow } from "./dashboard-zacarini-237"
import type { OtbSubgroupPreview } from "./otb-subgroup-preview"
import type { CashForecastResult } from "./zacarini-cash-forecast"
import { matchOtbOrders238, type OtbOrderSource238 } from "./otb-order-source-238"
import { tiedSalesForSubgroup238, type OtbTiedSales238 } from "./otb-manual-calendar-238"
import { calculateFreeCashForOtb238, type OtbFreeCash238 } from "./otb-free-cash-reconciliation-238"

/**
 * Executa AUTOMATICAMENTE a OTB no modo demonstrativo operacional com dados do
 * Supabase. Reproduz a sequência da Zacarini 2.3.8:
 * estoque/produção -> necessidade 3M -> vencimentos por linha (615:632)
 * -> limite do pior caso (638:640/652) -> rateio OTB (S:AO).
 *
 * Este contrato é INFORMATIVO e NÃO confere autorização, alçada, pedidos
 * anteriores, compras gravadas, vendas casadas, conciliação bancária ou
 * aprovação financeira. Tais lacunas permanecem visíveis, nunca são
 * silenciosamente convertidas em valores aprovados.
 */
export type OtbAutomaticReference238 =
  | {state:"indisponivel";reason:string;authorizesPurchases:false}
  | {
      state:"referencia_parcial"
      authorizesPurchases:false
      result:OtbResult
      cash:OtbWorstCashResult
      /** Projeção 12M!C630:N632: gerada pelas necessidades já realimentadas. */
      cumulativeDues:readonly (readonly number[])[]
      freeCashReconciliation:OtbFreeCash238
      existingOrderReserve?:Extract<OrderReserve2314,{state:"calculado"}>
      firstDueMonth?:string|null
      excludedSubgroups:string[]
      mpMethod:"PRODUCAO_P_MULTIPLICADA_H12_ESTOQUE_MP_COM_PEDIDOS"
      rawMaterialNeeds:OtbTriple<number>
      mpPriorOrders:number
      mpRecorded:OtbTriple<number>
      orderSummary:{items:number;pending:number;unmappedItems:number;unmappedValue:number;
        matchedSubgroups:number;unmatchedSubgroups:number;unmatchedPending:number;
        unmappedTop:readonly {code:string;description:string;items:number;pending:number}[]}
      limitations:readonly string[]
    }

export type AutomaticInput238 = {
  baseDate:string
  preview:OtbSubgroupPreview|null
  forecast:CashForecastResult
  references:readonly DashboardReferenceRow[]
  orders?:OtbOrderSource238|null
  tiedSales?:OtbTiedSales238|null
  existingOrderCalendar?:OtbDeliveryCalendar238
}

const DAY=86400000
const isoMs=(s:string)=>Date.parse(s+"T00:00:00.000Z")
const dateAt=(ms:number)=>new Date(ms).toISOString().slice(0,10)
function nextMonth(date:string,offset:number):string{
  const [year,month]=date.split("-").map(Number)
  return new Date(Date.UTC(year,month-1+offset,1)).toISOString().slice(0,10)
}
function endMonthMs(date:string):number{
  const [year,month]=date.split("-").map(Number)
  return Date.UTC(year,month,0)
}
function validAmount(n:unknown):n is number {
  return typeof n==="number"&&Number.isFinite(n)&&n>=0&&n<=1e12
}
const unavailable=(reason:string):OtbAutomaticReference238=>({state:"indisponivel",reason,authorizesPurchases:false})

/** Zacarini 'Projeção 12M'!C615:N626: divide os valores de compras
 * uniformemente pelos dias do mês original deslocados pelo prazo de
 * pagamento da linha. C630:N632 acumulam por mês de vencimento.
 */
export function buildZacarini238CumulativeDues(input:{
  forecastMonths:readonly string[]
  otbMonths:readonly string[]
  needsByMonthLine:readonly (readonly number[])[]
  paymentDays:readonly number[]
}):[number[],number[],number[]] {
  const {forecastMonths,otbMonths,needsByMonthLine,paymentDays}=input
  if(forecastMonths.length!==12||otbMonths.length!==3||needsByMonthLine.length!==3||
     paymentDays.length!==4||forecastMonths.some((m,i)=>m!==nextMonth(forecastMonths[0],i))||
     otbMonths.some((m,i)=>m!==nextMonth(forecastMonths[0],i+1))||
     paymentDays.some(n=>!Number.isSafeInteger(n)||n<0||n>365)||
     needsByMonthLine.some(row=>row.length!==4||row.some(n=>!validAmount(n)))){
    throw new RangeError("Calendário, vencimentos ou necessidades da Projeção 12M incompletos.")
  }
  return otbMonths.map((purchasingMonth,monthIndex)=>{
    const windowStart=isoMs(purchasingMonth)
    const windowEnd=endMonthMs(purchasingMonth)
    const days=(windowEnd-windowStart)/DAY+1
    const dueByMonth=forecastMonths.map(month=>{
      const from=isoMs(month)
      const to=endMonthMs(month)
      return needsByMonthLine[monthIndex].reduce((sum,amount,line)=>{
        const first=windowStart+paymentDays[line]*DAY
        const last=windowEnd+paymentDays[line]*DAY
        const intersection=Math.max(0,Math.floor((Math.min(last,to)-Math.max(first,from))/DAY)+1)
        return sum+amount*intersection/days
      },0)
    })
    return dueByMonth.map((_,index)=>dueByMonth.slice(0,index+1).reduce((s,n)=>s+n,0))
  }) as [number[],number[],number[]]
}

/** Apenas a prévia; NUNCA usar o retorno para gravar aprovações no sistema. */
export function buildOtbAutomaticReference238(input:AutomaticInput238):OtbAutomaticReference238 {
  const {baseDate,preview,forecast,references,orders,tiedSales}=input
  const baseMs=isoMs(baseDate)
  if(!/^20\d{2}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(baseDate)||
    !Number.isFinite(baseMs)||dateAt(baseMs)!==baseDate)return unavailable("Data-base inválida.")
  if(forecast.state!=="simulado"||!preview||preview.state!=="calculado") {
    return unavailable("Projeção 12M ou subgrupos ainda não calculados pelas fontes do Supabase.")
  }
  if(!orders||orders.state!=="conectado"||orders.base!==baseDate){
    return unavailable(orders?.state==="indisponivel"?orders.reason:
      "Carteira de pedidos não conciliada; a OTB não pode presumir saldo pendente igual a zero.")
  }
  // U/AD/AM são zero somente quando a consulta Master auditada voltou
  // CONECTADA e sem lançamentos, como na planilha Zacarini. Uma fonte
  // ausente não é um lançamento de valor zero.
  const expectedTiedStart=nextMonth(baseDate,1)
  if(!tiedSales||tiedSales.state!=="conectado"||tiedSales.start!==expectedTiedStart){
    return unavailable("Vendas casadas U/AD/AM não confirmadas no Supabase para a competência; não presumir zero.")
  }
  const groupMatch=matchOtbOrders238(orders,preview.rows.map(row=>row.name))
  // Linhas 5 e 6 são despesas/investimentos, não mercadorias de estoque.
  // Só as retiramos da pendência física quando a agenda cobre a mesma
  // carteira inteira. A reserva financeira continua incluindo essas parcelas.
  const calendar=input.existingOrderCalendar
  const calendarCoversOrders=calendar?.state==="conectado"&&calendar.base===baseDate&&
    calendar.itemCount===orders.items&&Math.abs(calendar.pendingValue-orders.pending)<=0.01
  const nonStock=calendarCoversOrders?groupMatch.unmatched.filter(g=>/^[56]\./.test(g.name)):[]
  const unmatched=groupMatch.unmatched.filter(g=>!nonStock.includes(g))
  const unmatchedPending=unmatched.reduce((s,g)=>s+g.prior,0)
  const matched=(name:string)=>groupMatch.matched.get(name)
  const otbMonths=[nextMonth(baseDate,1),nextMonth(baseDate,2),nextMonth(baseDate,3)] as const
  if(preview.months.some((month,i)=>month!==otbMonths[i])||
     forecast.monthLabels.length!==12||forecast.monthLabels.some((m,i)=>m!==nextMonth(baseDate,i))||
     !Array.isArray(forecast.monthlyWorst)||forecast.monthlyWorst.length!==12||
     forecast.monthlyWorst.some(value=>!Number.isFinite(value))||
     !Array.isArray(forecast.monthlyCmvByLine?.noventa)||forecast.monthlyCmvByLine.noventa.length!==12||
     forecast.monthlyCmvByLine.noventa.some(row=>row.length!==4||row.some(v=>!validAmount(v)))){
     return unavailable("Série financeira mensal ou competências de estoque não coincidem.")
  }
  // OTB!B11: extra da diretoria é um parâmetro, não parte da abertura.
  const selectedBuffer=dashboardReference(references,"otb_caixa_extra_diretoria",null).valor
  const cashBuffer=selectedBuffer??0
  if(!validAmount(cashBuffer))return unavailable("Caixa extra da diretoria inválido.")
  const terms=[1,2,3,4].map(i=>dashboardReference(references,`prazo_pagamento_linha_${i}`,null).valor)
  if(terms.some(x=>x===null||!Number.isSafeInteger(x)||x<0||x>365)) {
    return unavailable("Prazos por linha da Projeção 12M ausentes ou inválidos.")
  }
  // A fórmula da referência 2.3.8 usa H12=1 para converter CMV de
  // produção própria em necessidade de MP. Fator financeiro de 1,3 em
  // outro relatório NÃO substitui esta regra. Mostra claramente a origem.
  const mpConsumption=dashboardReference(references,"otb_mp_consumo",null).valor
  const factorConsumption238=mpConsumption??1
  if(!validAmount(factorConsumption238)||factorConsumption238>1)return unavailable("Fator de consumo da matéria-prima inválido.")
  const mpCandidates=preview.rows.filter(row=>row.line===1&&
    row.name.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLocaleUpperCase("pt-BR").includes("MATERIA PRIMA"))
  if(mpCandidates.length!==1) return unavailable("Subgrupo de matéria-prima não identificado unicamente.")
  const mp=mpCandidates[0]
  if(mp.kind!=="S"||mp.targets.length!==3||mp.targets.some(t=>!validAmount(t.days))) {
    return unavailable("DDE de matéria-prima incompleto.")
  }
  const sourceProduction=preview.rows.filter(row=>row.kind==="P")
  if(!sourceProduction.length||sourceProduction.some(row=>row.months===null||
    row.months.length!==3||row.months.some(m=>!validAmount(m.forecastCost)))) {
    return unavailable("Projeção de produção própria P incompleta; não estimar matéria-prima como zero.")
  }
  const rawProduction=[0,1,2].map(i=>sourceProduction.reduce((sum,r)=>sum+r.months![i].forecastCost,0))
  // BQ/BR/BS173: a MP herda o CMV/dia futuro de cada grupo P.
  // Não extrapolar a participação da produção no CMV total (muda o mix sazonal).
  const mpForwardDaily=rawProduction.map((_,i)=>sourceProduction.reduce((sum,row)=>{
    const daily=row.months![i].forwardDailyCost
    return validAmount(daily)?sum+daily:NaN
  },0))
  if(mpForwardDaily.some(v=>!validAmount(v)))return unavailable("CMV diário futuro da produção própria incompleto.")
  // OTB!I173/J173: posição de MP + núcleos/premix (M) e todos os pedidos
  // anteriores ainda pendentes desses subgrupos. Excluir Segurar/Cancelar
  // já é responsabilidade da RPC, não há desconto implícito de recebimento.
  const rawGroups=[mp,...preview.rows.filter(row=>row.kind==="M")]
  const mpPriorOrders=rawGroups.reduce((sum,row)=>sum+(matched(row.name)?.prior??0),0)
  const mpRecorded:[number,number,number]=[0,1,2].map(i=>rawGroups.reduce((sum,row)=>
    sum+(matched(row.name)?.recorded[i]??0),0)) as [number,number,number]
  const initialMpOpening=mp.stockCost+preview.rows.filter(row=>row.kind==="M")
    .reduce((sum,row)=>sum+row.stockCost,0)+mpPriorOrders
  const mpCurrentCosts:number[]=[]
  const mpTargetStocks:number[]=[]
  for(let monthIndex=0;monthIndex<3;monthIndex++){
    const currentCost=rawProduction[monthIndex]*factorConsumption238
    const target=mp.targets[monthIndex].days*mpForwardDaily[monthIndex]*factorConsumption238
    if(![currentCost,target].every(validAmount))return unavailable("Projeção de matéria-prima inválida.")
    mpCurrentCosts.push(currentCost)
    mpTargetStocks.push(target)
  }
  /** OTB!AA/AJ173 usa T/AC173 (liberação REAL), não S/AB173
   * (necessidade teórica). Em cenários de caixa restrito, a falta de MP
   * do mês anterior deve elevar a necessidade do mês seguinte.
   */
  function calculateMpNeedsWithCaps(cashCaps?:readonly number[]):number[]{
    let opening=initialMpOpening
    return mpCurrentCosts.map((currentCost,i)=>{
      const need=Math.max(0,currentCost+mpTargetStocks[i]-opening)
      const released=cashCaps?Math.min(need,cashCaps[i]):need
      opening=Math.max(0,opening+released-currentCost)
      return need
    })
  }
  let mpNeeds=calculateMpNeedsWithCaps()
  const mpTiedSales=[0,1,2].map(i=>rawGroups.reduce((total,row)=>
    total+tiedSalesForSubgroup238(tiedSales,row.name,otbMonths)[i],0)) as [number,number,number]
  const missing:string[]=[]
  const merchandise:OtbSubgroupInput[]=[]
  const dueNeedBySubgroup=new Map<string,number[]>()
  for(const row of preview.rows){
    if(row.kind!=="S"||row===mp)continue
    if(!row.months||row.months.length!==3||row.curveAShare===null||
       !Number.isFinite(row.curveAShare)||row.curveAShare<0||row.curveAShare>1||
       row.months.some((m,i)=>m.month!==otbMonths[i]||!validAmount(m.forecastCost)||
         !validAmount(m.targetStock)||!validAmount(m.need))){
      missing.push(`${row.line} · ${row.name}`)
      continue
    }
    const order=matched(row.name)
    const priorOrders=order?.prior??0
    // OTB!S/AB/AK: simular necessidade física mês a mês com J48 real.
    let opening=row.stockCost+priorOrders
    const needs:number[]=[]
    for(const m of row.months){
      const need=Math.max(0,m.forecastCost+m.targetStock-opening)
      needs.push(need)
      opening=Math.max(0,opening+need-m.forecastCost)
    }
    dueNeedBySubgroup.set(`${row.line}\0${row.name}`,needs)
    merchandise.push({
      line:`Linha ${row.line}`,name:row.name,kind:"S",
      openingStock:row.stockCost,priorOrders,
      forecastCost:row.months.map(m=>m.forecastCost) as unknown as OtbTriple<number>,
      targetStock:row.months.map(m=>m.targetStock) as unknown as OtbTriple<number>,
      curveAShare:row.curveAShare,
      alreadyRecorded:(order?.recorded??[0,0,0]) as OtbTriple<number>,
      // OTB!U/AD/AM são entradas manuais no XLSX; não existem
      // autorizações de venda casada integradas na carteira.
      tiedSalesApproved:tiedSalesForSubgroup238(tiedSales,row.name,otbMonths),
    })
  }
  if(!merchandise.length)return unavailable("Nenhum subgrupo S com DDE, CMV e curva ABC completos.")
  const coveredTied=new Set([...rawGroups.map(r=>r.name),...merchandise.map(r=>r.name)])
  if(tiedSales.rows.some(r=>r.amount>0&&!coveredTied.has(r.name)))return unavailable("Há vendas casadas sem correspondência segura no cálculo da OTB; revisar cadastro antes de simular.")
  const needsByMonthLine=(rawNeeds:readonly number[])=>[0,1,2].map(index=>{
    // Projeção 12M!B615:B626 soma necessidade integral + vendas casadas.
    const lineNeeds=[rawNeeds[index]+mpTiedSales[index],0,0,0]
    for(const row of merchandise){
      const line=Number(row.line.slice(6))-1
      if(!Number.isInteger(line)||line<0||line>3)return [] // inválido: validação abaixo
      const needs=dueNeedBySubgroup.get(`${line+1}\0${row.name}`)
      if(!needs) return []
      lineNeeds[line]+=needs[index]+row.tiedSalesApproved[index]
    }
    return lineNeeds.map(v=>Math.max(0,v))
  })
  const reserve=input.existingOrderCalendar?existingOrderReserve2314(input.existingOrderCalendar,baseDate,forecast.monthLabels):null
  if(reserve?.state==="indisponivel")return unavailable(reserve.reason)
  let firstDueMonth:string|null=null
  let caps!:OtbWorstCashResult
  let cumulativeDues:readonly (readonly number[])[]=[]
  let result!:OtbResult
  let freeCashReconciliation:OtbFreeCash238
  try{
    // Recalcula MP e mercadorias até os vencimentos ficarem compatíveis com
    // a verba efetivamente liberada de cada mês. Fator de caixa e necessidade
    // dependem um do outro; em caso de não convergência, falhar fechado.
    freeCashReconciliation=calculateFreeCashForOtb238(forecast,terms as number[])
    let converged=false
    for(let iteration=0;iteration<40;iteration++){
      const monthLines=needsByMonthLine(mpNeeds)
      if(monthLines.some(row=>row.length!==4||row.some(v=>!validAmount(v)))){
        return unavailable("Necessidades por linha inválidas.")
      }
      const dues=buildZacarini238CumulativeDues({
        forecastMonths:forecast.monthLabels,otbMonths,
        needsByMonthLine:monthLines,paymentDays:terms as number[],
      })
      cumulativeDues=dues
      firstDueMonth=forecast.monthLabels[dues[0].findIndex(v=>v>0)]??null
      caps=calculateWorstCaseOtbCaps({
        source:"PROJECAO_12M_SOSAL_ESTIMATIVA_238",
        forecastStart:forecast.monthLabels[0],
        cashBuffer,
        worstFreeCash:freeCashReconciliation.freeCashForOtb.map((v,i)=>v-(reserve?.state==="calculado"?reserve.cumulative[i]:0)),
        monthlyNeeds:monthLines.map(row=>row.reduce((total,value)=>total+value,0)),
        cumulativeDues:dues,
      })
      const updated=calculateMpNeedsWithCaps(caps.cashCaps)
      if(updated.some(value=>!validAmount(value))){
        return unavailable("Matéria-prima sem projeção física verificável.")
      }
      const candidate=calculateOtb({
        source:"OTB_SOSAL_PREVIA_NAO_HOMOLOGADA_ZACARINI_2314",
        baseDate,months:otbMonths,cashCaps:caps.cashCaps,
        mpNeeds:[mpNeeds[0],mpNeeds[1],mpNeeds[2]],mpRecorded,mpTiedSales,
        buyerShare:PURCHASE_BUYER_SHARE,subgroups:merchandise,
        materialBuyer:{line:"Linha 1",name:mp.name,openingStock:initialMpOpening,forecastCost:[mpCurrentCosts[0],mpCurrentCosts[1],mpCurrentCosts[2]],
          targetStock:[mpTargetStocks[0],mpTargetStocks[1],mpTargetStocks[2]]},
      })
      const currentNeeds=new Map<string,number[]>()
      candidate.months.forEach((month,i)=>month.subgroups.forEach(row=>{
        const key=row.line.slice(6)+"\0"+row.name
        const values=currentNeeds.get(key)??[]
        values[i]=row.need
        currentNeeds.set(key,values)
      }))
      const sameMerchandise=[...currentNeeds].every(([key,values])=>
        values.every((value,i)=>Math.abs(value-(dueNeedBySubgroup.get(key)?.[i]??NaN))<0.001))
      if(sameMerchandise&&updated.every((value,i)=>Math.abs(value-mpNeeds[i])<0.001)){
        result=candidate
        converged=true
        break
      }
      for(const [key,values] of currentNeeds)dueNeedBySubgroup.set(key,values)
      mpNeeds=updated
    }
    if(!converged)return unavailable(
      "OTB: trava de caixa e necessidades de MP e mercadorias não convergiram.")
  }catch(error){
    return unavailable(error instanceof Error?error.message:"Não foi possível calcular a trava da Projeção 12M.")
  }
  const mpTriple:OtbTriple<number>=[mpNeeds[0],mpNeeds[1],mpNeeds[2]]
  return {
    state:"referencia_parcial",authorizesPurchases:false,result,cash:caps,cumulativeDues,
    freeCashReconciliation,firstDueMonth,
    ...(reserve?.state==="calculado"?{existingOrderReserve:reserve}:{}),
    mpMethod:"PRODUCAO_P_MULTIPLICADA_H12_ESTOQUE_MP_COM_PEDIDOS",
    rawMaterialNeeds:mpTriple,mpPriorOrders,mpRecorded,
    orderSummary:{
      items:orders.items,pending:orders.pending,
      unmappedItems:orders.unmappedItems,unmappedValue:orders.unmappedValue,
      matchedSubgroups:groupMatch.matched.size,
      unmatchedSubgroups:unmatched.length,unmatchedPending,
      unmappedTop:orders.unmappedTop,
    },
    excludedSubgroups:missing,
    limitations:[
      "Saldo pendente J48/J173 e gravados V48/V173 dos pedidos ainda em aberto agora vêm da carteira real do Supabase. Recebimentos futuros e pedidos já totalmente recebidos não estão disponíveis na fotografia.",
      "Pedidos de MP e de núcleos/premix classificados foram incluídos na abertura da matéria-prima, sem presunção de chegada futura.",
      `OTB!U/AD/AM: vendas casadas carregadas do cadastro Master (${tiedSales.entries} lançamento(s), R$ ${tiedSales.total.toFixed(2)}); ausência de lançamento confirmado vale zero, como na planilha 2.3.8.`,
      `${orders.unmappedItems} itens, R$ ${orders.unmappedValue.toFixed(2)}, sem subgrupo identificado; não foram imputados em nenhuma linha.`,
      ...(unmatched.length?[`${unmatched.length} grupo(s) da carteira não tiveram correspondência segura com a posição de estoque. Pendência R$ ${unmatchedPending.toFixed(2)}.`]:[]),
      ...(nonStock.length?[`${nonStock.length} grupos de despesas/investimentos (R$ ${nonStock.reduce((s,g)=>s+g.pending,0).toFixed(2)}) não compõem o estoque das linhas 1 a 4; permanecem na agenda de pagamentos e reserva financeira.`]:[]),
      `A trava de caixa desconta o mínimo de R$ ${freeCashReconciliation.safetyFloor.toLocaleString("pt-BR",{minimumFractionDigits:2})} e devolve R$ ${freeCashReconciliation.returnedPaymentsTotal.toLocaleString("pt-BR",{minimumFractionDigits:2})} de compras previstas que a OTB recalcula, evitando dupla contagem (Projeção 12M!607:613).`,
      ...(reserve?.state==="calculado"?["Cenário conservador: reserva R$ "+reserve.total.toFixed(2)+" de parcelas de pedidos existentes no horizonte. Pode haver sobreposição com títulos a pagar; nenhum candidato foi abatido automaticamente."]:[]),
      "O saldo do pior caso é simulação com referências financeiras, não saldo bancário homologado. A programação de pagamentos replica os prazos por linha da Zacarini.",
      ...(missing.length?[`${missing.length} subgrupo(s) S incompleto(s) excluído(s); valores são parciais.`]:[]),
    ],
  }
}
