// Rota de detalhe dinâmica: impede pré-renderização do shell com usePathname.
export const instant = false

import Link from "next/link"
import { Suspense } from "react"
import { connection } from "next/server"
import { ArrowLeft, ClipboardList, ShieldAlert, BadgeCheck } from "lucide-react"
import { ComprasLogin } from "@/components/compras/compras-auth"
import { PurchasePageLoading } from "@/components/compras/purchase-page-loading"
import { createSupabaseServerClient } from "@/lib/supabase/server"
import {QuoteReviewPanel,type QuoteReview} from "@/components/compras/quote-review-panel"
import {SiscomOrderLinkPanel,type SiscomOrderLink} from "@/components/compras/siscom-order-link"
import {InternalOrderPanel,type InternalOrder} from "@/components/compras/internal-order-panel"
import {hasPurchaseFinancialAccess} from "@/domains/compras/server/purchase-financial-access"
import {SavedOrderDecision} from "@/components/compras/saved-order-decision"
import {ManualReleasePanel,type ManualRelease} from "@/components/compras/manual-release-panel"
import {declaredCostRows} from "@/domains/compras/domain/purchase-declared-costs"
import {SiscomOrderSheet} from "@/components/compras/siscom-order-sheet"
import {FinanceOrderPanel,type FinanceStatus} from "@/components/compras/finance-order-panel"
import {OrderSettlementPanel,type Settlement} from "@/components/compras/order-settlement-panel"

import {searchPurchaseSuppliers} from "@/app/compras/novo-pedido/supplier-search"
import {matchesRecordedSupplier,supplierDetails} from "@/domains/compras/domain/supplier-analysis"

type StoredItem = {
  produto_codigo:string
  quantidade:number|string
  custo_unitario:number|string
  desconto_percentual:number|string
  descricao?:string|null
  marca?:string|null
  fornecedor?:string|null
  comprador?:string|null
  frete?:string|null
  condicao_pagamento?:string|null
  prazo_entrega_dias?:number|string|null
  chegada_prevista?:string|null
  rateio_filiais?:unknown
  cabecalho_web?:unknown
}
type StoredQuote = {
  source:"COTACAO_RASCUNHO_238"
  id:number
  filial:string
  itens:StoredItem[]
  total:number|string
  observacao:string|null
  status:string
  tipo_pedido:string
  criado_em:string
  estado_operacional:"RASCUNHO_NAO_AUTORIZADO"
  authorizesPurchases:false
}
const money = new Intl.NumberFormat("pt-BR",{style:"currency",currency:"BRL"})
const number = new Intl.NumberFormat("pt-BR",{maximumFractionDigits:4})
const formatMoney=(value:number|string)=>money.format(Number(value))

function isQuote(value:unknown,id:number):value is StoredQuote {
  if(!value||typeof value!=="object"||Array.isArray(value))return false
  const row=value as Partial<StoredQuote>
  if(row.source!=="COTACAO_RASCUNHO_238"||row.id!==id||
    row.estado_operacional!=="RASCUNHO_NAO_AUTORIZADO"||row.authorizesPurchases!==false||
    typeof row.filial!=="string"||typeof row.criado_em!=="string"||
    !Array.isArray(row.itens)||row.itens.length<1||row.itens.length>40||
    row.total===null||!Number.isFinite(Number(row.total))||Number(row.total)<0)return false
  return row.itens.every(item=>item&&typeof item==="object"&&
    typeof item.produto_codigo==="string"&&item.produto_codigo.length>0&&
    [item.quantidade,item.custo_unitario,item.desconto_percentual].every(v=>
      v!==null&&String(v).trim()!==""&&Number.isFinite(Number(v))&&Number(v)>=0) &&
    Number(item.quantidade)>0&&Number(item.desconto_percentual)<=100)
}

export default function SavedQuotePage({params}:{params:Promise<{id:string}>}) {
  return <Suspense fallback={<PurchasePageLoading label="Conferindo cotação do fornecedor..."/>}>
    <QuoteContent params={params}/>
  </Suspense>
}

export async function QuoteContent({params}:{params:Promise<{id:string}>}) {
  await connection()
  const supabase=await createSupabaseServerClient()
  if(!supabase)return <ComprasLogin configured={false}/>
  const {data:{user},error:authError}=await supabase.auth.getUser()
  if(authError||!user)return <ComprasLogin configured/>

  const {id}=await params
  if(!/^[1-9]\d{0,14}$/.test(id))return <p role="alert" className="p-8 text-amber-200">Número da cotação inválido.</p>
  const {data,error}=await supabase.rpc("fn_compras_cotacao_rascunho_detalhar_238",{p_id:Number(id)})
  const quote=!error&&isQuote(data,Number(id))?data:null
  const [reviews,linkResult,internalResult,financeResult,manualResult]=quote?await Promise.all([supabase.rpc("fn_gestao_pedido_revisoes_listar",{p_id:Number(id)}),supabase.rpc("fn_gestao_cotacao_vinculo_siscom",{p_id:Number(id)}),supabase.rpc("fn_gestao_pedido_interno_detalhar",{p_id:Number(id)}),supabase.rpc("fn_gestao_pedido_financeiro_status",{p_id:Number(id)}),supabase.rpc("fn_gestao_pedido_liberacao_manual_status",{p_id:Number(id)})]):[null,null,null,null,null]
  const finance=financeResult&&!financeResult.error&&financeResult.data&&typeof financeResult.data==="object"&&!Array.isArray(financeResult.data)?financeResult.data as FinanceStatus:null
  const internal=internalResult&&!internalResult.error&&Array.isArray(internalResult.data)?(internalResult.data[0]??null) as InternalOrder|null:null
  const reviewRows=reviews&&!reviews.error&&Array.isArray(reviews.data)?reviews.data as QuoteReview[]:[]
  const linked=linkResult&&!linkResult.error&&Array.isArray(linkResult.data)?(linkResult.data[0]??null) as SiscomOrderLink|null:null

  const manualAvailable=!!manualResult&&!manualResult.error
  const manual=manualAvailable&&manualResult?.data&&typeof manualResult.data==="object"&&!Array.isArray(manualResult.data)&&Number((manualResult.data as ManualRelease).pedido_interno_id)===internal?.id?manualResult.data as ManualRelease:null
  const reserved=!!finance?.reserva&&!finance.reserva.estornada
  const releaseReady=!!internal?.ativo&&reviewRows[0]?.estado==="AGUARDANDO_VERBA"&&(!!manual||reserved)
  const showDecision=!!internal?.ativo&&!linked&&!reserved&&await hasPurchaseFinancialAccess(supabase,user)
  const header=quote?.itens[0]?.cabecalho_web as {fornecedor_codigo?:unknown}|undefined
  const supplierCode=typeof header?.fornecedor_codigo==="string"?header.fornecedor_codigo:null
  const supplier=quote&&supplierCode?(await searchPurchaseSuppliers(quote.filial,supplierCode,true).catch(()=>null))?.[0]:undefined
  const supplierInfo=supplier&&supplierCode&&matchesRecordedSupplier(supplier,supplierCode,quote?.itens[0]?.fornecedor)?supplierDetails(supplier):null
  const reportedCosts=declaredCostRows(quote?.itens[0]?.cabecalho_web)
  const settlement=linked&&finance?.reserva&&!finance.reserva.estornada?await supabase.rpc("fn_gestao_reserva_baixa_candidatos",{p_id:Number(id)}):null
  return <main className="mx-auto max-w-[1300px] space-y-6 pb-16 text-slate-100">
    <header className="flex flex-wrap items-center justify-between gap-3 pt-5">
      <Link href="/compras/atendimento" className="inline-flex items-center gap-2 text-sm font-semibold text-cyan-300 hover:text-cyan-200"><ArrowLeft size={16}/> Atendimento ao Fornecedor</Link>
      <span className="inline-flex items-center gap-2 rounded-xl border border-amber-300/25 bg-amber-300/10 px-3 py-2 text-xs font-bold text-amber-100"><ShieldAlert size={16}/> {linked?"Vinculado ao SISCOM":reserved?"Reserva financeira registrada":manual?"Aprovação manual documentada":"Aguardando aprovação financeira"}</span>
    </header>

    {!quote?<section role="alert" className="erp-surface rounded-2xl border border-amber-300/25 p-7">
      <h1 className="text-lg font-bold text-amber-100">{error?.code==="42501"?"Acesso restrito ao Master ativo":"Rascunho não encontrado ou indisponível"}</h1>
      <p className="mt-2 text-xs leading-6 text-slate-300">Nenhum valor foi presumido e nenhuma operação foi realizada. A consulta exige sessão Master e um identificador de cotação válido.</p>
    </section>:<>
      <section className="erp-surface rounded-3xl border border-cyan-300/20 p-6 sm:p-9">
        <div className="flex items-start gap-4">
          <span className="rounded-xl border border-cyan-300/25 bg-cyan-300/10 p-3 text-cyan-200"><ClipboardList size={24}/></span>
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[.17em] text-cyan-300">Atendimento ao Fornecedor · Supabase</p>
            <h1 className="mt-2 text-2xl font-bold text-white">Cotação registrada #{quote.id}</h1>
            <p className="mt-2 text-sm text-slate-400">Histórico consultável da negociação. O registro conserva as quantidades, preços e descontos enviados; não representa pedido enviado ou aprovado.</p>
          </div>
        </div>
        <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-slate-700/70 p-4"><p className="text-xs text-slate-400">Filial</p><p className="mt-2 font-bold">{quote.filial}</p></div>
          <div className="rounded-xl border border-slate-700/70 p-4"><p className="text-xs text-slate-400">Itens</p><p className="mt-2 font-bold">{quote.itens.length}</p></div>
          <div className="rounded-xl border border-slate-700/70 p-4"><p className="text-xs text-slate-400">Total registrado</p><p className="mt-2 font-bold text-cyan-200">{formatMoney(quote.total)}</p></div>
          <div className="rounded-xl border border-slate-700/70 p-4"><p className="text-xs text-slate-400">Registrada em</p><p className="mt-2 text-sm font-bold">{new Date(quote.criado_em).toLocaleString("pt-BR",{timeZone:"America/Campo_Grande"})}</p></div>
        </div>
        {supplierInfo&&<p className="mt-4 text-sm"><strong>{quote.itens[0].fornecedor}:</strong> {supplierInfo}</p>}
        {quote.observacao&&<p className="mt-4 text-sm text-slate-300"><strong>Observação:</strong> {quote.observacao}</p>}
      </section>

      <section className="erp-surface overflow-hidden rounded-2xl border border-[#25405b]">
        <div className="flex items-center justify-between gap-3 border-b border-[#25405b] p-5 sm:p-6">
          <div><h2 className="font-bold text-white">Itens preservados na cotação</h2><p className="mt-2 text-xs text-slate-400">O total vem do valor calculado no PostgreSQL ao salvar o rascunho.</p></div>
          <BadgeCheck size={21} className="text-cyan-200"/>
        </div>
        <div className="overflow-x-auto"><table className="w-full min-w-[980px] text-left text-xs">
          <thead className="bg-[#122136] text-slate-300"><tr>
            <th className="p-3">Produto</th><th className="p-3">Fornecedor / marca</th><th className="p-3 text-right">Quantidade</th>
            <th className="p-3 text-right">Custo unitário</th><th className="p-3 text-right">Desconto</th>
            <th className="p-3">Condições registradas</th>
          </tr></thead>
          <tbody className="divide-y divide-slate-800">{quote.itens.map((item,i)=><tr key={item.produto_codigo+"|"+i} className="hover:bg-cyan-400/[.04]">
            <td className="p-3 font-semibold text-slate-100">{item.produto_codigo}{item.descricao&&<p className="mt-1 max-w-[260px] text-slate-400">{item.descricao}</p>}</td>
            <td className="p-3 text-slate-300">{item.fornecedor??"Não informado"}{item.marca&&<p className="mt-1 text-slate-500">{item.marca}</p>}</td>
            <td className="p-3 text-right tabular-nums">{number.format(Number(item.quantidade))}</td>
            <td className="p-3 text-right tabular-nums">{formatMoney(item.custo_unitario)}</td>
            <td className="p-3 text-right tabular-nums">{Number(item.desconto_percentual).toLocaleString("pt-BR",{maximumFractionDigits:2})}%</td>
            <td className="p-3 text-slate-300">{item.condicao_pagamento??"Não registrada"}{item.frete&&<p className="mt-1 text-slate-500">Frete {item.frete}</p>}{item.chegada_prevista&&<p className="mt-1 text-slate-500">Chegada {item.chegada_prevista}</p>}</td>
          </tr>)}</tbody>
        </table></div>
      </section>
      {reportedCosts.length>0&&<section className="erp-surface rounded-2xl p-5" aria-label="Impostos e frete informados">
        <h2 className="font-bold">Impostos e frete informados</h2><p className="mt-1 text-sm text-muted-foreground">Valores para conferência. Não somados ao total comercial.</p>
        <dl className="mt-3 grid gap-3 sm:grid-cols-4">{reportedCosts.map(cost=><div key={cost.key}><dt className="text-xs text-muted-foreground">{cost.label}</dt><dd className="font-semibold">{cost.value}</dd></div>)}</dl>
      </section>}
      {!linked&&!finance?.reserva&&<QuoteReviewPanel id={quote.id} records={reviewRows} enabled={!!reviews&&!reviews.error&&Array.isArray(reviews.data)}/>}
      <InternalOrderPanel id={quote.id} review={reviewRows[0]?.estado==="AGUARDANDO_VERBA"?reviewRows[0].id:null} record={internal} enabled={!!internalResult&&!internalResult.error&&Array.isArray(internalResult.data)} linked={!!linked}/>
      {showDecision&&internal&&<Suspense fallback={<PurchasePageLoading label="Recalculando OTB para este pedido..."/>}><SavedOrderDecision client={supabase} quote={quote} competencia={internal.competencia}/></Suspense>}
      <ManualReleasePanel id={quote.id} release={manual} available={manualAvailable} active={!!internal?.ativo} linked={!!linked} branch={quote.filial} reserved={reserved}/>
      {internal&&(releaseReady||linked)&&<SiscomOrderSheet quote={quote} internalId={internal.id} active={internal.ativo} linked={!!linked}/>}
      <FinanceOrderPanel id={quote.id} finance={finance} active={!!internal?.ativo} linked={!!linked}/>
      <SiscomOrderLinkPanel id={quote.id} linked={linked} enabled={!!linkResult&&!linkResult.error&&Array.isArray(linkResult.data)} ready={releaseReady} branch={quote.filial}/>
      {settlement&&!settlement.error&&settlement.data&&typeof settlement.data==="object"&&!Array.isArray(settlement.data)&&Array.isArray((settlement.data as Settlement).candidatos)&&<OrderSettlementPanel id={quote.id} status={settlement.data as Settlement}/>}
      {settlement?.error&&<p role="alert" className="text-amber-200">Consulta dos títulos pagos indisponível; baixa financeira bloqueada.</p>}
      <p className="rounded-xl border border-amber-300/20 bg-amber-400/5 p-4 text-xs leading-6 text-amber-100">A cotação preserva a negociação original. A situação do pedido, a autorização, o vínculo SISCOM e a baixa financeira são registrados separadamente.</p>
    </>}
  </main>
}
