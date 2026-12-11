import { NovoPedidoHeader } from "@/components/compras/novo-pedido-header"
import {hasPurchaseFinancialAccess} from "@/domains/compras/server/purchase-financial-access"
import {PurchaseQueryForm} from "@/components/compras/purchase-loading"
import {loadOperationalNeeds,loadPurchaseNeeds} from "@/domains/compras/server/load-purchase-needs"
import {readSelection,isNeed} from "@/domains/compras/domain/purchase-needs"
import {buyerDecisionReference,type BuyerDecisionReference} from "@/domains/compras/domain/automatic-purchase-preview"
import {attendanceCashPreview2314,readAttendanceProjectedCosts} from "@/domains/compras/domain/attendance-finance-2314"
import { isPilotBuyer } from "@/domains/compras/domain/buyer-onboarding"
import Link from "next/link"
import { connection } from "next/server"
import { Suspense } from "react"
import { AlertTriangle, ArrowLeft, Search, Store } from "lucide-react"
import { ComprasLogin, ComprasSair } from "@/components/compras/compras-auth"
import { PurchasePageLoading } from "@/components/compras/purchase-page-loading"
import { AtendimentoFornecedor, type AttendanceProduct, type PurchaseDraft, type AttendanceDdeMeta } from "@/components/compras/atendimento-fornecedor"
import { AtendimentoDespesas, type ExpenseCatalogEntry, type ExpenseDraft238 } from "@/components/compras/atendimento-despesas"
import { createSupabaseServerClient } from "@/lib/supabase/server"
import {buildStockPlan2314,resolveStockPlan2314,stockPlanMonths2314} from "@/domains/compras/domain/stock-plan-2314"
import {interpretOtbAbcProjection} from "@/domains/compras/domain/otb-abc-projection-237"
import {interpretOtbOrderSource238} from "@/domains/compras/domain/otb-order-source-238"
import { interpretOtbStockPosition } from "@/domains/compras/domain/otb-position-source"
import {loadOtbSnapshot} from "@/domains/compras/server/load-otb-snapshot"
import {attendanceOtbReference,type AttendanceOtbReference} from "@/domains/compras/domain/attendance-otb-reference"
import { parseExpenseBudget238 } from "@/domains/compras/domain/expense-budget-238"

export type PurchaseWorkspaceParams = {situacao?:string; busca?: string; filial?: string; conferirOtb?: string; novo?: string; selecionados?: string }
type WorkspaceMode = "order" | "consultation" | "expenses" | "need"
const filiais = ["REDE","BDS","CG","RIO","CX","PG","AN"] as const
const nomes = ["Rede consolidada","Bandeirantes","Campo Grande","Rio Verde","Coxim","Pedro Gomes","Anastácio"]

const headings: Record<WorkspaceMode, string> = {
  order: "Novo pedido de compra",
  need: "Necessidade de compras",
  consultation: "Consulta de produtos e fornecedores",
  expenses: "Despesas de compras",
}

export function PurchaseWorkspace({ searchParams, mode }: { searchParams: Promise<PurchaseWorkspaceParams>; mode: WorkspaceMode }) {
  return <Suspense fallback={<PurchasePageLoading label={`Preparando: ${headings[mode]}…`} />}><Content searchParams={searchParams} mode={mode} /></Suspense>
}

async function Content({ searchParams, mode }: { searchParams: Promise<PurchaseWorkspaceParams>; mode: WorkspaceMode }) {
  await connection()
  const supabase = await createSupabaseServerClient()
  if (!supabase) return <ComprasLogin configured={false} />
  const { data: { user }, error: authError } = await supabase.auth.getUser()
  if (authError || !user) return <ComprasLogin configured />

  const state = mode === "order" ? await supabase.rpc("erp_acesso_estado") : null
  const buyerMode = !!state && !state.error && isPilotBuyer(state.data)
  const { error: authz } = buyerMode ? {error:null} : await supabase.rpc("fn_listar_decisoes_compra", { p_chaves: [] })
  if (authz) return <main className="mx-auto max-w-3xl p-8 text-slate-100"><div role="alert" className="rounded-2xl border border-amber-400/30 bg-amber-400/10 p-7"><AlertTriangle /> <h1 className="mt-4 text-xl font-bold">Acesso restrito ao Master ativo</h1><p className="mt-2 text-sm">Não foi possível validar suas permissões no banco.</p></div>{mode==="order"?<div className="mt-5"><ComprasSair/></div>:<Link href="/compras" className="mt-5 inline-block text-cyan-300 underline">Voltar a Compras</Link>}</main>

  const params = await searchParams
  const novo = mode === "order"
  const busca = (typeof params.busca === "string" ? params.busca : "").trim().slice(0,60)
  const scope = buyerMode ? await supabase.rpc("compras_minhas_filiais") : null
  const availableBranches = filiais.filter(code => !buyerMode || (code !== "REDE" && scope?.data?.includes(code)))
  if (!availableBranches.length) return <p role="alert">Nenhuma filial disponível para este pedido.</p>
  const filial = availableBranches.find(code => code === params.filial) ?? availableBranches[0]
  const parts = new Intl.DateTimeFormat("en-CA", {
    year: "numeric",month: "2-digit",day: "2-digit", timeZone: "America/Campo_Grande",
  }).formatToParts(new Date())
  const date = (key: string) => parts.find((p) => p.type === key)?.value ?? ""
  const baseDate = date("year")+"-"+date("month")+"-"+date("day")
  if (mode === "expenses") {
    const budgetMonth = baseDate.slice(0, 7) + "-01"
    const [catalogResult, draftsResult, budgetResult] = await Promise.all([
      supabase.rpc("fn_compras_catalogo_despesas_237", { p_busca: null }),
      supabase.rpc("fn_compras_listar_despesas_rascunho_238", { p_limite: 10 }),
      supabase.rpc("fn_compras_orcamento_replanejado_238", { p_competencia: budgetMonth }),
    ])
    const expenseBudget = budgetResult.error ? null : parseExpenseBudget238(budgetResult.data, budgetMonth)
    return <main className="mx-auto max-w-[1320px] space-y-6 pb-12 text-slate-100">
      <nav className="flex flex-wrap items-center justify-between gap-4" aria-label="Compras">
        <Link href="/compras" className="inline-flex items-center gap-2 text-sm font-semibold text-cyan-300"><ArrowLeft size={16} /> Voltar a Compras</Link>
        <ComprasSair />
      </nav>
      <header className="erp-surface rounded-3xl p-6">
        <p className="text-sm font-semibold text-cyan-300">Operação · Despesas</p>
        <h1 className="mt-2 text-3xl font-bold">Despesas de compras</h1>
        <p className="mt-2 text-sm text-muted-foreground">Simule despesas e salve seus rascunhos aqui, sem abrir um pedido de mercadorias.</p>
        <PurchaseQueryForm action="/compras/despesas" className="mt-4 flex flex-wrap items-end gap-3">
          <label className="text-sm">Filial<select name="filial" defaultValue={filial} className="erp-field mt-2 block px-3">{filiais.map((f,i)=><option key={f} value={f}>{nomes[i]}</option>)}</select></label>
          <button type="submit" className="min-h-10 rounded-lg border px-4 text-sm font-semibold">Trocar filial</button>
        </PurchaseQueryForm>
      </header>
      <AtendimentoDespesas key={filial} branch={filial} catalog={(catalogResult.data ?? []) as ExpenseCatalogEntry[]}
        unavailable={!!catalogResult.error} drafts={(draftsResult.data ?? []) as ExpenseDraft238[]}
        draftsUnavailable={!!draftsResult.error} budget={expenseBudget} budgetUnavailable={!!budgetResult.error || !expenseBudget} />
    </main>
  }
  const mesPlano=new Date(baseDate+"T00:00:00Z")
  mesPlano.setUTCDate(1)
  mesPlano.setUTCMonth(mesPlano.getUTCMonth()+1)
  const competencia=mesPlano.toISOString().slice(0,7)+"-01"
  const selection=novo?readSelection(params.selecionados):[]
  const needSeed=selection.length?buyerMode?await loadOperationalNeeds(supabase,filial,baseDate,competencia):await loadPurchaseNeeds(supabase,filial,baseDate,competencia,selection):null
  const seededRows=needSeed?.state==="ready"?needSeed.rows.filter(r=>selection.includes(r.product.produto_cod)&&isNeed(r)&&r.cost!==null&&!!r.product.fornecedor&&r.quantity!==null&&r.quantity<=100000000):[]
  const seedValid=selection.length>0&&seededRows.length===selection.length&&new Set(seededRows.map(r=>r.product.fornecedor)).size===1
  const initialQuantities:Record<string,string>=seedValid?Object.fromEntries(seededRows.map(r=>[r.product.produto_cod,String(r.quantity)])):{}
  const { data, error } = seedValid?{data:seededRows.map(r=>r.product),error:null}:busca.length >= 2
    ? await supabase.rpc(buyerMode?"compras_comprador_catalogo":"fn_compras_atendimento_catalogo", { p_busca: busca, p_filial: filial, p_limite: 40 })
    : { data: [], error: null }
  const products = (data ?? []) as AttendanceProduct[]
  const draftsResult = buyerMode?await supabase.rpc("compras_comprador_rascunhos",{p_filial:filial}):mode==="need"?{data:[],error:null}:await supabase.rpc("fn_compras_listar_cotacoes_rascunho",{p_limite:10})
  const drafts = draftsResult.error ? [] : (draftsResult.data??[]) as PurchaseDraft[]
  const metasResult=!buyerMode&&products.length>0?await supabase.rpc("fn_compras_dde_plano_237",{
    p_codigos:products.map(p=>p.produto_cod),p_mes:competencia,
  }):{data:[],error:null}
  let metas=(metasResult.data??[]) as AttendanceDdeMeta[]
  // Estoque/CMV oficiais já agregados por subgrupo no domínio OTB.
  // Não revarrer vendas nem recalcular a API completa a cada consulta.
  const posicaoResult=buyerMode?{data:null,error:null}:await supabase.rpc("fn_otb_posicao_subgrupos",{p_data_base:baseDate})
  const posicao=interpretOtbStockPosition(posicaoResult.data,posicaoResult.error)
  const ddeObservado=posicao.status==="conectado"
    ?posicao.subgroups.map(s=>({grupo_subgrupo:s.subgroup,dde_observado:s.observedDde})):[]

  const strictPlan=stockPlanMonths2314.some(m=>m===competencia)
  if(!buyerMode&&strictPlan&&products.length){
    const [abc,orders]=await Promise.all([supabase.rpc("fn_otb_abc_previsao_237",{p_data_base:baseDate}),supabase.rpc("fn_otb_carteira_subgrupos_238",{p_data_base:baseDate})])
    const plan=buildStockPlan2314(posicao,interpretOtbAbcProjection(abc.data,abc.error),interpretOtbOrderSource238(orders.data,orders.error,baseDate))
    metas=products.map(p=>{const t=p.grupo_subgrupo&&p.linha!==null?resolveStockPlan2314(plan,p.grupo_subgrupo,p.linha,competencia):null;return {produto_codigo:p.produto_cod,grupo_subgrupo:p.grupo_subgrupo,competencia,dde_meta:t?.days??null,origem:t?.days==null?null:t.source==="combinado"?"Meta combinada 2.3.14":"Meta sugerida 2.3.14 · estimativa de CMV e carteira identificada"}})
  }
  if(seedValid)metas=seededRows.map(r=>({produto_codigo:r.product.produto_cod,grupo_subgrupo:r.product.grupo_subgrupo,competencia,dde_meta:r.target,origem:"Carteira de necessidades · Plano de Estoque"}))
  if(mode==="need")return <main className="mx-auto max-w-[1240px] space-y-5 pb-12">
    <header className="erp-surface rounded-xl p-5"><h1 className="text-2xl font-bold">Necessidade de compras</h1><p className="mt-2 text-sm text-muted-foreground">Pesquise por produto, marca ou fornecedor para consultar a necessidade de reposição.</p>
    <PurchaseQueryForm action="/compras/comprador/necessidades" scroll={false} className="mt-4 flex flex-wrap items-end gap-3"><label className="min-w-[220px] flex-1 text-sm">Busca<input name="busca" className="erp-field mt-1 w-full px-3" defaultValue={busca} minLength={2} maxLength={60} required placeholder="Produto, código, marca ou fornecedor"/></label><label className="text-sm">Filial<select name="filial" defaultValue={filial} className="erp-field mt-1 block px-3">{filiais.map((f,i)=><option key={f} value={f}>{nomes[i]}</option>)}</select></label><button className="rounded-lg bg-primary px-4 py-3 text-sm font-bold text-primary-foreground">Consultar</button></PurchaseQueryForm></header>
    {error?<p role="alert">Catálogo indisponível. Tente novamente.</p>:busca.length>=2?<AtendimentoFornecedor needOnly key={busca+"-"+filial} products={products} branch={filial} baseDate={baseDate} drafts={[]} ddeMetas={metas} ddeObservado={ddeObservado} posicaoConectada={posicao.status==="conectado"} competencia={competencia} strictPlan={strictPlan}/>:<p className="erp-surface rounded-xl p-4 text-sm">Digite pelo menos dois caracteres para consultar produtos.</p>}
  </main>
  const projectedCostResult=!buyerMode&&products.length?await supabase.rpc("fn_compras_atendimento_cmv_2314",{p_data_base:baseDate,p_codigos:products.map(p=>String(p.produto_cod))}):{data:[],error:null}
  const projectedCosts=readAttendanceProjectedCosts(projectedCostResult.data,projectedCostResult.error)
  let otbReference:AttendanceOtbReference|null=null
  let decisionReference:BuyerDecisionReference|null=null
  const wantsFinancial=(novo && (busca.length >= 2||seedValid)) || (params.conferirOtb === "1" && products.length > 0)
  const manageFinancial=!buyerMode&&(novo||wantsFinancial)&&await hasPurchaseFinancialAccess(supabase,user)
  const showFinancialDecision=wantsFinancial&&manageFinancial
  if (showFinancialDecision) {
    try{
      const [snapshot,internal]=await Promise.all([loadOtbSnapshot(supabase),supabase.rpc("fn_gestao_pedido_interno_compromissos",{p_inicio:competencia,p_fim:new Date(Date.UTC(Number(competencia.slice(0,4)),Number(competencia.slice(5,7))+1,1)).toISOString().slice(0,10)})])
      otbReference=attendanceOtbReference(snapshot.automaticReference,baseDate)
      if(otbReference.state==="referencia"&&snapshot.automaticReference.state==="referencia_parcial"){
        otbReference.cashPreview=attendanceCashPreview2314(snapshot.forecast,snapshot.plannedSource,baseDate,snapshot.automaticReference.firstDueMonth??null)
        const rows=Array.isArray(internal.data)?internal.data as {competencia:string;linha:number;valor:number|string}[]:null
        if(internal.error||!rows||rows.some(r=>!Number.isInteger(r.linha)||r.linha<1||r.linha>4||!Number.isFinite(Number(r.valor))||Number(r.valor)<0)){
          otbReference.complete=false
          otbReference.warnings.push("Compromissos internos indisponíveis: saldo indicativo incompleto.")
        }else{
          decisionReference=buyerDecisionReference(snapshot.automaticReference.result.months[0],rows.filter(r=>r.competencia===competencia),otbReference.complete)
          otbReference.rows=otbReference.rows.map(r=>{const committed=rows.filter(x=>x.competencia===r.month&&x.linha===r.line).reduce((s,x)=>s+Number(x.valor),0);return {...r,recorded:r.recorded+committed,balance:r.balance-committed}})
          otbReference.warnings.push("Saldo indicativo deduz pedidos internos ainda não vinculados ao SISCOM. Não representa reserva financeira oficial.")
        }
      }
    }
    catch{otbReference={state:"indisponivel",reason:"Não foi possível consultar a projeção compartilhada.",authorizesPurchases:false}}
  }
  if (novo) {
    const options = buyerMode ? await supabase.rpc("compras_comprador_opcoes",{p_filial:filial,p_busca:""}) : null
    const suppliers = buyerMode ? {data:options?.data?.fornecedores} : await supabase.rpc("fn_compras_fornecedores_pedidos_web",{p_filial:filial})
    return <main className="mx-auto max-w-[1320px] space-y-6 pb-12 text-slate-100">
      <NovoPedidoHeader key={filial} branch={filial} branches={availableBranches.map(code => ({ code, name: nomes[filiais.indexOf(code)] }))} />
      {typeof params.selecionados==="string"&&<div role="status" className="erp-surface rounded-xl border p-4 text-sm">{seedValid?"Itens e quantidades sugeridas recalculados no servidor. Revise custo, fornecedor e condições antes de registrar.":"A seleção original mudou ou está indisponível. Volte à carteira de necessidades e selecione novamente."} <Link href={"/compras/comprador/necessidades?filial="+filial} className="font-semibold underline">Voltar à carteira</Link></div>}
      <AtendimentoFornecedor key={filial} orderEntry buyerMode={buyerMode} allowDecisionTest={manageFinancial} showFinancialDecision={showFinancialDecision} initialQuantities={initialQuantities} suppliers={suppliers.data ?? []} catalogSearch={<>
        <PurchaseQueryForm action="/compras/novo-pedido" scroll={false} className="flex flex-wrap items-end gap-3">
          <input type="hidden" name="filial" value={filial} />
          <label className="min-w-0 basis-full text-sm font-semibold sm:flex-1">
            Buscar no catálogo
            <div className="relative mt-2">
              <Search size={17} className="pointer-events-none absolute left-3 top-3 text-cyan-400" />
              <input name="busca" required minLength={2} maxLength={60} key={busca}
                defaultValue={busca} placeholder="Código, descrição, marca ou fornecedor" className="erp-field w-full pl-10 pr-3" />
            </div>
          </label>
          <button type="submit" className="h-11 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 px-6 text-sm font-bold text-white">Buscar produtos</button>
        </PurchaseQueryForm>
        {error ? <p role="alert" className="mt-3 text-sm text-amber-200">Catálogo indisponível. Tente buscar novamente.</p> :
          busca.length >= 2 && products.length === 0 && <p role="status" className="mt-3 text-sm text-slate-400">Nenhum produto encontrado para “{busca}”.</p>}
      </>} products={products} branch={filial} baseDate={baseDate}
        drafts={drafts.filter(d=>d.filial===filial)} ddeMetas={metas} ddeObservado={ddeObservado} posicaoConectada={posicao.status==="conectado"}
        competencia={competencia} userId={user.id} otbReference={otbReference} decisionReference={decisionReference} strictPlan={strictPlan} projectedCosts={projectedCosts} />
    </main>
  }

  return <main className="mx-auto max-w-[1600px] space-y-6 pb-12 text-slate-100">
    <div className="flex flex-wrap items-center justify-between gap-4">
      <Link href="/compras" className="inline-flex items-center gap-2 text-xs font-bold text-cyan-300"><ArrowLeft size={16}/> Voltar a Compras</Link>
      <ComprasSair />
    </div>
    <section className="erp-surface erp-reveal rounded-3xl p-6 sm:p-9">
      <span className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[.18em] text-cyan-300"><Store size={16}/> Compras · Referência Zacarini 2.3.14</span>
      <h1 className="mt-4 text-3xl font-bold tracking-tight sm:text-4xl">Consulta de produtos e fornecedores</h1>
      <p className="mt-3 max-w-3xl text-sm leading-7 text-slate-400">Consulte estoque, pedidos pendentes, giro e último custo. Quantidades e condições inseridas aqui servem apenas para simular; esta tela não salva pedidos nem rascunhos.</p>
      <Link href={"/compras/novo-pedido?" + new URLSearchParams({filial, ...(busca.length >= 2 ? {busca} : {})})} className="mt-3 inline-flex text-sm font-semibold text-cyan-300 underline">Ir para Novo pedido</Link>
      <PurchaseQueryForm action="/compras/atendimento" className="mt-6 flex flex-wrap items-end gap-3">
        <label className="min-w-[240px] flex-1 text-xs font-semibold text-slate-300">Buscar código, produto, marca ou fornecedor
          <div className="relative mt-2"><Search size={17} className="absolute left-3 top-3 text-cyan-400"/><input name="busca" required minLength={2} maxLength={60} defaultValue={busca} placeholder="Ex.: MSD, 100101, semente..." className="erp-field w-full pl-10 pr-3"/></div>
        </label>
        <label className="text-xs font-semibold text-slate-300">Estoque / vendas
          <select name="filial" defaultValue={filial} className="erp-field mt-2 w-52 px-3">
            {filiais.map((f,i)=><option key={f} value={f}>{nomes[i]}</option>)}
          </select>
        </label>
        <button type="submit" className="h-11 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 px-6 text-xs font-bold text-white">Buscar produtos</button>
      </PurchaseQueryForm>
    </section>
    {error ? <div role="alert" className="rounded-xl border border-amber-400/25 bg-amber-400/10 p-5 text-amber-100">Consulta indisponível. Confira a RPC de Atendimento Fornecedor e a permissão Master; não foram presumidos dados ausentes.</div>
      : busca.length < 2 ? <div className="erp-surface rounded-xl p-7 text-sm text-slate-300">Digite pelo menos dois caracteres para consultar o catálogo. Nenhuma busca integral é executada automaticamente.</div>
      : <><div className="erp-surface rounded-xl p-4 text-xs text-slate-300">
          Plano de Estoque · competência {competencia.slice(0,7)}.
          {strictPlan?"Usa os acordos da Zacarini 2.3.14 e a mesma meta sugerida do Plano de Estoque; entradas indisponíveis não viram zero.":"Competência fora do plano de seis meses da 2.3.14; cadastro anterior, se disponível, identificado separadamente."}
          {metasResult.error&&<p className="mt-2 text-amber-200">Não foi possível consultar as metas do plano: as sugestões não foram homologadas.</p>}
        </div>
        <div className="erp-surface flex flex-wrap items-center justify-between gap-3 rounded-xl p-4 text-xs"><div><p className="font-bold">Conferir verba da linha · OTB compartilhada</p><p className="mt-1 text-slate-400">Usa as mesmas fontes da OTB. A consulta é informativa.</p></div><Link href={"/compras/atendimento?"+new URLSearchParams({busca,filial,conferirOtb:"1"})} className="rounded-lg bg-primary px-4 py-2 font-bold text-primary-foreground">Consultar saldos da OTB</Link></div>
        <AtendimentoFornecedor key={busca+"-"+filial} products={products} branch={filial} baseDate={baseDate} drafts={drafts} ddeMetas={metas} ddeObservado={ddeObservado} posicaoConectada={posicao.status==="conectado"} competencia={competencia} userId={user.id} otbReference={otbReference} strictPlan={strictPlan} projectedCosts={projectedCosts} />
        </>}
    {(busca.length < 2 || error) && <section className="erp-surface rounded-2xl p-5">
      <h2 className="text-lg font-bold text-white">Últimos rascunhos de mercadorias</h2>
      {draftsResult.error ? <p role="alert" className="mt-3 text-sm text-amber-200">Não foi possível consultar os rascunhos.</p> : drafts.length===0 ? <p className="mt-3 text-sm text-slate-400">Nenhum rascunho encontrado.</p> : <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{drafts.map(d=><Link key={d.id} href={`/compras/atendimento/rascunho/${d.id}`} className="rounded-xl border border-cyan-300/20 p-4 text-sm text-cyan-100 hover:bg-cyan-400/10"><strong>#{d.id} · {d.filial}</strong><p className="mt-2">{new Intl.NumberFormat("pt-BR",{style:"currency",currency:"BRL"}).format(Number(d.total))} · {d.itens_count} item(ns)</p><p className="mt-2 text-xs text-cyan-300">Conferir itens e valores</p></Link>)}</div>}
    </section>}
  </main>
}
