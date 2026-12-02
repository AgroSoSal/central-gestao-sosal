import Link from "next/link"
import { connection } from "next/server"
import { Suspense } from "react"
import { AlertTriangle, ArrowLeft, Banknote, CalendarRange, ClipboardCheck } from "lucide-react"
import { ComprasLogin, ComprasSair } from "@/components/compras/compras-auth"
import { LoadingState } from "@/components/shared/mascot-loader"
import { createSupabaseServerClient } from "@/lib/supabase/server"
import { assessBankPosition, summarizeContractedSchedule, type BankPositionRow, type ContractedMonth } from "@/domains/compras/domain/otb-bank-readiness"
import { calculateContractedCashBridge } from "@/domains/compras/domain/otb-contracted-cash-bridge"
import {purchaseCashExposure} from "@/domains/compras/domain/purchase-cash-exposure"
import {interpretOtbDeliveryCalendar238} from "@/domains/compras/domain/otb-manual-calendar-238"
import {PurchaseCashExposurePanel} from "@/components/compras/purchase-cash-exposure-panel"
import { auditBankCoverage, financeReferenceHorizon } from "@/domains/compras/domain/financial-coverage-12m"
import { Zacarini238BankPanel, type BankReference238 } from "@/components/compras/otb-zacarini238-bank-panel"
import {BankEvidencePanel,type CurrentBankAttestation} from "@/components/compras/bank-evidence-panel"
import type {BankEvidence,BankEvidenceAccount} from "@/domains/compras/domain/bank-evidence"

const money = new Intl.NumberFormat("pt-BR",{style:"currency",currency:"BRL"})
const integer = new Intl.NumberFormat("pt-BR")
type OperationalCashAccount = {
  referencia_tecnica: string
  numero_conta: string
  tipo_conta: string
  filial: string | null
  empresa_auxiliar: string | null
  data_ultimo_saldo: string | null
  data_importacao_local: string | null
  situacao_carga: "SEM_ARQUIVO" | "CARGA_ANTERIOR" | "CARGA_HOJE" | "CARGA_HOJE_SEM_MOVIMENTO_NA_DATA" | "REENVIO_IDENTICO_CONFIRMADO"
  situacao_operacional: string
  saldo_informado_siscom?:number|string|null
  conciliado_com_banco?:boolean
}
type OperationalCashSummary = {
  data_base: string
  contas_cadastradas: number
  contas_com_saldo: number
  contas_sem_extrato: number
  contas_com_saldo_defasado: number
  contas_com_carga_na_data: number
  contas_com_carga_anterior: number
  contas_com_reenvio_conferido: number
  importacoes_conferidas_internamente: number
  importacoes_com_divergencia: number
  contas_conciliadas: number
  saldo_parcial_conhecido_siscom: number | string | null
  situacao_consolidado: string
  caixa_oficial_conciliado: boolean
}
type OperationalCashSnapshot = {
  resumo: OperationalCashSummary
  contas: OperationalCashAccount[]
}

function br(value:string|null){return value?value.slice(8,10)+"/"+value.slice(5,7)+"/"+value.slice(0,4):"—"}
function monthName(value:string){return new Intl.DateTimeFormat("pt-BR",{timeZone:"UTC",month:"short",year:"numeric"}).format(new Date(value+"T12:00:00Z"))}
function todayBrazil() { const parts=new Intl.DateTimeFormat("en-CA",{year:"numeric",month:"2-digit",day:"2-digit",timeZone:"America/Campo_Grande"}).formatToParts(new Date()); const part=(name:string)=>parts.find(p=>p.type===name)?.value??"";return `${part("year")}-${part("month")}-${part("day")}` }

export default function Page(){return <Suspense fallback={<LoadingState label="Conciliando os extratos..."/>}><Content/></Suspense>}

async function Content(){
  await connection()
  const supabase=await createSupabaseServerClient()
  if(!supabase)return <ComprasLogin configured={false}/>
  const {data:{user},error:authError}=await supabase.auth.getUser()
  if(authError||!user)return <ComprasLogin configured/>
  const {error:permissionError}=await supabase.rpc("fn_listar_decisoes_compra",{p_chaves:[]})
  if(permissionError)return <main role="alert" className="mx-auto max-w-2xl rounded-2xl border border-amber-400/30 bg-amber-400/10 p-8 text-amber-100">Somente Master ativo pode acessar o fluxo de caixa de Compras.</main>

  const today=todayBrazil()
  const [bankResult,contractResult,operationalResult,reference238Result,financeReference,deliveryResult,evidenceResult]=await Promise.all([
    supabase.rpc("fn_otb_extratos_posicao_237",{p_corte:today}),
    supabase.rpc("fn_compras_agenda_12m_2314",{p_inicio:today.slice(0,7)+"-01"}),
    supabase.rpc("fn_otb_caixa_operacional_status"),
    supabase.rpc("fn_otb_zacarini238_conferencia_bancaria"),
    supabase.rpc("fn_gestao_zacarini_238_financeiro_ref"),
    supabase.rpc("fn_otb_pedidos_vencimentos_238",{p_inicio:today}),
    supabase.rpc("fn_gestao_conferencia_bancaria_listar"),
  ])
  const currentAttestation=await supabase.rpc("fn_gestao_caixa_atual_status")
  const banks=bankResult.error?[]:(bankResult.data??[]) as BankPositionRow[]
  const contracts=contractResult.error?[]:(contractResult.data??[]) as ContractedMonth[]
  const operational=operationalResult.error?null:(operationalResult.data as OperationalCashSnapshot|null)
  const operationalSummary=operational?.resumo
  const operationalAccounts=new Map((operational?.contas??[]).map(a=>[a.referencia_tecnica,a]))
  const evidenceAccounts:BankEvidenceAccount[]=banks.flatMap(b=>b.data_ultimo_saldo&&b.ultimo_saldo!==null&&Number.isFinite(Number(b.ultimo_saldo))?[{conta_ref:b.conta_ref,label:operationalAccounts.get(b.conta_ref)?.numero_conta??b.conta_ref,data_saldo:b.data_ultimo_saldo,saldo:b.ultimo_saldo}]:[])
  const partialAmount=Number(operationalSummary?.saldo_parcial_conhecido_siscom)
  const hasPartialAmount=operationalSummary?.saldo_parcial_conhecido_siscom!=null && Number.isFinite(partialAmount)
  const position=assessBankPosition(banks,today)
  const contractTotals=summarizeContractedSchedule(contracts)
  const hasBankPosition=!bankResult.error&&position.state==="conferido_sem_homologacao"
  const hasAgenda=!contractResult.error&&contractTotals.valid
  const cashBridge=calculateContractedCashBridge(operationalSummary??null,contracts)
  const exposure=purchaseCashExposure(contracts,interpretOtbDeliveryCalendar238(deliveryResult.data,deliveryResult.error,today),today)
  const bankAudit=auditBankCoverage(operational?.contas??[],today,operationalSummary?.contas_cadastradas??0)
  const financeHorizon=financeReferenceHorizon(financeReference.error?null:financeReference.data,today.slice(0,7)+"-01")
  const showMoney=(value:number|null)=>value===null?"—":money.format(value)

  return <main className="mx-auto max-w-[1480px] space-y-6 pb-16 text-slate-100">
    <header className="flex flex-wrap items-center justify-between gap-3"><Link href="/compras/otb" className="inline-flex items-center gap-2 text-xs font-semibold text-cyan-300"><ArrowLeft size={15}/> Voltar à OTB</Link><ComprasSair/></header>
    <section className="erp-surface rounded-3xl p-7 sm:p-9">
      <p className="flex items-center gap-2 text-[11px] font-extrabold uppercase tracking-[.15em] text-cyan-300"><Banknote size={17}/> Só Sal · Projeção 12M</p>
      <h1 className="mt-4 text-3xl font-bold">Caixa bancário e compromissos conhecidos</h1>
      <p className="mt-3 max-w-4xl text-sm leading-7 text-slate-300">Conferência automática das contas do Grupo Só Sal, incluindo contas consolidadas, filiais e empresas auxiliares, e agenda de recebíveis e fornecedores cadastrados no Supabase. Segue a separação da Zacarini entre saldo de abertura, carteira já contratada e projeção de operações futuras. Esta etapa não é uma OTB aprovada.</p>
      <div className="mt-5 rounded-xl border border-amber-400/30 bg-amber-400/10 p-4 text-xs leading-6 text-amber-100"><strong>Trava preservada:</strong> a conferência dos arquivos não equivale à conciliação homologada. A agenda de fornecedores utiliza a última carga RPA, que pode ser D-15. Folha, tributos, dívidas, recebimentos de vendas novas, custos de matéria-prima e regras do pior caso ainda não estão integralmente incorporados. Nenhum número abaixo libera compras.</div>
    </section>
    {bankResult.error&&<section role="alert" className="rounded-xl border border-amber-400/30 bg-amber-400/10 p-5 text-xs text-amber-100">Não foi possível consultar a posição bancária protegida ({bankResult.error.code}). Nenhum caixa presumido.</section>}
    {operationalResult.error?<section role="alert" className="rounded-xl border border-amber-400/30 bg-amber-400/10 p-5 text-xs text-amber-100">A posição operacional das contas não está disponível ({operationalResult.error.code}). Não é possível validar o caixa atual.</section>:operationalSummary?<section className="erp-surface rounded-2xl p-6" aria-label="Posição operacional dos extratos Siscom">
      <header><p className="text-[11px] font-bold uppercase tracking-wider text-cyan-300">Posição operacional · {br(operationalSummary.data_base)}</p><h2 className="mt-2 text-xl font-bold text-white">Saldos informados pelo Siscom</h2><p className="mt-2 max-w-4xl text-xs leading-6 text-slate-400">Inclui contas consolidadas, contas individuais por filial e empresas auxiliares. Os valores são registrados em cada conta distinta, mas não representam caixa livre, conciliação bancária nem teto de compras aprovado.</p></header>
      <div className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        <div className="rounded-xl border border-cyan-300/20 bg-cyan-400/5 p-4"><p className="text-xs text-slate-400">Saldo conhecido · parcial</p><p className="mt-2 text-xl font-bold text-cyan-200 tabular-nums">{hasPartialAmount?money.format(partialAmount):"—"}</p></div>
        <div className="rounded-xl border border-slate-700 p-4"><p className="text-xs text-slate-400">Contas com saldo</p><p className="mt-2 text-xl font-bold tabular-nums">{operationalSummary.contas_com_saldo}/{operationalSummary.contas_cadastradas}</p></div>
        <div className="rounded-xl border border-amber-400/20 bg-amber-400/5 p-4"><p className="text-xs text-slate-400">Cargas anteriores à data-base</p><p className="mt-2 text-xl font-bold text-amber-200 tabular-nums">{operationalSummary.contas_com_carga_anterior}</p></div>
        <div className="rounded-xl border border-amber-400/20 bg-amber-400/5 p-4"><p className="text-xs text-slate-400">Contas sem extrato</p><p className="mt-2 text-xl font-bold text-amber-200 tabular-nums">{operationalSummary.contas_sem_extrato}</p></div>
        <div className="rounded-xl border border-emerald-400/20 bg-emerald-400/5 p-4"><p className="text-xs text-slate-400">Arquivos auditados internamente</p><p className="mt-2 text-xl font-bold text-emerald-200 tabular-nums">{operationalSummary.importacoes_conferidas_internamente}</p><p className="mt-1 text-[11px] text-slate-400">Divergentes: {operationalSummary.importacoes_com_divergencia}</p></div>
      </div>
      <p className="mt-4 text-xs leading-6 text-amber-200">Situação: {operationalSummary.situacao_consolidado.replaceAll("_"," ").toLowerCase()}. Apenas {operationalSummary.contas_conciliadas} contas têm saldo conciliado com o banco. Esse saldo parcial não libera compras pela OTB.</p>
      {(operational?.contas??[]).some(c=>c.situacao_operacional==="SEM_EXTRATO")&&<p className="mt-2 text-xs text-slate-400">Sem extrato: {(operational?.contas??[]).filter(c=>c.situacao_operacional==="SEM_EXTRATO").map(c=>c.numero_conta).join(", ")}.</p>}
      {(operational?.contas??[]).some(c=>c.situacao_carga==="CARGA_ANTERIOR")&&<p className="mt-2 text-xs text-amber-200">Contas com carga anterior à data-base: {(operational?.contas??[]).filter(c=>c.situacao_carga==="CARGA_ANTERIOR").map(c=>c.numero_conta+" ("+br(c.data_importacao_local)+")").join(", ")}.</p>}
      {(operational?.contas??[]).some(c=>c.situacao_carga==="REENVIO_IDENTICO_CONFIRMADO")&&<p className="mt-2 text-xs text-emerald-200">Extratos reenviados e conferidos sem novos lançamentos, conforme confirmação do usuário: {(operational?.contas??[]).filter(c=>c.situacao_carga==="REENVIO_IDENTICO_CONFIRMADO").map(c=>c.numero_conta+" (último lançamento em "+br(c.data_ultimo_saldo)+")").join(", ")}. Isso não significa conciliação com os bancos nem emissão de novo extrato.</p>}
      {(operational?.contas??[]).some(c=>c.situacao_carga==="CARGA_HOJE_SEM_MOVIMENTO_NA_DATA")&&<p className="mt-2 text-xs text-slate-300">Arquivo recebido hoje com último movimento anterior: {(operational?.contas??[]).filter(c=>c.situacao_carga==="CARGA_HOJE_SEM_MOVIMENTO_NA_DATA").map(c=>c.numero_conta+" (mov. "+br(c.data_ultimo_saldo)+")").join(", ")}. A importação não comprova a data de emissão do extrato.</p>}
    </section>:<section role="alert" className="rounded-xl border border-amber-400/30 bg-amber-400/10 p-5 text-xs text-amber-100">O Supabase não retornou uma posição operacional válida. Nenhum saldo foi presumido.</section>}
    <section className="erp-surface rounded-2xl p-6" aria-label="Fila de conferência bancária">
      <h2 className="text-xl font-bold text-white">Fila de conferência bancária</h2>
      <p className="mt-2 text-xs leading-6 text-slate-400">A data do último lançamento não é a data da carga. Reenvios idênticos confirmados contam como evidência de atualização, não como conciliação com o banco.</p>
      {operationalResult.error||!bankAudit.completeInventory?<p role="alert" className="mt-3 text-sm text-amber-200">Inventário de saldos incompleto ou inconsistente. Confira as contas antes de utilizar a base.</p>:<p className="mt-3 text-sm font-semibold text-cyan-200">{bankAudit.identified} contas com saldo identificado · {bankAudit.currentEvidence} com evidência de carga atual · {bankAudit.reconciled} conciliadas</p>}
      <div className="mt-4 overflow-x-auto"><table className="erp-table w-full min-w-[800px] text-left text-xs"><thead><tr>{["Conta","Último saldo","Carga RPA","Saldo informado","Próxima ação"].map(h=><th key={h} className="p-3">{h}</th>)}</tr></thead><tbody>{bankAudit.rows.map((r,i)=><tr key={r.referencia_tecnica+"-"+i}><td className="p-3 font-semibold">{r.numero_conta}</td><td className="p-3">{br(r.data_ultimo_saldo)}</td><td className="p-3">{r.situacao_carga==="REENVIO_IDENTICO_CONFIRMADO"?"Reenvio confirmado":br(r.data_importacao_local)}</td><td className="p-3">{showMoney(r.saldo)}</td><td className="p-3 text-amber-200">{r.status==="saldo_ausente"?"Conferir saldo e identificação":r.status==="atualizar_arquivo"?"Atualizar extrato ou confirmar ausência de movimento":r.status==="conciliar"?"Comparar saldo com extrato bancário oficial":"Verificar aprovação consolidada"}</td></tr>)}</tbody></table></div>
    </section>
    <BankEvidencePanel current={currentAttestation.error?null:currentAttestation.data as CurrentBankAttestation|null} accounts={evidenceAccounts} records={evidenceResult.error?[]:(evidenceResult.data??[]) as BankEvidence[]} enabled={!evidenceResult.error&&!bankResult.error&&evidenceAccounts.length>0}/>
    <Zacarini238BankPanel source={reference238Result.error?null:reference238Result.data as BankReference238|null} error={!!reference238Result.error}/>

    <div className="grid gap-4 md:grid-cols-3">
      <section className="erp-surface rounded-2xl p-6"><p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Caixa identificado · mesma data-base</p><p className="mt-3 text-2xl font-bold text-white tabular-nums">{hasBankPosition&&position.openingCash!==null?money.format(position.openingCash):"—"}</p><p className="mt-3 text-xs text-slate-400">Saldos transportados até {br(position.commonDate)}; não é saldo liberado para compras.</p></section>
      <section className="erp-surface rounded-2xl p-6"><p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Arquivos x saldos do Supabase</p><p className="mt-3 text-2xl font-bold text-cyan-200 tabular-nums">{bankResult.error?"—":`${position.matchedArchives}/${position.accountCount}`}</p><p className="mt-3 text-xs text-slate-400">Conferência aritmética com tolerância de R$ 0,01.</p></section>
      <section className="erp-surface rounded-2xl p-6"><p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Conciliações homologadas</p><p className="mt-3 text-2xl font-bold text-amber-200 tabular-nums">{bankResult.error?"—":`${position.reconciledAccounts}/${position.accountCount}`}</p><p className="mt-3 text-xs text-slate-400">{position.staleAccounts} contas sem atualização nos últimos dois dias.</p></section>
    </div>
    {position.warnings.length>0&&<div role="status" className="rounded-xl border border-amber-400/20 bg-amber-400/5 p-5 text-xs text-amber-100"><p className="font-bold">Pendências de conciliação</p><ul className="mt-2 list-inside list-disc space-y-1">{position.warnings.map(w=><li key={w}>{w}</li>)}</ul></div>}
    <section className="erp-surface overflow-hidden rounded-2xl"><div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 p-5"><h2 className="font-bold">Conferência por conta</h2><span className="text-xs text-slate-400">As datas de saldo mais recente podem diferir entre contas.</span></div><div className="overflow-x-auto"><table className="erp-table w-full min-w-[930px] text-left text-xs"><thead className="bg-[#121e30] uppercase tracking-wider text-slate-400"><tr>{["Escopo","Conta","Banco","Saldo mais recente em","Base comum em","Saldo na base","Dif. com arquivo","Conciliação"].map(x=><th key={x} className="p-4">{x}</th>)}</tr></thead><tbody className="divide-y divide-slate-800">{banks.map(r=><tr key={r.conta_ref}><td className="p-4 font-semibold text-white">{operationalAccounts.get(r.conta_ref)?.tipo_conta==="CONSOLIDADA"?"Consolidada":operationalAccounts.get(r.conta_ref)?.tipo_conta==="EMPRESA_AUXILIAR"?"Auxiliar · "+(operationalAccounts.get(r.conta_ref)?.empresa_auxiliar??"Grupo"):operationalAccounts.get(r.conta_ref)?.filial??r.filial}</td><td className="p-4 text-cyan-300">{operationalAccounts.get(r.conta_ref)?.numero_conta??r.conta_ref}</td><td className="p-4 text-slate-300">{r.banco==="PENDENTE_IDENTIFICACAO"?"A identificar":r.banco}</td><td className="p-4">{br(r.data_ultimo_saldo)}</td><td className="p-4">{br(r.data_saldo_base)}</td><td className="p-4 text-right tabular-nums">{r.saldo_base==null?"—":money.format(Number(r.saldo_base))}</td><td className="p-4 text-right tabular-nums">{r.diferenca_arquivo==null?"—":money.format(Number(r.diferenca_arquivo))}</td><td className="p-4">{r.conciliado?<span className="text-emerald-300">Homologado</span>:<span className="text-amber-200">Pendente</span>}</td></tr>)}{banks.length===0&&<tr><td colSpan={8} className="p-6 text-slate-400">Sem saldos consultáveis.</td></tr>}</tbody></table></div></section>
    <section className="erp-surface overflow-hidden rounded-2xl"><div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-800 p-6"><div><p className="flex items-center gap-2 text-[10px] font-extrabold uppercase tracking-[.15em] text-cyan-300"><CalendarRange size={15}/> 12 competências</p><h2 className="mt-2 text-xl font-bold">Agenda dos títulos identificados</h2><p className="mt-2 max-w-3xl text-xs leading-6 text-slate-400">Recebíveis de painel.receber e fornecedores presentes na última extração RPA, por vencimento. Valores já vencidos são tratados separadamente e não entram automaticamente no mês atual. Não inclui vendas e custos futuros ainda não contratados.</p></div><span className="rounded-lg border border-amber-400/25 bg-amber-400/10 px-3 py-2 text-[11px] font-bold text-amber-200">Cobertura parcial · não é teto OTB</span></div>
      {contractResult.error?<p role="alert" className="p-6 text-xs text-amber-200">A agenda protegida de contratos está indisponível ({contractResult.error.code}).</p>:!hasAgenda?<p role="alert" className="p-6 text-xs text-amber-200">A agenda não retornou 12 meses válidos. Nenhum total foi assumido.</p>:<><div className="grid gap-3 border-b border-slate-800 p-5 md:grid-cols-3"><div className="rounded-xl border border-emerald-400/20 bg-emerald-400/5 p-4"><p className="text-xs text-slate-400">Recebíveis identificados</p><p className="mt-2 text-xl font-bold text-emerald-200">{money.format(contractTotals.receivables)}</p></div><div className="rounded-xl border border-rose-400/20 bg-rose-400/5 p-4"><p className="text-xs text-slate-400">Fornecedores no último arquivo</p><p className="mt-2 text-xl font-bold text-rose-200">{money.format(contractTotals.payables)}</p></div><div className="rounded-xl border border-cyan-400/20 bg-cyan-400/5 p-4"><p className="text-xs text-slate-400">Diferença entre títulos identificados</p><p className="mt-2 text-xl font-bold text-white">{money.format(contractTotals.net)}</p></div></div><div className="overflow-x-auto"><table className="erp-table w-full min-w-[760px] text-left text-xs"><thead className="bg-[#121e30] uppercase tracking-wider text-slate-400"><tr><th className="p-4">Competência</th><th className="p-4 text-right">A receber</th><th className="p-4 text-right">Títulos</th><th className="p-4 text-right">A pagar · RPA</th><th className="p-4 text-right">Títulos</th><th className="p-4 text-right">Diferença identificada</th></tr></thead><tbody className="divide-y divide-slate-800">{contracts.map(r=><tr key={r.mes}><td className="p-4 font-bold capitalize text-cyan-300">{monthName(r.mes)}</td><td className="p-4 text-right tabular-nums">{money.format(Number(r.receber_identificado))}</td><td className="p-4 text-right tabular-nums text-slate-400">{integer.format(Number(r.titulos_receber))}</td><td className="p-4 text-right tabular-nums">{money.format(Number(r.pagar_identificado))}</td><td className="p-4 text-right tabular-nums text-slate-400">{integer.format(Number(r.titulos_pagar))}</td><td className="p-4 text-right font-semibold tabular-nums">{money.format(Number(r.saldo_contratado_identificado))}</td></tr>)}</tbody></table></div><p className="p-5 text-[11px] text-slate-400">Última carga de fornecedores: {contracts[0]?.ultima_importacao_pagar?new Date(contracts[0].ultima_importacao_pagar).toLocaleString("pt-BR",{timeZone:"America/Campo_Grande"}):"Não identificada"}. Fonte parcial: um arquivo D-15 não representa necessariamente toda a carteira a pagar.</p></>}
    </section>

    <section className="erp-surface overflow-hidden rounded-2xl" aria-label="Ponte mensal do caixa operacional identificado e títulos contratados">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-800 p-6">
        <div>
          <p className="text-[10px] font-extrabold uppercase tracking-[.15em] text-cyan-300">12 meses · compromisso identificado</p>
          <h2 className="mt-2 text-xl font-bold text-white">Ponte aritmética do caixa com os títulos existentes</h2>
          <p className="mt-2 max-w-4xl text-xs leading-6 text-slate-400">Base parcial dos saldos Siscom mais apenas recebimentos e pagamentos já identificados por vencimento. É uma leitura de sensibilidade, não uma previsão integral de disponibilidade. O cálculo não inclui novas vendas, folha, impostos, outros custos, compras futuras, empréstimos nem conciliação bancária.</p>
        </div>
        <span className="rounded-lg border border-amber-400/25 bg-amber-400/10 px-3 py-2 text-[11px] font-bold text-amber-200">Não homologa Projeção 12M nem libera compras</span>
      </div>
      {cashBridge.state==="indisponivel"?
        <p role="alert" className="p-6 text-xs leading-6 text-amber-200">Série informativa não calculada: {cashBridge.motivo} Nenhum valor faltante foi considerado zero.</p>:
        <>
          <div className="grid gap-3 border-b border-slate-800 p-5 md:grid-cols-3">
            <div className="rounded-xl border border-cyan-400/20 bg-cyan-400/5 p-4"><p className="text-xs text-slate-400">Base parcial de abertura</p><p className="mt-2 text-xl font-bold tabular-nums text-cyan-200">{money.format(cashBridge.saldoParcialInicial)}</p></div>
            <div className="rounded-xl border border-slate-700 p-4"><p className="text-xs text-slate-400">Menor saldo · somente títulos identificados</p><p className="mt-2 text-xl font-bold tabular-nums">{money.format(cashBridge.minimoSomenteTitulos)}</p></div>
            <div className="rounded-xl border border-slate-700 p-4"><p className="text-xs text-slate-400">Saldo teórico ao fim dos 12 meses</p><p className="mt-2 text-xl font-bold tabular-nums">{money.format(cashBridge.ultimoSaldoSomenteTitulos)}</p></div>
          </div>
          <div className="overflow-x-auto">
            <table className="erp-table w-full min-w-[900px] text-left text-xs">
              <thead className="bg-[#121e30] uppercase tracking-wider text-slate-400"><tr><th className="p-4">Mês</th><th className="p-4 text-right">Base antes dos títulos</th><th className="p-4 text-right">Receber identificado</th><th className="p-4 text-right">Pagar identificado</th><th className="p-4 text-right">Variação identificada</th><th className="p-4 text-right">Base após títulos</th></tr></thead>
              <tbody className="divide-y divide-slate-800">
                {cashBridge.months.map(row=><tr key={row.mes}>
                  <td className="p-4 font-semibold capitalize text-cyan-300">{monthName(row.mes)}</td>
                  <td className="p-4 text-right tabular-nums">{money.format(row.base_abertura)}</td>
                  <td className="p-4 text-right tabular-nums">{money.format(row.receber_identificado)}</td>
                  <td className="p-4 text-right tabular-nums">{money.format(row.pagar_identificado)}</td>
                  <td className="p-4 text-right tabular-nums">{money.format(row.variacao_identificada)}</td>
                  <td className="p-4 text-right font-bold tabular-nums">{money.format(row.base_apos_titulos)}</td>
                </tr>)}
              </tbody>
            </table>
          </div>
          <p className="p-5 text-[11px] leading-6 text-amber-200">Contas reconciliadas com o banco: {cashBridge.conciliacoes}/{cashBridge.contas}. Última carga de fornecedores identificada: {new Date(cashBridge.cargaFornecedores).toLocaleString("pt-BR",{timeZone:"America/Campo_Grande"})}. Este cenário omite componentes relevantes do fluxo futuro, inclusive despesas sem fonte validada. Saldos positivos nesta tabela NÃO constituem caixa disponível nem teto OTB.</p>
        </>}
    </section>

    <PurchaseCashExposurePanel exposure={exposure}/>
    <section className="erp-surface rounded-2xl p-6" aria-label="Dívidas e investimentos de referência">
      <h2 className="text-xl font-bold text-white">Dívidas e investimentos · cobertura 12M</h2>
      <p className="mt-2 text-xs leading-6 text-slate-400">Referência Zacarini 2.3.8. Dívidas: calendário de 2026; investimentos e despesas financeiras: orçamento de 2027. Os sinais originais são preservados. Não somados ao fluxo de títulos: a correspondência com a carteira e as despesas projetadas ainda exige conciliação para evitar duplicidade.</p>
      {financeReference.error?<p role="alert" className="mt-3 text-amber-200 text-sm">Referência financeira indisponível.</p>:<>
      <div className="mt-4 grid gap-3 sm:grid-cols-2"><div className="rounded-xl border border-slate-700 p-4"><p className="text-xs text-slate-400">Competências com cronograma de dívida</p><p className="mt-2 text-xl font-bold">{financeHorizon.filter(r=>r.debtNet!==null).length}/12</p></div><div className="rounded-xl border border-slate-700 p-4"><p className="text-xs text-slate-400">Competências com investimento orçado</p><p className="mt-2 text-xl font-bold">{financeHorizon.filter(r=>r.investments!==null).length}/12</p></div></div>
      <div className="mt-4 overflow-x-auto"><table className="erp-table w-full min-w-[1060px] text-left text-xs"><thead><tr>{["Competência","Juros","Amortização","Captação","Fluxo líquido dívida","Investimentos orçados","Despesa financeira orçada"].map(h=><th key={h} className="p-3">{h}</th>)}</tr></thead><tbody>{financeHorizon.map(r=><tr key={r.month}><td className="p-3 font-semibold capitalize">{monthName(r.month)}</td>{[r.interest,r.amortization,r.funding,r.debtNet,r.investments,r.financialExpense].map((n,i)=><td key={i} className="p-3 tabular-nums">{showMoney(n)}</td>)}</tr>)}</tbody></table></div>
      <p className="mt-3 text-xs text-amber-200">Ausências não são zero. Nenhum valor de orçamento representa obrigação confirmada nem libera compras.</p></>}
      <Link href="/financeiro" className="mt-3 inline-flex text-sm font-semibold text-cyan-300 underline">Conferir orçamento e contratos no Financeiro</Link>
    </section>
    <section className="rounded-2xl border border-amber-400/25 bg-amber-400/5 p-6"><h2 className="flex items-center gap-2 text-lg font-bold text-amber-100"><AlertTriangle size={19}/> Para transformar esta análise em OTB oficial</h2><p className="mt-3 text-sm leading-7 text-amber-100/80">Faltam consolidar toda a carteira CAP sem duplicatas, classificar pagamentos por categoria da Zacarini, aplicar projeção de vendas futuras e despesas, reservar matéria-prima e registrar a aprovação do pior cenário de caixa. O sistema não substituirá essas premissas por zero.</p><div className="mt-5 flex flex-wrap gap-3"><Link href="/compras/otb/premissas" className="inline-flex items-center gap-2 rounded-xl border border-cyan-300/30 bg-cyan-400/10 px-4 py-3 text-xs font-bold text-cyan-200"><ClipboardCheck size={15}/> Premissas de OTB</Link><Link href="/compras/otb" className="inline-flex items-center gap-2 rounded-xl bg-cyan-600 px-4 py-3 text-xs font-bold text-white">Voltar à OTB</Link></div></section>
  </main>
}
