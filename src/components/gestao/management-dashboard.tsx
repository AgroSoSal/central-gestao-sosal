import Link from "next/link"
import { Suspense } from "react"
import { Activity, ArrowUpRight, BarChart3, Boxes, CalendarDays, CircleAlert, Landmark, ShoppingCart, Users, Wallet } from "lucide-react"
import { ExportDashboardCsv } from "./export-dashboard-csv"
import { RemunerationSimulators, type ManagerTarget } from "./remuneration-simulators"
import {managerObservedBatch} from "@/domains/gestao/manager-observed-batch-238"
import { connection } from "next/server"
import { ComprasLogin, ComprasSair } from "@/components/compras/compras-auth"
import { assessOtbGoLive, type OtbGoLiveStatus } from "@/domains/compras/domain/otb-go-live-readiness"
import { LoadingState } from "@/components/shared/mascot-loader"
import { createSupabaseServerClient } from "@/lib/supabase/server"
import { summarizeDashboardSales, type DashboardSalesRow } from "@/domains/compras/domain/dashboard-zacarini-237"

import { googleMetaMonth, type GoogleMetaRow } from "@/domains/compras/domain/google-sales-goals"
import {parseExpenseBudget238} from "@/domains/compras/domain/expense-budget-238"
import {compareExpenseBudget} from "@/domains/compras/domain/expense-budget-comparison-238"

type Module = "estoque" | "financeiro" | "comercial" | "sop" | "diretoria" | "comissoes" | "inadimplencia"
type Params = Promise<{ mes?: string; filial?: string; metaMes?: string }>
type Row = Record<string, unknown>
type Metric = { label: string; value: number | null; kind?: "money" | "days" | "percent" | "number" }
type Column = { key: string; label: string; kind?: Metric["kind"] }
type Section = { title: string; source: string; rows: Row[]; columns: Column[]; error?: boolean; chart?: string; chartLabel?: string; warning?: string }
const titles: Record<Module, string> = { estoque: "Estoque", financeiro: "Financeiro", comercial: "Comercial", sop: "S&OP", diretoria: "Diretoria", comissoes: "Comissões", inadimplencia: "Inadimplência" }
const branches = ["BDS", "CG", "RIO", "CX", "PG", "AN"]
const branchNames: Record<string,string> = {BDS:"Bandeirantes",CG:"Campo Grande",RIO:"Rio Verde",CX:"Coxim",PG:"Pedro Gomes",AN:"Anastácio"}
const moduleIcons = {estoque:Boxes,financeiro:Wallet,comercial:BarChart3,sop:CalendarDays,diretoria:Landmark,comissoes:Users,inadimplencia:Activity}
const money = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" })
const decimal = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 1 })
const percentage = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 2 })
function numeric(value: unknown): number | null {
  if (value === null || value === undefined || value === "" || (typeof value !== "number" && typeof value !== "string")) return null
  const n = Number(value)
  return Number.isFinite(n) ? n : null
}
function sum(rows: Row[], key: string) {
  if (!rows.length) return null
  const values = rows.map(row => numeric(row[key]))
  return values.some(value => value === null) ? null : values.reduce<number>((total, value) => total + (value ?? 0), 0)
}
function ratio(a: number | null, b: number | null, factor = 1) { return a !== null && b !== null && b > 0 ? a / b * factor : null }
function format(value: unknown, kind?: Metric["kind"]) {
  if (!kind) return value == null || value === "" ? "—" : String(value)
  const n = numeric(value)
  if (n === null) return "—"
  return kind === "money" ? money.format(n) : kind === "percent" ? percentage.format(n * 100) + "%" : decimal.format(n) + (kind === "days" ? " d" : "")
}
const c = (key: string, label: string, kind?: Metric["kind"]): Column => ({ key, label, kind })
const m = (label: string, value: number | null, kind: Metric["kind"] = "money"): Metric => ({ label, value, kind })

export function ManagementDashboard({ module, searchParams }: { module: Module; searchParams: Params }) {
  return <Suspense fallback={<LoadingState label="Carregando indicadores..." />}><Content module={module} searchParams={searchParams} /></Suspense>
}

async function Content({ module, searchParams }: { module: Module; searchParams: Params }) {
  await connection()
  const db = await createSupabaseServerClient()
  if (!db) return <ComprasLogin configured={false} />
  const { data: { user }, error: authError } = await db.auth.getUser()
  if (!user || authError) return <ComprasLogin configured />
  const { error: denied } = await db.rpc("fn_listar_decisoes_compra", { p_chaves: [] })
  if (denied) return <section role="alert" className="rounded-2xl border border-amber-400/30 p-8"><ComprasSair /><h1 className="text-xl font-bold">Acesso restrito ao Master ativo</h1><p>Não foi possível autorizar a consulta.</p></section>
  const parts = new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Campo_Grande", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date())
  const params = await searchParams
  const month = typeof params.mes === "string" && /^20(?:2[5-9]|3[0-5])-(0[1-9]|1[0-2])$/.test(params.mes) ? params.mes : parts.slice(0, 7)
  const metaMes=typeof params.metaMes==="string" && /^20(?:2[4-9]|3[0-5])-(0[1-9]|1[0-2])$/.test(params.metaMes)?params.metaMes:month
  const filial = typeof params.filial === "string" && branches.includes(params.filial) ? params.filial : ""
  const filter = (rows: Row[]) => filial ? rows.filter(r => r.filial === filial) : rows
  const metrics: Metric[] = [], sections: Section[] = []
  let managerTargets: ManagerTarget[] = []
  async function rpc(name: string, args?: Record<string, unknown>) {
    const { data, error } = await db!.rpc(name, args)
    return { rows: !error && Array.isArray(data) ? data as Row[] : [], error: Boolean(error) || !Array.isArray(data) }
  }
  const needsSales = ["comercial", "sop", "diretoria"].includes(module)
  const needsPosition = ["estoque", "financeiro", "sop", "diretoria", "inadimplencia"].includes(module)
  const needsFinance = ["financeiro", "diretoria"].includes(module)
  if (needsSales) {
    const current = await rpc("fn_compras_dashboard_vendas_237", { p_competencia: month + "-01" })
    const rows = filter(current.rows)
    const currentSummary = summarizeDashboardSales(rows as DashboardSalesRow[])

    const series = await rpc("fn_gestao_vendas_serie",{p_ano:Number(month.slice(0,4))})
    const seriesRows = filter(series.rows)
    const actual = sum(seriesRows.filter(r=>r.mes===month+"-01"),"vendido")
    const previous = sum(seriesRows.filter(r=>r.mes===String(Number(month.slice(0,4))-1)+month.slice(4)+"-01"),"vendido")
    metrics.push(m("Vendido no mês", actual), m("Mesmo mês ano anterior", previous), m("Variação anual", actual !== null && previous !== null && previous > 0 ? actual / previous - 1 : null, "percent"), m("Margem (visão saída)", ratio(sum(seriesRows.filter(r=>r.mes===month+"-01"),"lucro_saida"),sum(seriesRows.filter(r=>r.mes===month+"-01"),"saida_bruta")), "percent"))
    sections.push({ title: "Desempenho por filial", source: "SISCOM · fn_compras_dashboard_vendas_237 · linhas 1–4", rows: Object.entries(currentSummary.lojas).filter(([key])=>!filial || key===filial).map(([key, val]) => { const observed=seriesRows.filter(r=>r.filial===key && r.mes===month+"-01"); return { filial: key, loja: val.nome, vendido: sum(observed,"vendido"), ano: val.vendidoAno, margem: ratio(sum(observed,"lucro_saida"),sum(observed,"saida_bruta")) } }), columns: [c("loja","Filial"), c("vendido","Vendido mês","money"), c("ano","Vendido acumulado ano","money"), c("margem","Margem saída","percent")], error: current.error, chart: "vendido" })
    const grouped = new Map<string, Row[]>()
    for (const row of filter(series.rows)) {
      const key = String(row.mes)
      grouped.set(key,[...(grouped.get(key) ?? []),row])
    }
    const monthly = Array.from(grouped.entries()).sort(([a],[b])=>a.localeCompare(b)).map(([mes,items])=>({mes, vendido:sum(items,"vendido"), margem:ratio(sum(items,"lucro_saida"),sum(items,"saida_bruta"))}))
    sections.push({title:"Evolução mensal · ano selecionado e anterior",source:"SISCOM · meses comerciais, linhas 1–4; mês em andamento pode ser parcial",rows:monthly,columns:[c("mes","Competência"),c("vendido","Vendido","money"),c("margem","Margem saída","percent")],error:series.error,chart:"vendido",chartLabel:"mes"})
    const goals = await db.from("v_metas_vendas_google_mensal").select("competencia,fonte,importado_em,meta_total,meta_saude,meta_nutricao,meta_outros,meta_pastagem,vendedores_com_meta,vendedores_sem_meta,registros_revisar").eq("competencia",month+"-01")
    const goalRows = (goals.error ? [] : goals.data??[]) as GoogleMetaRow[]
    const selected = filial ? [filial] : [...branches,"COMERCIAL"]
    const targets = selected.map(code=>{
      const target = googleMetaMonth(goalRows,month+"-01",code)
      const realized = code==="COMERCIAL"?null:sum(seriesRows.filter(r=>r.filial===code && r.mes===month+"-01"),"vendido")
      return {filial:code,meta:target.recorded,realizado:realized,atingimento:ratio(realized,target.target),estado:target.target===null?"A conferir":"Cadastrada",origem:"Google Sheets"}
    })
    const networkGoal=googleMetaMonth(goalRows,month+"-01",filial||undefined)
    metrics.push(m("Meta comercial · cadastrada",networkGoal.recorded),m("Atingimento da meta",ratio(actual,networkGoal.target),"percent"))
    sections.push({title:"Metas versus realizado por filial",source:"Google Sheets · metas cadastradas, Comercial separado; vendas SISCOM por filial. Não equivale a orçamento homologado.",rows:targets,columns:[c("filial","Unidade"),c("meta","Meta cadastrada","money"),c("realizado","Vendido","money"),c("atingimento","Atingimento","percent"),c("estado","Situação"),c("origem","Fonte")],error:Boolean(goals.error)||series.error,warning:"Metas incompletas não geram atingimento; associação das vendas de Comercial/Representantes às lojas precisa de conferência."})
    if (!filial) {
      const lines = [1,2,3,4].map(l=>{
        const target=googleMetaMonth(goalRows,month+"-01",undefined,l)
        const real=sum(rows.filter(r=>r.linha===l && r.visao==="vendido"),"vendido_mes")
        return {linha:l,meta:target.recorded,realizado:real,atingimento:ratio(real,target.target),estado:target.target===null?"A conferir":"Cadastrada"}
      })
      sections.push({title:"Metas por linha · rede",source:"Google Sheets · metas cadastradas e vendido SISCOM.",rows:lines,columns:[c("linha","Linha"),c("meta","Meta","money"),c("realizado","Vendido","money"),c("atingimento","Atingimento","percent"),c("estado","Situação")],error:Boolean(goals.error)||current.error})
    }
    if (module==="comercial") {
      const latest=await db.from("metas_vendas_google_lotes").select("id").order("importado_em",{ascending:false}).order("id",{ascending:false}).limit(1).maybeSingle()
      const targetResult=latest.data?.id?await db.from("metas_vendas_google_linhas").select("fonte,vendedor_cod,vendedor,cargo,meta_saude,meta_nutricao,meta_pastagem,meta_outros,erro").eq("lote_id",latest.data.id).eq("competencia",metaMes+"-01").order("fonte").order("vendedor_cod"):null
      const sourceRows=(targetResult?.error?[]:targetResult?.data??[]) as Row[]
      const sellerRows=sourceRows.filter(r=>String(r.cargo).toLowerCase()==="vendedor")
      const realized=await rpc("fn_gestao_vendedores_mes",{p_mes:metaMes+"-01"})
      const individuals=sellerRows.filter(r=>!filial||r.fonte===filial).map(r=>{
        const vals=["meta_saude","meta_nutricao","meta_pastagem","meta_outros"].map(k=>numeric(r[k]))
        const meta_total=vals.some(v=>v!==null)?vals.reduce<number>((a,b)=>a+(b??0),0):null
        const duplicated=sellerRows.filter(x=>x.fonte===r.fonte&&x.vendedor_cod===r.vendedor_cod).length!==1
        const valid=!r.erro&&Boolean(r.vendedor_cod)&&!duplicated&&r.fonte!=="COMERCIAL"
        const matches=valid?realized.rows.filter(x=>x.filial===r.fonte&&String(x.vendedor_cod)===String(r.vendedor_cod)):[]
        const vendido=matches.length===1?numeric(matches[0].vendido):null
        const situacao=!valid?"Conferir código/escopo":meta_total===null?"Sem meta":vendido===null?"Sem venda localizada":"Cadastrada"
        return {...r,filial:r.fonte,meta_total,vendido,atingimento:valid&&meta_total!==null?ratio(vendido,meta_total):null,situacao}
      })
      sections.push({title:"Metas individuais · "+metaMes,source:"Google Sheets · última fotografia importada; código e filial confrontados com vendido SISCOM.",rows:individuals,columns:[c("filial","Unidade"),c("vendedor_cod","Código"),c("vendedor","Vendedor"),c("meta_saude","Saúde","money"),c("meta_nutricao","Nutrição","money"),c("meta_pastagem","Pastagem","money"),c("meta_outros","Outros","money"),c("meta_total","Meta total","money"),c("vendido","Vendido","money"),c("atingimento","Atingimento","percent"),c("situacao","Situação")],error:Boolean(latest.error||targetResult?.error||!targetResult)||realized.error,warning:"Metas individuais cadastradas podem estar em preenchimento; Comercial requer vínculo de filial antes do cálculo. Não associa códigos repetidos ou ausentes."})
      const vendors=await rpc("fn_gestao_vendedores_mes",{p_mes:month+"-01"})
      sections.push({title:"Ranking por vendedor e filial",source:"SISCOM · linhas 1–4; vendido e saída são visões diferentes, não somar. Margem = lucro líquido da saída / venda bruta da saída.",rows:filter(vendors.rows),columns:[c("filial","Filial"),c("vendedor_cod","Código"),c("vendedor","Vendedor"),c("vendido","Vendido","money"),c("saida","Saída bruta","money"),c("lucro_saida","Lucro saída","money"),c("margem","Margem saída","percent")],error:vendors.error})
    }
    if (series.error) sections.push({ title: "Comparativo anual", source: "SISCOM", rows: [], columns: [], error: true })
  }
  if (needsPosition) {
    const position = await rpc("fn_compras_dashboard_posicao_237")
    const rows = filter(position.rows), stock = sum(rows,"estoque_custo"), cmv = sum(rows,"cmv_90d"), open = sum(rows,"carteira_aberta"), overdue = sum(rows,"carteira_vencida")
    if (module !== "inadimplencia" && module !== "financeiro") {
      metrics.push(m("Estoque a custo",stock),m("DDE observado",ratio(stock,cmv,90),"days"))
      sections.push({ title: "Estoque atual por filial", source: "SISCOM · posição atual, não histórica", rows, columns: [c("filial","Filial"),c("estoque_custo","Estoque","money"),c("cmv_90d","CMV 90 dias","money"),c("dde_observado","DDE","days")],error:position.error,chart:"estoque_custo" })
    }
    if (module === "financeiro" || module === "diretoria" || module === "inadimplencia") {
      metrics.push(m("Carteira em aberto",open),m("Carteira vencida",overdue),m("Percentual vencido",ratio(overdue,open),"percent"))
      sections.push({ title: "Carteira atual por filial", source: "SISCOM · posição atual", rows, columns: [c("filial","Filial"),c("carteira_aberta","Em aberto","money"),c("carteira_vencida","Vencido","money"),c("percentual_vencido","Vencido %","percent")],error:position.error,chart:"carteira_vencida" })
    }
  }
  if (module === "estoque" || module === "sop") {
    const plan = await rpc("fn_compras_plano_estoque_237",{p_busca:null,p_competencia:month+"-01",p_pagina:1,p_tamanho:100})
    if (!filial) sections.push({title:"Cobertura e plano por subgrupo (até 100 linhas)",source:"Zacarini · posição rede · consulte Compras para lista completa",rows:plan.rows,columns:[c("grupo_subgrupo","Subgrupo"),c("valor_estoque","Estoque","money"),c("dde_observado","DDE atual","days"),c("dde_meta","DDE meta","days"),c("itens_estoque","Itens","number")],error:plan.error})
  }
  if (module === "estoque") {
    const abc=await rpc("fn_gestao_abc_zacarini_238",{p_filial:filial||null})
    const abcRows=abc.rows.map(r=>r.curva==="MP"?{...r,venda_prevista:null,margem_prevista:null,dde_previsto:null}:r)
    sections.push({title:"ABC Estoque × DDE · margem prevista 90 dias",source:"Zacarini 2.3.8, ABCEstoque_DDE: crescimento 0–4, cortes acumulados 80%/95%, matéria-prima separada, excesso > 60d; ajuste extra por loja = 0 conforme arquivo.",rows:abcRows,columns:[c("curva","Curva"),c("skus","Produtos","number"),c("venda_prevista","Venda prevista","money"),c("margem_prevista","Margem prevista","money"),c("estoque_custo","Estoque a custo","money"),c("dde_previsto","DDE previsto","days"),c("excesso","Estoque em excesso","money"),c("rupturas","Rupturas indicativas","number"),c("sem_giro","Sem giro","number"),c("data_abc","Data ABC"),c("custos_pendentes","Custos a conferir","number")],error:abc.error,chart:"margem_prevista",chartLabel:"curva",warning:"Fórmulas migradas; base atual difere da fotografia de 2.3.8. Os 60 custos unitários da referência coincidem com a planilha 2.3.8 (R$ 200/t). Ajustes por loja ainda não editáveis; validar universo e custos de novos produtos antes do aceite. Listas abaixo usam a mesma classificação por margem prevista."})
    const hist=await rpc("fn_gestao_zacarini_238_estoque_mensal",{p_filial:filial||null})
    sections.push({title:"Histórico mensal · referência Zacarini 2.3.8",source:"Aba Estoque_Mensal, valores agregados por data e escopo. Rede é a série original, não a soma das lojas incompletas. DDE = estoque × 90 / custo previsto; diferente do DDE observado da captura diária.",rows:hist.rows,columns:[c("data_base","Data"),c("estoque","Estoque","money"),c("consignado","Consignado deduzido","money"),c("cmv_previsto_90d","Custo previsto 90d","money"),c("dde_previsto","DDE previsto","days"),c("excesso","Excesso","money"),c("parado_estimado","Parado estimado","money")],error:hist.error,chart:"estoque",chartLabel:"data_base",warning:"Fotografia histórica importada uma vez para o Supabase. Sem preencher datas ou indicadores ausentes. Não misturar com a série diária atual."})
    const skuAlerts=await Promise.all(["Excesso","Sem giro","Ruptura"].map(async alerta=>({alerta,result:await rpc("fn_gestao_abc_sku_238",{p_filial:filial||null,p_alerta:alerta,p_limite:30})})))
    for(const {alerta,result} of skuAlerts){
      sections.push({title:alerta+" · ABC Zacarini 2.3.8 · até 30 itens",source:"Mesma previsão e classificação da curva acima, quantidade prevista 90d, matéria-prima fora dos alertas. Excesso = DDE >60d; ruptura = demanda positiva e saldo não positivo; sem giro = estoque positivo sem demanda prevista.",rows:result.rows.map(r=>({...r,custo_status:r.custo_pendente===true?"Conferir":"Referência / não aplicável"})),columns:[c("produto_cod","SKU"),c("descricao","Produto"),c("grupo_subgrupo","Subgrupo"),c("curva","ABC"),c("qtde_prevista","Demanda 90d","number"),c("venda_prevista","Venda prevista","money"),c("margem_prevista","Margem prevista","money"),c("qtde_estoque","Quantidade","number"),c("estoque_custo","Estoque","money"),c("dde_previsto","DDE","days"),c("custo_extra","Custo extra un.","money"),c("custo_status","Custo"),c("data_abc","Data ABC")],error:result.error,warning:"Conferir cobertura da base, estoque físico e custos. Ausência de linha de estoque não comprova ruptura; não autoriza transferência nem compra."})
    }
    const alerts=await rpc("fn_gestao_estoque_alertas",{p_filial:filial||null})
    sections.push({title:"Candidatos a fora de linha · 9 meses · até 30 itens",source:"Estoque positivo, venda anterior conhecida, sem venda positiva nos últimos 9 meses comerciais completos. Somente filiais com presença de todos os meses.",warning:"Não desativar produtos automaticamente. Anastácio pode ficar ausente por histórico insuficiente.",rows:alerts.rows.filter(r=>r.tipo==="sem_venda_9m_indicio"),columns:[c("filial","Filial"),c("produto_cod","SKU"),c("descricao","Produto"),c("qtde_estoque","Estoque informado","number"),c("valor_estoque","Valor informado","money"),c("venda_90d","Venda 90d","money"),c("meses_cobertos","Meses presentes","number"),c("ultima_venda_mes","Última venda positiva"),c("atualizado_em","Data estoque")],error:alerts.error})
    const historyStart=new Date(Date.parse(parts)-89*86400000).toISOString().slice(0,10)
    const history=await rpc("fn_gestao_estoque_historico",{p_inicio:historyStart,p_fim:parts,p_filial:filial||null})
    const byDay=new Map<string,Row[]>()
    for(const row of history.rows){const key=String(row.data_base);byDay.set(key,[...(byDay.get(key)??[]),row])}
    const daily=Array.from(byDay.entries()).sort(([a],[b])=>a.localeCompare(b)).filter(([,items])=>items.length===(filial?1:6)).map(([data,items])=>({data,estoque:sum(items,"estoque_custo"),dde:ratio(sum(items,"estoque_custo"),sum(items,"cmv_90d"),90),skus:sum(items,"skus"),abc:items[0]?.data_abc}))
    sections.push({title:"Histórico diário de estoque · últimos 90 dias",source:"Capturas reais no Supabase a partir de 30/11/2026 · posição de custo e DDE ponderado pelo CMV 90d. Datas ausentes não são preenchidas.",rows:daily,columns:[c("data","Data"),c("estoque","Estoque a custo","money"),c("dde","DDE","days"),c("skus","Registros SKU/filial","number"),c("abc","Data ABC")],error:history.error,chart:"estoque",chartLabel:"data"})
  }
  if (module==="sop" && !filial) {
    const forecast=await rpc("fn_otb_abc_previsao_237",{p_data_base:parts})
    const fresh=forecast.rows.length>0 && forecast.rows.every(r=>typeof r.data_fim==="string" && (Date.parse(parts)-Date.parse(r.data_fim))/86400000<=7 && r.data_fim<=parts)
    const pending=sum(forecast.rows,"custos_producao_pendentes")
    sections.push({title:"Previsão indicativa de demanda · próximos 90 dias",source:"Motor ABC/Zacarini existente · posição atual da rede, não competência selecionada. Não é cenário financeiro homologado.",warning:!fresh?"Histórico ABC ausente ou defasado; previsão indisponível.":pending!==null&&pending>0?"Existem custos de produção pendentes. Não utilizar para autorizar compras.":"Estimativa indicativa, sujeita à validação do planejamento.",rows:fresh?forecast.rows:[],columns:[c("linha","Linha"),c("grupo_subgrupo","Subgrupo"),c("venda_projetada_90d","Venda projetada","money"),c("cmv_projetado_90d","CMV projetado","money"),c("skus","SKUs","number"),c("custos_producao_pendentes","Custos pendentes","number"),c("data_fim","Data-base")],error:forecast.error})
  }
  if (needsFinance) {
    const expenses = await rpc("fn_gestao_despesas_mensal",{p_mes:month+"-01"})
    for (const regime of ["competencia","caixa"]) {
      const rows = filter(expenses.rows).filter(row=>row.regime===regime)
      const label = regime==="caixa"?"Caixa":"Competência"
      metrics.push(m("Despesas · "+label,sum(rows,"valor")))
      sections.push({title:"Despesas por categoria · "+label,source:"SISCOM · valores com sinal original; regimes não são somáveis",rows,columns:[c("filial","Filial"),c("categoria","Categoria"),c("lancamentos","Lançamentos","number"),c("valor","Valor","money")],error:expenses.error})
    }
  }
  if (needsFinance && !filial) {
    const [agenda, bank] = await Promise.all([rpc("fn_otb_agenda_contratada_12m_237",{p_inicio:parts.slice(0,7)+"-01"}),rpc("fn_otb_extratos_posicao_237",{p_corte:parts})])
    sections.push({title:"Fluxo contratado identificado · rede",source:"Títulos identificados; não é projeção homologada nem saldo disponível",rows:agenda.rows,columns:[c("mes","Mês"),c("receber_identificado","A receber","money"),c("pagar_identificado","A pagar","money"),c("saldo_contratado_identificado","Diferença","money")],error:agenda.error})
    sections.push({title:"Posição bancária informativa · rede",source:"Extratos SISCOM; valores não conciliados não constituem caixa oficial",rows:bank.rows,columns:[c("banco","Banco"),c("filial","Filial"),c("data_ultimo_saldo","Data do saldo"),c("ultimo_saldo","Último saldo","money"),c("conciliado","Conciliado")],error:bank.error})
  }
  if (module === "inadimplencia") {
    const recovery = await rpc("fn_compras_dashboard_receber_recuperavel_237",{p_data_base:parts})
    const year = Number(month.slice(0,4))
    for (const y of [year-1,year].filter(y=>y>=2025)) {
      const history = await rpc("fn_gestao_inadimplencia_safra",{p_ano:y})
      const detail = filter(history.rows)
      const grouped = new Map<string,Row[]>()
      for (const row of detail) { const key=String(row.mes); grouped.set(key,[...(grouped.get(key)??[]),row]) }
      const rows = Array.from(grouped.entries()).sort(([a],[b])=>a.localeCompare(b)).map(([mes,items])=>({mes,...Object.fromEntries(["titulos","vencido","ate_5d","de_6_30d","de_31_60d","de_61_90d","apos_90d","aberto"].map(k=>[k,sum(items,k)]))}))
      const approved = detail.length>0 && detail.every(r=>r.homologado===true)
      const latest = detail[0]?.ultima_carga
      sections.push({title:"Histórico por safra · "+y,source:"Títulos normalizados · última carga: "+(latest?String(latest):"não informada")+" · faixas ainda imaturas ficam vazias",warning:approved?undefined:"Dados provisórios — aceite histórico pendente. Não usar como indicador oficial.",rows,columns:[c("mes","Safra"),c("titulos","Títulos","number"),c("vencido","Principal","money"),c("ate_5d","Até 5d","money"),c("de_6_30d","6–30d","money"),c("de_31_60d","31–60d","money"),c("de_61_90d","61–90d","money"),c("apos_90d","Após 90d","money"),c("aberto","Aberto","money")],error:history.error})
    }
    sections.push({title:"Recuperação de vencidos",source:"Principal identificado · posição atual, não histórico por safra",rows:filter(recovery.rows),columns:[c("filial","Filial"),c("principal_vencido","Principal vencido","money"),c("principal_recuperavel","Recuperável","money"),c("titulos_vencidos","Títulos","number")],error:recovery.error})
  }
  if (module === "diretoria") {
    const {data:rawStatus,error:statusError}=await db.rpc("fn_otb_situacao_homologacao")
    const status = !statusError && rawStatus && typeof rawStatus==="object" && !Array.isArray(rawStatus) ? rawStatus as OtbGoLiveStatus : null
    const readiness=assessOtbGoLive(status)
    const checkpoints: Row[]=readiness.available && status ? [
      {controle:"Caixa bancário",situacao:status.caixa.caixa_oficial_conciliado?"Conciliado":"Pendente",evidencia:status.caixa.conciliadas+" de "+status.caixa.contas+" contas conciliadas"},
      {controle:"Auditoria de extratos",situacao:status.arquivos.auditados===status.arquivos.importados&&status.arquivos.divergentes===0?"Conferido":"Pendente",evidencia:status.arquivos.auditados+" de "+status.arquivos.importados+" importações auditadas"},
      {controle:"Premissas financeiras",situacao:status.premissas.versoes_financeiras>0&&status.premissas.homologadas>0?"Cadastradas":"Pendente",evidencia:status.premissas.versoes_financeiras+" versões financeiras"},
      {controle:"Projeção 12M",situacao:status.projecao.horizonte_completo?"Horizonte completo":"Pendente",evidencia:status.projecao.linhas_homologadas+" linhas homologadas"},
      {controle:"Verba OTB",situacao:readiness.safeToRelease?"Homologada":"Bloqueada",evidencia:status.data_base}
    ]:[]
    sections.unshift({title:"Painel executivo · governança e alertas de Compras",source:"Situação da rede · consulta atual no Supabase, independente da filial e competência.",rows:checkpoints,columns:[c("controle","Controle"),c("situacao","Situação"),c("evidencia","Evidência")],error:!readiness.available,warning:readiness.safeToRelease?undefined:"OTB não autorizado. "+readiness.blockers.join(" ")})
    if(!filial && readiness.available && status) metrics.push(m("Saldo SISCOM parcial · não oficial",numeric(status.caixa.saldo_operacional_parcial)),m("Contas conciliadas",status.caixa.conciliadas,"number"))
    const commissions=await rpc("fn_gestao_comissoes_mensal",{p_mes:month+"-01"})
    const commissionRows=["faturamento","recebimento"].map(tipo=>({tipo,valor:sum(filter(commissions.rows).filter(r=>r.tipo===tipo),"comissao")}))
    sections.push({title:"Comissões · visão executiva",source:"Relatórios de comissões; faturamento e recebimento não são somáveis. Valores sujeitos a conferência.",rows:commissionRows,columns:[c("tipo","Regime"),c("valor","Comissão","money")],error:commissions.error})
    const recovery=await rpc("fn_compras_dashboard_receber_recuperavel_237",{p_data_base:parts})
    const selectedRecovery=filter(recovery.rows)
    sections.push({title:"Recuperação de recebíveis · posição atual",source:"Principal identificado; não representa recuperação garantida.",rows:selectedRecovery,columns:[c("filial","Filial"),c("principal_vencido","Vencido","money"),c("principal_recuperavel","Recuperável","money"),c("titulos_vencidos","Títulos","number")],error:recovery.error})
  }
  if (module === "comissoes") {
    const result = await rpc("fn_gestao_comissoes_mensal",{p_mes:month+"-01"})
    const rows = filter(result.rows)
    for (const tipo of ["faturamento","recebimento"]) {
      const group = rows.filter(row => row.tipo === tipo)
      metrics.push(m("Comissão por "+tipo,sum(group,"comissao")))
      sections.push({title:"Comissão por "+tipo,source:"Relatório consolidado no Supabase · competência comercial no faturamento; mês da data no recebimento. Venda e margem são valores das linhas do relatório, podem incluir conjugações; não equivalem a faturamento/margem contábil. Não somar os dois regimes.",rows:group,columns:[c("filial","Filial"),c("vendedor","Vendedor"),c("venda","Valor de notas","money"),c("margem","Margem informada","money"),c("comissao","Comissão","money")],error:result.error})
    }
  }
  if (module==="comissoes" && !filial) {
    const audit=await rpc("fn_gestao_comissoes_conferencia",{p_mes:month+"-01"})
    const rows=audit.rows.map(r=>({...r,referencia:format(r.referencia,r.indicador==="Vendedores"?"number":"money"),apurado:format(r.apurado,r.indicador==="Vendedores"?"number":"money"),diferenca:format(r.diferenca,r.indicador==="Vendedores"?"number":"money")}))
    sections.unshift({title:"Conferência com referência oficial · rede",source:"Aceite cadastrado do relatório de faturamento; não inclui recebimento. Divergências não são corrigidas automaticamente.",rows,columns:[c("indicador","Indicador"),c("referencia","Referência"),c("apurado","Apurado"),c("diferenca","Diferença"),c("situacao","Situação")],error:audit.error,warning:audit.rows.some(r=>r.situacao!=="Confere")?"Referência ausente ou divergente: não considerar a comissão homologada.":undefined})
  }
  if (module==="inadimplencia" || module==="diretoria") {
    const pdd=await rpc("fn_gestao_inadimplencia_pdd_238",{p_filial:filial||null})
    const active=pdd.rows.filter(r=>r.carteira_ativa===true)
    const late=active.filter(r=>Number(r.ordem)>=2)
    const totalPdd=sum(pdd.rows.filter(r=>Number(r.ordem)<=6),"pdd")
    metrics.push(m("Carteira ativa · 360 dias",sum(active,"valor")),m("Vencido ativo",sum(late,"valor")),m("Inadimplência da carteira ativa",ratio(sum(late,"valor"),sum(active,"valor")),"percent"),m("PDD · política Zacarini",totalPdd))
    sections.push({title:"Idade da carteira e PDD · Zacarini 2.3.8",source:"Inadimplência, B7/G11:G16: posição na data da carga de receber; 360d carteira ativa; cartões e quatro prefixos de empresas do grupo excluídos. Distinta da carteira geral SISCOM.",rows:pdd.rows,columns:[c("faixa","Faixa"),c("titulos","Títulos","number"),c("valor","Valor","money"),c("pct_carteira","% carteira cliente","percent"),c("taxa_pdd","Taxa PDD","percent"),c("pdd","PDD","money"),c("data_base","Data-base")],error:pdd.error,warning:"Provisão indicativa conforme política da referência, não lançamento contábil."})
    const collection=await rpc("fn_gestao_cobranca_238",{p_filial:filial||null})
    sections.push({title:"Receber Vencidos · classificação de cobrança",source:"Zacarini 2.3.8: grupo, PERDAS, >1825d, KOHL, ≤90d, ≤365d, jurídico, nessa ordem. Data-base da carga atual, não fotografia antiga da semana do fluxo.",rows:collection.rows.map(r=>({...r,entra:r.entra_fluxo===true?"Sim":"Não"})),columns:[c("classe","Classe"),c("titulos","Títulos","number"),c("valor","Principal","money"),c("entra","Elegível fluxo"),c("data_base","Data-base")],error:collection.error,warning:"Elegibilidade não garante recuperação; perda provável exige avaliação contábil/jurídica. Ajustes manuais por título não disponíveis nesta visão somente leitura."})
    const quality=await rpc("fn_gestao_inadimplencia_qualidade")
    const rows=quality.rows.map(r=>({...r,situacao:r.homologado===true?"Homologado":"Em revisão"}))
    sections.push({title:"Qualidade do histórico de recebimentos · rede",source:"Auditoria da base normalizada; grupos repetidos são candidatos à revisão, não exclusões automáticas.",rows,columns:[c("grupos_repetidos","Grupos repetidos","number"),c("registros_adicionais","Registros adicionais","number"),c("grupos_campos_iguais","Grupos com campos iguais","number"),c("ultima_carga","Última carga"),c("ultimo_aceite","Último aceite"),c("situacao","Situação")],error:quality.error,warning:rows.some(r=>r.situacao!=="Homologado")?"Histórico provisório. Conferir possíveis pagamentos distintos antes de deduplicar.":undefined})
  }
  if(module==="diretoria"){
    const q=await rpc("fn_compras_dashboard_pedidos_qualidade_237")
    sections.push({title:"Qualidade da carteira de compras · rede",source:"Carteira pendente conciliada; valores indicativos, não são verba disponível.",rows:q.rows,columns:[c("pedidos_pendentes","Pedidos","number"),c("itens_pendentes","Itens","number"),c("valor_pendente","Valor pendente","money"),c("itens_sem_grupo","Sem grupo","number"),c("valor_sem_grupo","Valor sem grupo","money"),c("itens_sem_previsao","Sem previsão","number"),c("itens_sem_condicao","Sem condição","number"),c("ultima_conciliacao","Conciliação")],error:q.error,warning:"Acesse Compras > Gerenciar e Follow-up para revisar classificação, condição e previsão. Não preencher dados presumidos."})
  }
  if(module==="financeiro"||module==="diretoria"){
    const actualDre=await rpc("fn_gestao_dre_conferencia_siscom_238",{p_mes:month+"-01",p_filial:filial||null})
    sections.push({title:"DRE · conferência automática SISCOM × contabilidade · "+month,source:"Vendas saída por mês civil e despesas por competência, classificadas pelo nível 2. Referência contábil consolidada Zacarini jan–set/2026 somente para rede.",rows:actualDre.rows,columns:[c("rubrica","Rubrica"),c("valor_siscom","SISCOM observado","money"),c("referencia_realizada","Realizado referência","money"),c("diferenca","Diferença","money"),c("registros","Registros fonte","number"),c("fonte","Fonte"),c("situacao","Conferência necessária")],error:actualDre.error,warning:"Comparação de fontes com escopos distintos, não DRE contábil homologada. Não somar repasses, movimentos bancários, mercadorias compradas ou tributos duplicados. Receita de serviço, custo contábil, VPC, folha das empresas do grupo e impostos exigem conciliação. EBITDA e lucro não são calculados sobre base incompleta."})
  }
  if ((module==="financeiro"||module==="diretoria") && !filial) {
    const reference=await rpc("fn_gestao_zacarini_238_financeiro_ref")
    const refRows=(tipo:string)=>reference.rows.filter(r=>r.tipo===tipo).map(r=>r.dados as Row)
    if (["2026","2027"].includes(month.slice(0,4))) {
      const dre=await rpc("fn_gestao_dre_ref_238",{p_mes:month+"-01"})
      const rows=dre.rows.map(r=>{
        const kind=r.unidade==="percent"?"percent":"money"
        const actual=numeric(r.realizado),planned=numeric(r.projetado)
        return {...r,projetado:format(r.projetado,kind),realizado:format(r.realizado,kind),desvio:format(actual===null||planned===null?null:actual-planned,kind),replanejado_mes:format(r.replanejado_mes,kind),acum_projetado:format(r.acum_projetado,kind),acum_realizado:format(r.acum_realizado,kind),ano_projetado:format(r.ano_projetado,kind),ano_replanejado:format(r.ano_replanejado,kind)}
      })
      sections.push({title:"DRE consolidada · "+month,source:"Orc_Dados 2.3.8 · fórmulas SUMPRODUCT por grupo/item, mês, acumulado e total anual. Realizado de 2026 disponível somente jan–set. 2027 = orçamento, sem realizado.",rows,columns:[c("rubrica","Rubrica"),c("projetado","Orçado mês"),c("realizado","Realizado mês"),c("desvio","Desvio"),c("replanejado_mes","Replanejado mês"),c("acum_projetado","Orçado acumulado"),c("acum_realizado","Realizado acumulado"),c("ano_projetado","Orçado anual"),c("ano_replanejado","Replanejado anual")],error:dre.error,warning:"Recalculado a partir da base da planilha; ainda não é DRE contábil atualizada automaticamente. Meses sem realizado não são zerados."})
      const [detail,operationalBudget]=await Promise.all([rpc("fn_gestao_fin_detalhe_238",{p_tipo:"orcamento",p_mes:month+"-01"}),db.rpc("fn_compras_orcamento_replanejado_238",{p_competencia:month+"-01"})])
      const snapshot=operationalBudget.error?null:parseExpenseBudget238(operationalBudget.data,month+"-01")
      const comparison=compareExpenseBudget(detail.error?null:detail.rows,snapshot,month+"-01")
      sections.push({title:"Orçamento integrado · comparação e replanejamento "+month,source:"Orc_Dados original × cadastro operacional de Compras. Simulação substitui apenas itens de mesmo grupo e nome; mantém demais itens da referência "+comparison.basis+".",rows:comparison.rows,columns:[c("grupo","Grupo"),c("projetado","Projetado","money"),c("realizado","Realizado ref.","money"),c("replanejado_ref","Replanejado ref.","money"),c("simulado","Replanejamento simulado","money"),c("variacao","Variação da base","money"),c("itens_base","Itens base","number"),c("itens_alterados","Alterados","number"),c("itens_sem_correspondencia","Sem vínculo","number"),c("situacao","Situação")],error:detail.error,warning:"Não é DRE homologada, nem gasto realizado. Itens sem correspondência bloqueiam a simulação do grupo. Edite pelo orçamento operacional de Compras."})
      sections.push({title:"Orçamento e DRE · detalhe por item",source:"Orc_Dados · "+month+" · Projetado/Realizado/Replanejado são cenários separados; não somá-los.",rows:detail.rows.map(r=>r.dados as Row),columns:[c("grupo","Grupo"),c("item","Item"),c("tipo","Cenário"),c("valor","Mês","money"),c("total","Ano","money")],error:detail.error})
    }

    const budget=refRows("orcamento_2027")
    const budgetColumns=[c("mes","Mês"),c("receita","Receita bruta","money"),c("impostos","Impostos","money"),c("receita_liquida","Receita líquida","money"),c("cmv","CMV","money"),c("lucro_bruto","Lucro bruto","money"),c("logistica","Logística","money"),c("pessoal","Pessoal","money"),c("administrativo","Administrativo","money"),c("industrial","Industrial","money"),c("taxas","Taxas","money"),c("marketing","Marketing","money"),c("despesas","Total despesas","money"),c("ebitda","EBITDA","money"),c("financeiras","Despesas financeiras","money"),c("outros_tributos","Outros tributos","money"),c("lucro","Lucro líquido","money"),c("investimentos","Investimentos","money"),c("resultado","Após investimentos","money")]
    sections.push({title:"Orçamento 2027 · DRE consolidada",source:"Zacarini 2.3.8, Orçamento 2027, projetado por mês; subtotais recalculados pelas rubricas originais. Não equivale à soma das metas de venda por loja (incluem lojas futuras).",rows:budget,columns:budgetColumns,error:reference.error,chart:"receita",chartLabel:"mes",warning:"Orçamento de referência, não homologação ou autorização de gasto. Detalhamento por item e loja ainda pendente."})
    sections.push({title:"Dívidas · calendário de 2026",source:"Zacarini 2.3.8, Dívidas, linhas 6–10; juros e amortização com sinais originais. Cronograma do arquivo, não posição bancária atual.",rows:refRows("dividas_2026"),columns:[c("mes","Mês"),c("juros","Juros","money"),c("amortizacao","Amortização","money"),c("servico","Serviço da dívida","money"),c("captacoes","Captações","money"),c("fluxo","Fluxo líquido","money")],error:reference.error,warning:"Não utilizar para liquidar dívidas ou liberar OTB sem validar contratos e extratos."})
    sections.push({title:"Fluxo Previsto × Real · semanas da referência",source:"Zacarini 2.3.8, Fluxo Previsto x Real, linhas 15–19. Períodos originais preservados, inclusive sobreposição; não somar semanas.",rows:refRows("fluxo_previsto_real"),columns:[c("inicio","Início"),c("fim","Fim"),c("saldo_inicial","Saldo inicial","money"),c("entradas_previstas","Entradas previstas","money"),c("entradas_realizadas","Entradas realizadas","money"),c("desvio_entradas","Desvio entradas","percent"),c("saidas_previstas","Saídas previstas","money"),c("saidas_realizadas","Saídas realizadas","money"),c("desvio_saidas","Desvio saídas","percent"),c("saldo_previsto","Saldo previsto","money"),c("saldo_bancario","Saldo bancário","money")],error:reference.error,warning:"Cinco fotografias, quatro com realizado preenchido; captura automática e conciliação futura ainda pendentes."})
  }
  if ((module==="financeiro"||module==="diretoria") && !filial) {
    for (const tipo of ["divida","lojas","grupo","fluxo"]) {
      if(tipo==="divida"&&!month.startsWith("2026"))continue
      const r=await rpc("fn_gestao_fin_detalhe_238",{p_tipo:tipo,p_mes:month+"-01"})
      const rows=r.rows.map(x=>x.dados as Row)
      if(tipo==="divida")sections.push({title:"Dívidas · contratos · "+month,source:"Divida_Dados · 60 registros de juros, amortizações e captações; calendário original de 2026, não saldo devedor atual.",rows,columns:[c("instituicao","Instituição"),c("credor","Credor"),c("contrato","Contrato"),c("tipo","Tipo"),c("valor","Mês","money"),c("total","Ano","money")],error:r.error})
      if(tipo==="lojas")sections.push({title:"Orçamento 2027 · venda prevista por loja e canal",source:"Orçamento 2027, linhas 44–55. Inclui expansão e canais; receita orçada consolidada permanece fixa na referência.",rows,columns:[c("loja","Loja/canal"),c("valor_mes","Mês selecionado em 2027","money"),c("total","Venda anual","money"),c("receita_orcada","Receita orçada","money")],error:r.error,warning:"A planilha não traz despesas/EBITDA por loja em 2027. Não ratear artificialmente."})
      if(tipo==="grupo")sections.push({title:"Empresas do Grupo · despesas e transferências",source:"Empresas do Grupo, 40 posições jan–out/2026 de A3, RZ, JH e PC. Diferença registro = extrato recebido menos pagamentos e transferências registradas. Consolidação usa despesa econômica, não soma repasse com despesa.",rows,columns:[c("mes","Mês"),c("empresa","Empresa"),c("despesas","Despesas","money"),c("pagamentos","Pagamentos Zacarini","money"),c("transferencias","Transferências","money"),c("recebido_extrato","Recebido extrato","money"),c("diferenca_despesas","Recebido menos despesa (registros)","money"),c("diferenca_registro","Diferença extrato","money")],error:r.error,warning:"Fotografia histórica, não conciliação bancária atual. IOF de R$ 3,69 da Zacarini em março permanece fora das quatro empresas."})
      if(tipo==="fluxo")sections.push({title:"Fluxo Histórico · fotografias por item",source:"Fluxo_Histórico, 81 linhas congeladas na planilha; não substituir os valores previstos por realizados.",rows,columns:[c("inicio","Início"),c("fim","Fim"),c("grupo","Grupo"),c("item","Item"),c("previsto","Previsto","money"),c("foto","Data da foto")],error:r.error,warning:"A captura recorrente de novas previsões oficiais ainda depende da homologação do motor 26 semanas."})
    }
  }
  if(module==="comissoes"){
    const targets=await rpc("fn_gestao_rem_metas_238",{p_mes:month+"-01"})
    const porte=await rpc("fn_gestao_rem_porte_238",{p_ano:Number(month.slice(0,4))})
    const rows: Row[]=filter(targets.rows).map(r=>({...r,fechado:r.fechado==="S"?"Sim":"Não"}))
    sections.push({title:"Rem Metas · gerentes de loja · "+month,source:"Zacarini 2.3.8 Rem Metas; 105 registros de out/2026 a dez/2027, incluindo Cassilândia futura. Meta de margem consolidada usa mix real das linhas se sem ajuste manual.",rows,columns:[c("filial","Loja"),c("meta_nutricao","Nutrição","money"),c("meta_saude","Saúde","money"),c("meta_pastagem","Pastagem","money"),c("meta_outros","Outros","money"),c("meta_vendas","Venda meta","money"),c("margem_nutricao","Margem Nutrição","percent"),c("margem_saude","Margem Saúde","percent"),c("margem_pastagem","Margem Pastagem","percent"),c("margem_outros","Margem Outros","percent"),c("meta_dde","DDE máximo","days"),c("meta_despesas","Despesas","money"),c("meta_inadimplencia","Inadimplência máx.","percent"),c("meta_clientes","Clientes ativos","percent"),c("porte_ref","Porte ref."),c("fechado","Fechado")],error:targets.error,warning:"A fonte não possui nenhum mês marcado como fechado. Não existe prêmio homologado nesta referência."})
    sections.push({title:"Porte vigente · faturamento anual fechado",source:"Rem Parâmetros, linhas 89–104; usa exercício civil anterior completo. Ano de 2026 ainda aberto no arquivo.",rows:filter(porte.rows),columns:[c("filial","Filial"),c("ano_base","Exercício"),c("receita_siscom","Receita na base","money"),c("meses","Meses","number"),c("receita_fechada","Receita fechada","money"),c("porte","Porte")],error:porte.error})
    const realized=await rpc("fn_gestao_rem_realizado_238",{p_mes:month+"-01"})
    const actualRows=filter(realized.rows)
    sections.push({title:"Apuração automática · gerentes de loja",source:"Zacarini Rem Gerentes 2027, C53:W62: visão saída, mês comercial 26–25, lucro líquido/venda, DDE pelo custo médio do período e carteira ativa 360 dias. Data observada conforme última venda registrada; estoque e carteira somente da competência aberta.",rows:actualRows,columns:[c("filial","Filial"),c("inicio","Início"),c("fim","Fim"),c("data_vendas","Venda até"),c("dias_observados","Dias observados","number"),c("dias_periodo","Dias do período","number"),c("venda_nutricao","Nutrição","money"),c("venda_saude","Saúde","money"),c("venda_pastagem","Pastagem","money"),c("venda_outros","Outros","money"),c("margem_real","Margem","percent"),c("dde_indicativo","DDE indicativo","days"),c("inadimplencia_ativa","Inadimplência","percent"),c("data_posicao","Posição estoque/receber"),c("situacao","Situação")],error:realized.error,warning:"Despesas controláveis exigem classificação nível 3 e frete líquido. Contagem de clientes exige fonte com identificador do cliente. Não presumir valores. DDE indicativo pode usar estoque mais recente que as vendas; não é fechamento. A apuração continua sem autorização de pagamento."})
    managerTargets=rows.map(r=>({filial:String(r.filial),annualRevenue:numeric(porte.rows.find(p=>p.filial===r.filial)?.receita_fechada),sales:numeric(r.meta_vendas),margins:[numeric(r.margem_nutricao),numeric(r.margem_saude),numeric(r.margem_pastagem),numeric(r.margem_outros)],overrideMargin:numeric(r.meta_margem_consolidada),dde:numeric(r.meta_dde),expenses:numeric(r.meta_despesas),delinquency:numeric(r.meta_inadimplencia),customers:numeric(r.meta_clientes),observed:(()=>{
      const actual=actualRows.find(a=>a.filial===r.filial)
      if(!actual)return undefined
      return {sales:[numeric(actual.venda_nutricao),numeric(actual.venda_saude),numeric(actual.venda_pastagem),numeric(actual.venda_outros)],margin:numeric(actual.margem_real),dde:numeric(actual.dde_indicativo),delinquency:numeric(actual.inadimplencia_ativa),days:numeric(actual.dias_observados),periodDays:numeric(actual.dias_periodo),cutoff:String(actual.data_vendas??"sem data"),position:actual.data_posicao?String(actual.data_posicao):null}
    })()}))
    const batch=managerObservedBatch(managerTargets)
    sections.push({title:"Prévia automática de remuneração · "+month,source:"Seis KPIs Rem Parâmetros 2.3.8 · dados observados sem projeção de ritmo · cálculo individual por filial.",rows:batch,columns:[c("filial","Filial"),c("porte","Porte"),c("fixo_ref","Fixo referência","money"),c("venda_observada","Venda observada","money"),c("margem_meta","Meta margem ponderada","percent"),c("margem_observada","Margem observada","percent"),c("dde_observado","DDE","days"),c("inadimplencia_observada","Inadimplência","percent"),c("kpis_calculaveis","KPIs calculáveis / 6","number"),c("premio_parcial","Prêmio parcial estimado","money"),c("premio_total","Prêmio fechado","money"),c("situacao","Situação"),c("pendencias","Pendências")],error:targets.error||porte.error||realized.error,warning:"Prévia para conferência, não folha ou autorização de pagamento. Despesas e clientes ativos não possuem fonte homologada; não são zerados. Porte usa somente receita anual fechada. Períodos abertos podem ter prêmio parcial indicativo."})
    sections.push({title:"Memória de cálculo · remuneração por KPI",source:"Faixas, pesos e multiplicadores Rem Parâmetros · cada indicador avaliado separadamente.",rows:batch.flatMap(r=>r.detail.map(k=>({filial:r.filial,kpi:k.label,peso:k.weight,meta:k.meta,realizado:k.actual,atingimento:k.attainment,multiplicador:k.multiplier,premio:k.prize}))).map(r=>({...r,meta:format(r.meta,["Margem das vendas","Inadimplência","Clientes ativos 90d"].includes(r.kpi)?"percent":r.kpi==="DDE"?"days":"money"),realizado:format(r.realizado,["Margem das vendas","Inadimplência","Clientes ativos 90d"].includes(r.kpi)?"percent":r.kpi==="DDE"?"days":"money")})),columns:[c("filial","Filial"),c("kpi","KPI"),c("peso","Peso","percent"),c("meta","Meta"),c("realizado","Realizado"),c("atingimento","Atingimento","percent"),c("multiplicador","Multiplicador","number"),c("premio","Prêmio parcial","money")],error:targets.error||porte.error||realized.error})
  }
  const recency=await rpc("fn_gestao_recencia_fontes")
  const recencyByModule: Record<Module,string[]> = {
    estoque:["SISCOM · estoque","SISCOM · lotes","ABC · janela de venda"],
    financeiro:["SISCOM · despesas","SISCOM · receber","SISCOM · recebidos","Extratos · posição por conta"],
    comercial:["SISCOM · vendas","SISCOM · notas_canceladas"],
    sop:["SISCOM · vendas","SISCOM · estoque","ABC · janela de venda","SISCOM · compras"],
    diretoria:[],
    comissoes:["Comissões · importações","SISCOM · vendas","SISCOM · recebidos"],
    inadimplencia:["SISCOM · receber","SISCOM · recebidos"],
  }
  const sourceRows=recency.rows.filter(r=>(module==="diretoria"||recencyByModule[module].includes(String(r.fonte)))&&(!filial||[filial,"TODAS","Rede"].includes(String(r.escopo)))).map(r=>{
    const parsed=typeof r.carga_em==="string"?new Date(r.carga_em):null
    return {...r,carga_local:parsed&&!Number.isNaN(parsed.getTime())?new Intl.DateTimeFormat("pt-BR",{dateStyle:"short",timeStyle:"short",timeZone:"America/Campo_Grande"}).format(parsed):null}
  })
  sections.unshift({title:"Atualização das fontes",source:"Metadados registrados no Supabase. Horário de Campo Grande. A data da carga não comprova que todos os registros de origem chegaram.",rows:sourceRows,columns:[c("fonte","Fonte"),c("escopo","Escopo"),c("carga_local","Última carga"),c("data_referencia","Data de referência"),c("linhas","Registros","number"),c("situacao","Situação")],error:recency.error,warning:"TODAS pode repetir a contagem por filial. Não somar os registros desta tabela. Extratos: data de referência é o saldo mais antigo da rede; não confundir importação recente com conciliação bancária."})
  const ModuleIcon=moduleIcons[module]
  return <main className="mx-auto w-full max-w-[1520px] min-w-0 space-y-6 pb-12 pt-6 text-slate-100">
    <header className="erp-reveal relative isolate flex flex-wrap items-start justify-between gap-4 overflow-hidden rounded-[28px] border border-cyan-400/20 bg-gradient-to-br from-[#0a1828] via-[#0d2236] to-[#10344a] p-5 sm:p-8">
      <div className="flex min-w-0 items-start gap-4"><span className="rounded-2xl border border-cyan-300/25 bg-cyan-300/10 p-3 text-cyan-200"><ModuleIcon size={26}/></span><div><Link href="/" className="text-xs font-bold uppercase tracking-widest text-cyan-300 hover:underline">Central de inteligência · Só Sal</Link><h1 className="mt-2 text-3xl font-bold tracking-tight text-white">{titles[module]}</h1><p className="mt-2 text-sm text-slate-300">Indicadores gerenciais · somente leitura · fontes Supabase/SISCOM</p><p className="mt-3 text-xs text-cyan-100">Escopo: {filial?branchNames[filial]:"Rede"} · Competência: {month}</p></div></div><ComprasSair />
    </header>
    <nav aria-label="Módulos gerenciais" className="flex flex-wrap gap-2 rounded-xl border border-slate-700 p-3"><Link href="/compras" className="rounded-lg px-3 py-2 text-sm text-cyan-200 hover:bg-slate-800"><span className="inline-flex items-center gap-2"><ShoppingCart size={15}/>Compras</span></Link>{Object.entries(titles).map(([key,title])=><Link key={key} href={"/"+key+"?mes="+month+"&filial="+filial} aria-current={module===key?"page":undefined} className={module===key?"rounded-lg bg-cyan-800 px-3 py-2 text-sm font-semibold text-white":"rounded-lg px-3 py-2 text-sm text-slate-300 hover:bg-slate-800"}>{title}</Link>)}</nav>
    <form className="flex flex-wrap items-end gap-3 rounded-2xl border border-slate-700 p-4" method="get">
      <label className="grid gap-2 text-sm">Competência de vendas/comissões e metas<input type="month" name="mes" min="2025-01" max="2035-12" defaultValue={month} className="rounded-lg border border-slate-600 bg-slate-900 p-2" /></label>
      {module==="comercial"&&<label className="grid gap-2 text-sm">Competência das metas individuais<input type="month" name="metaMes" min="2024-01" max="2035-12" defaultValue={metaMes} className="rounded-lg border border-slate-600 bg-slate-900 p-2"/></label>}
      <label className="grid gap-2 text-sm">Filial<select name="filial" defaultValue={filial} className="rounded-lg border border-slate-600 bg-slate-900 p-2"><option value="">Rede</option>{branches.map(b => <option key={b} value={b}>{branchNames[b]}</option>)}</select></label>
      <button className="rounded-lg bg-cyan-700 px-5 py-2 font-semibold text-white">Aplicar filtros</button>
      <p className="text-xs text-slate-400">Consulta em {parts}. Posições atuais independem da competência; seções exclusivas da rede ficam ocultas ao filtrar filial.</p>
    </form>
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{metrics.map(metric => <article className="erp-surface erp-metric min-w-0 rounded-2xl border border-slate-700 bg-[#101d2e] p-5" key={metric.label}><p className="text-xs text-slate-400">{metric.label}</p><p className="mt-3 break-words text-[clamp(1.15rem,2vw,1.8rem)] font-bold tabular-nums tracking-tight text-white">{format(metric.value,metric.kind)}</p></article>)}</div>
    {needsFinance&&!filial&&<div className="erp-surface flex flex-wrap items-center justify-between gap-3 rounded-xl p-4"><div><p className="font-bold">Replanejamento do orçamento</p><p className="text-xs text-slate-400">Editar itens da competência e comparar com a referência financeira.</p></div><Link href={"/compras/atendimento/orcamento?mes="+month} className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground">Gerenciar orçamento</Link></div>}
    {sections.map(section => <SectionView key={section.title} section={section} />)}
    {module==="comissoes"&&<RemunerationSimulators key={month+"-"+filial} targets={managerTargets} month={month} referenceDate={parts}/> }
    <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-700 p-4 text-xs text-slate-400"><p>Ausência de dados exibida como —. Nenhuma projeção ou liberação de compras é criada nesta tela.</p><div className="flex flex-wrap gap-4"><Link className="inline-flex items-center gap-1 text-cyan-300 hover:underline" href="/compras/dashboard">Painel de Compras <ArrowUpRight size={13}/></Link><Link className="inline-flex items-center gap-1 text-cyan-300 hover:underline" href="/compras/otb">OTB <ArrowUpRight size={13}/></Link></div></div>
  </main>
}
function SectionView({section}: {section:Section}) {
  const max = section.chart ? Math.max(0,...section.rows.map(r => Math.abs(numeric(r[section.chart!]) ?? 0))) : 0
  return <section className="erp-surface min-w-0 rounded-2xl border border-slate-700 bg-[#101d2e] p-4 sm:p-5">
    <div className="flex flex-wrap items-start justify-between gap-3"><div><h2 className="text-lg font-semibold text-white">{section.title}</h2><p className="mt-1 text-xs text-slate-400">{section.source}</p></div>{!section.error && section.rows.length>0 && <ExportDashboardCsv title={section.title} headers={section.columns.map(col=>col.label)} values={section.rows.map(row=>section.columns.map(col=>format(row[col.key],col.kind)))} warning={section.warning} source={section.source} />}</div>{section.warning && <p role="status" className="mt-3 rounded-lg border border-amber-400/30 bg-amber-950/20 p-3 text-sm text-amber-200"><CircleAlert size={15} className="mr-2 inline-block shrink-0"/>{section.warning}</p>}
    {section.error ? <p role="alert" className="mt-4 text-amber-300">Fonte indisponível. Nenhum valor presumido.</p> : !section.rows.length ? <p className="mt-4 text-slate-400">Nenhum registro para a seleção.</p> : <>
      {section.chart && max > 0 && <div className="my-5 grid gap-2">{section.rows.map((r,i) => <div className="grid grid-cols-[minmax(60px,96px)_minmax(0,1fr)_minmax(85px,120px)] items-center gap-2 text-xs" key={i}><span>{String(r[section.chartLabel ?? "filial"] ?? "")}</span><div className="h-3 rounded bg-slate-800"><div className={numeric(r[section.chart!])!==null && numeric(r[section.chart!])!<0?"h-full rounded bg-rose-400":"h-full rounded bg-cyan-500"} style={{width: (Math.abs(numeric(r[section.chart!]) ?? 0)/max*100)+"%"}} /></div><span className="text-right">{format(r[section.chart!],"money")}</span></div>)}</div>}
      <div className="mt-4 max-h-[38rem] overflow-auto rounded-lg border border-slate-800"><table className="w-full text-left text-sm"><thead className="sticky top-0 z-10 bg-[#101d2e]"><tr className="border-b border-slate-600 text-slate-400">{section.columns.map(col=><th key={col.key} className="whitespace-nowrap px-3 py-2">{col.label}</th>)}</tr></thead><tbody>{section.rows.map((row,i)=><tr key={i} className="border-b border-slate-800 odd:bg-slate-900/25 hover:bg-cyan-950/20">{section.columns.map(col=><td key={col.key} className="whitespace-nowrap px-3 py-3 tabular-nums">{format(row[col.key],col.kind)}</td>)}</tr>)}</tbody></table></div>
    </>}
  </section>
}
