import { certificationCandidate } from "@/domains/compras/server/otb-certification"
import { OtbCertificationPanel } from "@/components/compras/otb-certification-panel"
import {hasPurchaseFinancialAccess} from "@/domains/compras/server/purchase-financial-access"
import {FinancialPremisesPanel} from "@/components/compras/financial-premises-panel"
import {loadOtbSnapshot} from "@/domains/compras/server/load-otb-snapshot"
import Link from "next/link"
import { connection } from "next/server"
import { Suspense } from "react"
import { AlertTriangle, ArrowLeft } from "lucide-react"
import { ComprasLogin, ComprasSair } from "@/components/compras/compras-auth"
import { OtbDashboard } from "@/components/compras/otb-dashboard"
import { PurchasePageLoading } from "@/components/compras/purchase-page-loading"
import { createSupabaseServerClient } from "@/lib/supabase/server"
import { assessMonthlyPlanHorizon, type MonthlyPlan } from "@/domains/compras/domain/otb-monthly-plan"
import {withZacarini2314} from "@/domains/compras/domain/zacarini-2314-reference"
import { interpretOtbApAudit239 } from "@/domains/compras/domain/otb-ap-reconciliation-239"
import { type DashboardReferenceRow } from "@/domains/compras/domain/dashboard-zacarini-237"
import type { OtbGoLiveStatus } from "@/domains/compras/domain/otb-go-live-readiness"
import type { Otb12mDraftHeader } from "@/domains/compras/domain/otb-projection-draft-12m"
import type { GoogleMetaRow } from "@/domains/compras/domain/google-sales-goals"
import { buildCommercialScenarios } from "@/domains/compras/domain/commercial-scenarios-12m"

export default function ComprasOtbPage() {
  return <Suspense fallback={<PurchasePageLoading label="Autenticando acesso ao OTB..." />}><OtbContent /></Suspense>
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


  if (!await hasPurchaseFinancialAccess(supabase,user)) return <section role="alert" className="erp-surface mx-auto max-w-xl rounded-xl border p-6">
    <h1 className="text-lg font-bold">Acesso exclusivo à gestão de Compras</h1>
    <p className="mt-2 text-sm text-muted-foreground">Esta tela reúne verba, compromissos internos e informações de planejamento.</p>
    <Link href="/compras/portal/comprador" className="mt-4 inline-block text-sm font-semibold text-primary">Voltar ao Meu painel</Link>
  </section>

  const [snapshot, officialBalance] = await Promise.all([
    loadOtbSnapshot(supabase),
    supabase.rpc("compras_otb_saldo_reservado"),
  ])
  const official = !officialBalance.error&&officialBalance.data&&Array.isArray(officialBalance.data.linhas)?officialBalance.data as {competencia:string;linhas:{linha:number;verba:number;reservado:number;disponivel:number}[]}:null
  const {lastClosedMonth,todayISO,firstOtbMonth,purchaseStart,baselineReference,pastDue,config,monthlyPlans,googleGoals,historical,readiness,drafts,apAudit,purchaseSource,historicalSource,stockPosition,consignedPosition,forecast,strictForecast,indicativeFinance,manualCash,historicalCash,indicativeMonths,seasonalHistory,abcProjection,subgroupPreview,abcCoverageMissing,tiedSource,plannedSource,automaticReference}=snapshot
  const certification=certificationCandidate(snapshot)
  const currentCertificate=readiness.error?null:((readiness.data as {certificado_calculo?:{id:number;vigente:boolean;aprovado_em:string}}|null)?.certificado_calculo??null)
  const commercialHorizon=buildCommercialScenarios({goals:googleGoals.error?[]:(googleGoals.data??[]) as GoogleMetaRow[],history:historical.error?null:historical.data,lastClosed:lastClosedMonth,start:firstOtbMonth,references:config.error?[]:withZacarini2314((config.data??[]) as DashboardReferenceRow[]),plans:monthlyPlans.error?null:(monthlyPlans.data??[]) as MonthlyPlan[]})
  const planHorizon=assessMonthlyPlanHorizon(config.error?[]:withZacarini2314((config.data??[]) as DashboardReferenceRow[]),monthlyPlans.error?null:(monthlyPlans.data??[]) as MonthlyPlan[],todayISO.slice(0,7)+"-01")
  const completePlanMonths=planHorizon.filter(row=>row.complete).length
  const fullCommercialMonths=commercialHorizon.filter(row=>row.target!==null).length
  const internal=await supabase.rpc("fn_gestao_pedido_interno_compromissos",{p_inicio:purchaseStart,p_fim:new Date(Date.UTC(Number(todayISO.slice(0,4)),Number(todayISO.slice(5,7))+2,1)).toISOString().slice(0,10)})
  const commitments=internal.error?null:Array.isArray(internal.data)?(internal.data as {competencia:string;linha:number;subgrupo:string;valor:number|string}[]):null
  const money=(value:number|null)=>value===null?"—":value.toLocaleString("pt-BR",{style:"currency",currency:"BRL"})
  return <>
    <section className="erp-surface mx-auto mb-5 max-w-[1600px] space-y-3 rounded-2xl p-5" aria-label="Saldo para aprovação automática">
      <h2 className="text-xl font-bold">Saldo para aprovação automática</h2>
      {official?<><p className="text-sm text-muted-foreground">Competência {official.competencia.slice(0,7)}. É o saldo que o banco verifica ao reservar a verba.</p>
      <table className="erp-table w-full text-left text-sm"><thead><tr><th>Linha</th><th>Verba aprovada</th><th>Reservado</th><th>Disponível</th></tr></thead>
      <tbody>{official.linhas.map(row=><tr key={row.linha}><th scope="row">Linha {row.linha}</th><td>{money(row.verba)}</td><td>{money(row.reservado)}</td><td>{money(row.disponivel)}</td></tr>)}</tbody></table></>:
      <p role="status" className="text-sm text-amber-200">{officialBalance.error?"Não foi possível confirmar o saldo de aprovação. Não considere o saldo igual a zero.":"Sem limite vigente para aprovação. Pedidos enviados ficam em análise do Master e não consomem verba."}</p>}
    </section>
    <OtbCertificationPanel {...certification} certified={currentCertificate}/>
    <FinancialPremisesPanel data={snapshot.financialPremises}/>
    {indicativeFinance.openingBasis==="extratos_auditados_conservador"&&<section className="erp-surface mx-auto mb-5 max-w-[1600px] rounded-2xl p-5"><h2 className="text-lg font-bold">Caixa gerencial auditado</h2><p className="mt-2 text-2xl font-bold text-cyan-200">{money(indicativeFinance.opening)}</p><p className="mt-2 text-xs text-amber-200">Menor saldo entre SISCOM e último extrato auditado de cada conta. Divergências e datas distintas permanecem sinalizadas; não é saldo bancário homologado.</p></section>}
    <section className="erp-surface mx-auto mb-5 max-w-[1600px] rounded-2xl p-5" aria-label="Cálculo automático da OTB"><h2 className="text-xl font-bold">OTB · cálculo automático Zacarini</h2><p className="mt-2 text-sm text-slate-300">O cálculo usa os dados disponíveis no Supabase e as fórmulas de caixa, giro, DDE e verba. Não exige homologação manual. As divergências permanecem visíveis e a emissão de pedidos no SISCOM continua separada.</p>{automaticReference.state==="referencia_parcial"?<div className="mt-4 grid gap-3 sm:grid-cols-3">{automaticReference.result.months.map(m=><div key={m.month} className="rounded-xl border border-slate-700 p-4"><p className="text-xs text-slate-400">{m.month.slice(0,7)} · {m.cashStatus}</p><p className="mt-2 text-xl font-bold text-cyan-200">{money(m.releasedTotal)}</p><p className="text-xs text-slate-400">Verba calculada</p></div>)}</div>:<p role="status" className="mt-3 text-sm text-amber-200">Cálculo indisponível: {automaticReference.reason}</p>}</section>
    <section className="erp-surface mx-auto mb-5 max-w-[1600px] rounded-2xl p-5" aria-label="Compromissos internos de compras"><h2 className="text-xl font-bold">Pedidos internos · compromissos de planejamento</h2><p className="mt-2 text-xs text-slate-400">Pedidos revisados e gravados, ainda não vinculados ao SISCOM. A dedução abaixo é indicativa, não verba financeira aprovada. Pedidos devolvidos, cancelados ou vinculados deixam esta carteira.</p>{commitments===null?<p className="mt-3 text-amber-200">Consulta indisponível. Não presumir compromissos iguais a zero.</p>:<><p className="mt-3 text-lg font-bold text-cyan-200">{money(commitments.reduce((sum,r)=>sum+Number(r.valor),0))} · total interno</p>{commitments.length>0&&<div className="mt-3 overflow-x-auto"><table className="erp-table w-full min-w-[500px] text-xs"><thead><tr>{["Competência","Linha","Subgrupo","Compromisso"].map(h=><th key={h} className="p-3 text-left">{h}</th>)}</tr></thead><tbody>{commitments.map(r=><tr key={r.competencia+"|"+r.linha+"|"+r.subgrupo}><td className="p-3">{r.competencia.slice(0,7)}</td><td className="p-3">{r.linha}</td><td className="p-3">{r.subgrupo}</td><td className="p-3">{money(Number(r.valor))}</td></tr>)}</tbody></table></div>}{automaticReference.state==="referencia_parcial"&&<div className="mt-4 overflow-x-auto"><table className="erp-table w-full min-w-[550px] text-xs"><thead><tr>{["Competência","Linha","Saldo da referência","Comprometido interno","Saldo indicativo após pedidos internos"].map(h=><th key={h} className="p-3 text-left">{h}</th>)}</tr></thead><tbody>{automaticReference.result.months.flatMap(m=>m.lines.map(l=>{const line=Number(l.line.replace("Linha ","")),amount=commitments.filter(r=>r.competencia===m.month&&r.linha===line).reduce((s,r)=>s+Number(r.valor),0),mp=m.materialBuyer?.line===l.line?m.mpFreeBalance:0;return <tr key={m.month+"|"+line}><td className="p-3">{m.month.slice(0,7)}</td><td className="p-3">{line}</td><td className="p-3">{money(l.freeBalance+mp)}</td><td className="p-3">{money(amount)}</td><td className="p-3">{money(l.freeBalance+mp-amount)}</td></tr>}))}</tbody></table></div>}</>}</section>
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
      <div className="mt-3 overflow-x-auto"><table className="erp-table w-full min-w-[740px] text-left text-xs"><thead><tr><th className="p-3">Competência</th><th className="p-3">Origem</th><th className="p-3">Cobertura</th><th className="p-3">Pendências</th><th className="p-3">Ação</th></tr></thead><tbody>{planHorizon.map(row=><tr key={row.mes}><td className="p-3">{row.mes.slice(0,7).split("-").reverse().join("/")}</td><td className="p-3">{row.source==="versionado"?"Versão #"+row.versionId:row.source==="referencia"?"Referência Zacarini":row.source==="invalido"?"Versão inconsistente":"Indisponível"}</td><td className="p-3">{row.available}/21</td><td className="p-3">{row.complete?<span className="text-emerald-200">Entradas completas</span>:<details><summary className="cursor-pointer text-amber-200">{row.missing.length} entradas a conferir</summary><ul className="mt-2 list-disc space-y-1 pl-4 text-slate-300">{row.missing.map(f=><li key={f.key}>{f.group} · {f.label}</li>)}</ul></details>}</td><td className="p-3"><Link className="font-semibold text-cyan-300 underline" href={`/compras/otb/premissas?mes=${row.mes.slice(0,7)}`}>Revisar mês</Link></td></tr>)}</tbody></table></div>
    </section>
    {strictForecast.state==="indisponivel"&&<section className="erp-surface mx-auto mb-5 max-w-[1600px] rounded-2xl p-5"><h2 className="text-xl font-bold">Projeção de caixa · cenário alternativo</h2><p className="mt-2 text-xs text-amber-200">A referência estrita permanece indisponível: {strictForecast.reasons.join(" ")}. A alternativa identifica as premissas estimadas.</p><p className="mt-2 text-sm">Saldo inicial indicativo: {money(indicativeFinance.opening)} · {indicativeFinance.openingBasis==="extratos_auditados_conservador"?"extratos auditados — base conservadora":indicativeFinance.openingBasis==="ultimos_saldos_informados"?"últimos saldos de datas distintas":indicativeFinance.openingBasis==="corte_comum"?"base comum":"fonte indisponível"}</p>{indicativeFinance.extensions.map(e=><p key={e.target} className="mt-2 text-xs">{e.target.slice(0,7)} · {e.fields} premissas simuladas com histórico {e.source.slice(0,7)}; extra Saúde assumido zero neste cenário.</p>)}{forecast.state==="indisponivel"&&<p className="mt-2 text-xs text-amber-200">Simulação ainda bloqueada: {forecast.reasons.join(" ")}</p>}</section>}
    <section aria-label="Simulação com premissas financeiras registradas" className="erp-surface mx-auto mb-5 max-w-[1600px] rounded-2xl p-5">
      <div className="flex flex-wrap items-start justify-between gap-3"><div><h2 className="text-xl font-bold">Projeção 12M · versão financeira registrada</h2><p className="mt-2 text-xs text-slate-400">Análise de sensibilidade: usa o saldo de abertura informado para a data-base atual e a reserva da última versão da competência. Mantém a mesma agenda de obrigações, recebimentos e compras da simulação, sem alterar a posição bancária ou a verba oficial.</p></div><Link href={"/compras/otb/premissas?mes="+todayISO.slice(0,7)} className="text-sm font-semibold text-cyan-300 underline">Registrar premissas</Link></div>
      {manualCash.state==="indisponivel"?<p role="status" className="mt-4 text-sm text-amber-200">{manualCash.reason}</p>:<>
        <p className="mt-3 text-xs text-amber-200">Versão #{manualCash.version.id} · não homologada · {manualCash.version.observacao||"Sem observação"}</p>
        <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{[{label:"Saldo inicial informado",value:manualCash.opening},{label:"Reserva financeira",value:manualCash.floor},{label:"Menor saldo · 13 semanas",value:manualCash.minimum13},{label:"Menor saldo · pior caso 12M",value:manualCash.minimumWorst12}].map(item=><div key={item.label} className="rounded-xl border border-slate-700 p-4"><p className="text-xs text-slate-400">{item.label}</p><p className="mt-2 text-xl font-bold">{money(item.value)}</p></div>)}</div>
        <div className="mt-4 overflow-x-auto"><table className="erp-table w-full min-w-[600px] text-xs"><thead><tr>{["Competência","Cenário 90%","Pior caso","Diferença para reserva (pior caso)"].map(h=><th key={h} className="p-3 text-left">{h}</th>)}</tr></thead><tbody>{manualCash.rows.map(row=><tr key={row.month}><td className="p-3">{row.month.slice(0,7)}</td><td className="p-3">{money(row.normal)}</td><td className="p-3">{money(row.worst)}</td><td className={row.worst<manualCash.floor?"p-3 text-rose-300":"p-3 text-emerald-200"}>{money(row.worst-manualCash.floor)}</td></tr>)}</tbody></table></div>
        <p className="mt-3 text-xs text-amber-200">Este cenário não altera o cálculo de liberação de OTB, nem comprova a conciliação do saldo inicial.</p>
      </>}
    </section>
    {abcProjection.state==="conectado"&&abcProjection.pendingProductionCosts>0&&<section role="status" className="erp-surface mx-auto mb-5 max-w-[1600px] rounded-2xl p-5"><h2 className="text-lg font-bold">Custos de produção a parametrizar</h2><p className="mt-2 text-xs text-amber-200">{abcProjection.pendingProductionCosts} SKUs sem custo adicional confirmado. A projeção de CMV utiliza a estimativa retornada pela ABC, sem homologação. Os grupos abaixo precisam de conferência; os valores não são aprovados.</p><ul className="mt-3 list-disc pl-5 text-xs">{abcProjection.groups.filter(g=>g.pendingProductionCosts>0).map(g=><li key={g.name}>{g.name}: {g.pendingProductionCosts} SKU(s)</li>)}</ul><Link href="/compras/producao-propria" className="mt-3 inline-block text-sm font-semibold underline">Conferir produção própria</Link></section>}
    {abcCoverageMissing.length>0&&<div role="status" className="mx-auto max-w-[1600px] rounded-xl border border-amber-400/30 bg-amber-400/10 p-4 text-xs leading-6 text-amber-100">
      <strong>Projeção ABC incompleta em {abcCoverageMissing.length} subgrupo(s).</strong> Não foram presumidas vendas ou CMV zerados. O planejamento mostra a estimativa pelo histórico (proxy), sem homologação. Conferir correspondência de nomes do SISCOM no cadastro.
    </div>}
  <section className="erp-surface mx-auto mb-5 max-w-[1600px] rounded-2xl p-5"><h2 className="text-xl font-bold">Títulos vencidos · reserva de caixa</h2><p className="mt-2 text-sm">{pastDue?`${pastDue.count} títulos · ${money(pastDue.amount)}`:"Carga não validada"}</p><p className="mt-2 text-xs text-slate-400">Excluídos da agenda futura, reservados integralmente no primeiro dia da simulação. Não registra pagamento nem aprova compra.</p></section>
  <OtbDashboard email={user.email ?? ""} purchaseSource={purchaseSource} historicalSource={historicalSource}
    stockPosition={stockPosition} indicativeMonths={indicativeMonths} subgroupPreview={subgroupPreview}
    seasonalHistory={seasonalHistory} abcProjection={abcProjection} consignedPosition={consignedPosition}
    simulationBaseDate={todayISO} forecast={forecast} draftForecast={strictForecast} automaticReference={automaticReference} baselineReference={baselineReference}
    plannedDeliveries={plannedSource} tiedSales={tiedSource} tiedSalesStart={purchaseStart}
    apReconciliation={interpretOtbApAudit239(apAudit.data,apAudit.error,todayISO)}
    readinessStatus={readiness.error?null:(readiness.data as OtbGoLiveStatus|null)}
    recentDrafts={drafts.error?[]:((drafts.data??[]) as Otb12mDraftHeader[])} draftSourceError={!!drafts.error}
    forecastIssues={forecast.state==="indisponivel"?forecast.reasons:
      indicativeMonths?[]:["A referência da Projeção 12M não contém os três meses seguintes completos."]}  /></>
}
