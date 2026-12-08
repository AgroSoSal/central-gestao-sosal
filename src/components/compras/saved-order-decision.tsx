import {loadOtbSnapshot} from "@/domains/compras/server/load-otb-snapshot"
import {attendanceOtbReference} from "@/domains/compras/domain/attendance-otb-reference"
import {attendanceCashPreview2314,readAttendanceProjectedCosts,selectedDailyCost2314} from "@/domains/compras/domain/attendance-finance-2314"
import {buyerDecisionReference,simulatePurchaseDecision,type BuyerCommitment} from "@/domains/compras/domain/automatic-purchase-preview"
import {forecastPurchasePayments} from "@/domains/compras/domain/purchase-payment-forecast"
import type {createSupabaseServerClient} from "@/lib/supabase/server"
type Client=NonNullable<Awaited<ReturnType<typeof createSupabaseServerClient>>>
type Item={produto_codigo:string;quantidade:number|string;custo_unitario:number|string;desconto_percentual:number|string;condicao_pagamento?:string|null;chegada_prevista?:string|null}
type Quote={id:number;filial:string;itens:Item[];total:number|string;criado_em:string}
const money=new Intl.NumberFormat("pt-BR",{style:"currency",currency:"BRL"})
const cent=(v:number)=>Math.round(v*100)
function amount(i:Item){return cent(Number(i.quantidade)*Number(i.custo_unitario)*(1-Number(i.desconto_percentual)/100))/100}
export async function SavedOrderDecision({client,quote,competencia}:{client:Client;quote:Quote;competencia:string}){
 try{
  const snapshot=await loadOtbSnapshot(client)
  const source=snapshot.automaticReference
  if(source.state!=="referencia_parcial")return <Pending reason={source.reason}/>
  const month=source.result.months.find(m=>m.month===competencia)
  if(!month)return <Pending reason="Competência do pedido fora da janela calculada da OTB."/>
  const base=snapshot.todayISO,codes=quote.itens.map(i=>i.produto_codigo)
  const [projected,commitments]=await Promise.all([
   client.rpc("fn_compras_atendimento_cmv_2314",{p_data_base:base,p_codigos:codes}),
   client.rpc("fn_gestao_pedido_interno_compromissos",{p_inicio:competencia,p_fim:competencia})
  ])
  const costs=readAttendanceProjectedCosts(projected.data,projected.error)
  const groupItems=quote.itens.map(i=>{
   const match=costs.filter(c=>c.code===i.produto_codigo)
   const group=match.length===1?match[0].group:null
   const line=group?Number(group.match(/^([1-4])\./)?.[1]):NaN
   return {code:i.produto_codigo,group,line,value:amount(i)}
  })
  const total=Number(quote.total)
  const known=groupItems.every(i=>i.group&&Number.isInteger(i.line)&&i.line>=1&&i.line<=4)&&new Set(codes).size===codes.length&&groupItems.reduce((sum,i)=>sum+cent(i.value),0)===cent(total)
  const byLine=[1,2,3,4].map(line=>({line,value:groupItems.filter(i=>i.line===line).reduce((sum,i)=>sum+cent(i.value),0)/100}))
  const raw=!commitments.error&&Array.isArray(commitments.data)?commitments.data as BuyerCommitment[]:null
  const coverage=attendanceOtbReference(source,base)
  const complete=coverage.state==="referencia"&&coverage.complete
  const original=buyerDecisionReference(month,raw,complete)
  // O pedido gravado já compõe os compromissos internos. Na comparação
  // retiramos somente o próprio valor, para não deduzir duas vezes.
  // Se a classificação ou o valor não conciliar, o saldo fica pendente.
  const canRemove=known&&original&&byLine.every(l=>cent(original.lines.find(x=>x.line===l.line)?.committed??-1)>=cent(l.value))
  const other=canRemove?byLine.map(l=>({competencia,linha:l.line,valor:(cent(original.lines.find(x=>x.line===l.line)!.committed)-cent(l.value))/100})):null
  const reference=buyerDecisionReference(month,other,complete)
  const cash=attendanceCashPreview2314(snapshot.forecast,snapshot.plannedSource,base,source.firstDueMonth??null)
  const first=quote.itens[0]
  const terms=first?.condicao_pagamento??null,arrival=first?.chegada_prevista??null
  const sameTerms=!!terms&&!!arrival&&quote.itens.every(i=>i.condicao_pagamento===terms&&i.chegada_prevista===arrival)
  const orderDate=new Intl.DateTimeFormat("sv-SE",{timeZone:"America/Campo_Grande",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date(quote.criado_em))
  const payment=sameTerms?forecastPurchasePayments({orderDate,baseDate:base,paymentTerms:terms,pendingQuantity:quote.itens.reduce((sum,i)=>sum+Number(i.quantidade),0),pendingValue:total,decision:"Aprovado",followUpArrival:arrival}):null
  const otherPending=!!other?.some(c=>Number(c.valor)>0)
  const limits=reference&&!otherPending&&cash&&payment?.status==="projetado"&&payment.installments.every(p=>p.dueDate>=base&&p.dueDate<=cash.endDate)?cash.limits:null
  const warnings=[
   ...(!known?["Classificação ou total dos itens não conciliados com a previsão por SKU."]:[]),
   ...(!canRemove?["Não foi possível retirar com segurança o próprio compromisso do saldo."]:[]),
   ...(otherPending?["Outros compromissos internos ainda não incorporados à agenda de caixa. K24 pendente."]:[]),
   ...(!sameTerms||payment?.status!=="projetado"||payment.conditionSource!=="fornecida"?["Condições ou datas de pagamento incompletas."]:[]),
   ...(quote.filial==="REDE"?["Pedido de rede exige tratamento por filial para liberação e vínculo."]:[]),
   ...(competencia!==source.result.months[0].month?["Competência fora do primeiro mês da OTB; revisar replanejamento."]:[]),
  ]
  const result=simulatePurchaseDecision({
   tipo:"Mercadoria",valor:total,
   diasPMP:payment?.paymentDays.length?payment.paymentDays.reduce((s,d)=>s+d,0)/payment.paymentDays.length:null,
   custoDiarioPrevisto:known?selectedDailyCost2314(groupItems,costs):null,
   primeiroVencimento:payment?.installments.map(p=>p.dueDate).sort()[0]??null,
   primeiraDataLiberada:cash?.firstDueMonth??null,
   parcelas:payment?.installments.map(p=>({vencimento:p.dueDate,valor:p.amount}))??[],
   limitesAcumulados:limits,
   verbasPorLinha:reference&&known?byLine.filter(l=>l.value>0).map(l=>({linha:String(l.line),valor:l.value,saldo:reference.lines.find(x=>x.line===l.line)?.available??null})):null,
   quantidadeOrfa:false,itensInvalidos:false,
  },reference,warnings)
  return <section className="erp-surface space-y-4 rounded-2xl p-6" aria-label="Reavaliação automática OTB">
   <div><h2 className="text-xl font-bold">Decisão automática · simulação do pedido gravado</h2><p className="mt-2 text-sm text-muted-foreground">Data-base {base} · competência {competencia.slice(0,7)} · cálculo atualizado no servidor, sem gravar aprovação ou reserva.</p></div>
   <p role="status" className="rounded-lg border p-3 font-semibold">{result.state==="passaria"?"Passaria nas regras":result.state==="bloquearia"?"Bloquearia nas regras calculadas":"Exige análise"}</p>
   {reference&&<div className="overflow-x-auto"><table className="erp-table w-full min-w-[640px] text-sm"><thead><tr>{["Linha","Verba comprador","Outros compromissos","Saldo antes","Pedido","Saldo depois"].map(h=><th key={h} className="p-2 text-left">{h}</th>)}</tr></thead><tbody>{reference.lines.filter(l=>byLine.some(x=>x.line===l.line&&x.value>0)).map(l=>{const value=byLine.find(x=>x.line===l.line)!.value;return <tr key={l.line}><td className="p-2">{l.line}</td>{[l.budget,l.committed,l.available,value,l.available-value].map((v,i)=><td key={i} className="p-2 tabular-nums">{money.format(v)}</td>)}</tr>})}</tbody></table></div>}
   {result.checks.validacoes.map(c=><p key={c.celula} className="rounded-lg border p-3 text-xs"><strong>{c.celula} · {c.estado==="ok"?"Atende":c.estado==="erro"?"Não atende":c.estado==="pendente"?"Pendente":"Não se aplica"}</strong> — {c.texto}</p>)}
   {result.warnings.map(w=><p className="text-xs text-amber-500" key={w}>{w}</p>)}
   <p className="text-xs text-muted-foreground">Esta prévia não substitui aprovação manual. Recarregue para recalcular. Não certifica caixa nem autoriza lançamento SISCOM.</p>
  </section>
 }catch{return <Pending reason="Fontes da OTB indisponíveis nesta consulta; não presumir verba ou caixa."/>}
}
function Pending({reason}:{reason:string}){return <section className="erp-surface rounded-xl p-5"><h2 className="font-bold">Decisão automática · análise pendente</h2><p className="mt-2 text-sm text-muted-foreground">{reason}</p></section>}
