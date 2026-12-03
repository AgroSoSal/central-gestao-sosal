import { Suspense } from "react"
import { connection } from "next/server"
import { ShieldCheck, Database, CircleAlert, History } from "lucide-react"
import { createSupabaseServerClient } from "@/lib/supabase/server"
import { parseQaSnapshot, summarizeQa } from "@/domains/gestao/qa-summary"

const labels: Record<string,string> = {
  compras:"Compras", despesas:"Despesas", estoque:"Estoque", lotes:"Lotes",
  notas_canceladas:"Notas canceladas", receber:"Contas a receber", recebidos:"Recebidos", vendas:"Vendas",
  titulos_abertos:"Títulos abertos", titulos_pagos:"Títulos pagos", pedidos_compra:"Pedidos de compra", comissoes:"Comissões"
}
const statuses = {ok:"Conciliado",sem_controle:"Sem controle",divergencia:"Divergência",revisar_recencia:"Revisar atualização"}
const number = new Intl.NumberFormat("pt-BR")
const date = new Intl.DateTimeFormat("pt-BR",{dateStyle:"short",timeStyle:"short",timeZone:"America/Campo_Grande"})
function formatDate(value: string | null) { return value ? date.format(new Date(value)) : "Sem registro" }
function value(n: number | null) { return n === null ? "—" : number.format(n) }

export default function Page() {
  return <Suspense fallback={<p role="status">Carregando verificações de qualidade…</p>}><QualityContent /></Suspense>
}
async function QualityContent() {
  await connection()
  const db = await createSupabaseServerClient()
  if (!db) return <p role="alert">Conexão indisponível. Tente novamente.</p>
  const {data:{user},error:authError}=await db.auth.getUser()
  if (!user || authError) return <p role="alert">Faça login para consultar a qualidade dos dados.</p>
  const {data,error}=await db.rpc("fn_gestao_qa_resumo")
  if (error) return <p role="alert" className="rounded-xl border p-5">Não foi possível consultar a auditoria. Verifique a autorização de Master ativo ou tente novamente.</p>
  const parsed = parseQaSnapshot(data)
  if (!parsed.success) return <p role="alert">Nenhuma verificação válida disponível. Não interprete a ausência de dados como ausência de falhas.</p>
  const snapshot = parsed.data
  const summary = summarizeQa(snapshot)
  // This is a request-time Server Component (connection() above), never cached.
  // eslint-disable-next-line react-hooks/purity
  const stale = Date.now() - new Date(snapshot.executado_em).getTime() > 36*60*60*1000
  return <div className="mx-auto max-w-7xl space-y-6">
    <header className="rounded-2xl border bg-card p-6">
      <div className="flex items-center gap-3"><ShieldCheck className="h-7 w-7 text-emerald-600" aria-hidden="true"/><h1 className="text-2xl font-bold tracking-tight">Central de Qualidade</h1></div>
      <p className="mt-2 text-sm text-muted-foreground">Auditoria de cargas, consistência quantitativa e sinais de duplicidade.</p>
      <p className="mt-3 text-xs text-muted-foreground">Última verificação: {formatDate(snapshot.executado_em)} · Horário de Campo Grande · Rotina diária às 08h15</p>
    </header>
    {stale && <p role="alert" className="rounded-xl border border-amber-500 p-4 text-amber-700">A verificação tem mais de 36 horas. Revise a execução da rotina antes de usar os indicadores.</p>}
    <section aria-label="Indicadores" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      {[{label:"Registros conferidos",n:summary.records,icon:Database},{label:"Cargas conciliadas",n:summary.reconciled,icon:ShieldCheck},{label:"Alertas da auditoria",n:summary.alerts,icon:CircleAlert},{label:"Excedentes em chaves candidatas",n:summary.extraRows,icon:History}].map(m=><article key={m.label} className="rounded-xl border bg-card p-5"><m.icon className="mb-3 size-5 text-muted-foreground" aria-hidden="true"/><p className="text-xs text-muted-foreground">{m.label}</p><p className="mt-2 text-2xl font-bold tabular-nums">{value(m.n)}</p></article>)}
    </section>
    <section className="rounded-xl border bg-card p-5"><h2 className="text-lg font-semibold">Conciliação de cargas</h2><p className="mt-1 text-xs text-muted-foreground">Contagem interna versus controle de carga; não certifica valores contra o SISCOM.</p>
      <div className="mt-4 overflow-x-auto"><table className="w-full min-w-[620px] text-sm"><thead className="border-b text-left text-muted-foreground"><tr>{["Tabela","Registros","Controle","Diferença","Situação"].map(h=><th key={h} scope="col" className="p-3">{h}</th>)}</tr></thead><tbody>{snapshot.cargas.map(c=><tr key={c.tabela} className="border-b last:border-0"><th scope="row" className="p-3 text-left font-medium">{labels[c.tabela]??c.tabela}</th><td className="p-3 tabular-nums">{value(c.registros)}</td><td className="p-3 tabular-nums">{value(c.registrados)}</td><td className="p-3 tabular-nums">{value(c.diferenca)}</td><td className="p-3">{statuses[c.situacao]}</td></tr>)}</tbody></table></div>
    </section>
    <div className="grid gap-4 xl:grid-cols-2">
      <section className="rounded-xl border bg-card p-5"><h2 className="font-semibold">Chaves candidatas</h2><p className="mt-1 text-xs text-muted-foreground">Repetições são sinais para investigação, não confirmação de duplicidade indevida.</p><div className="mt-4 space-y-3">{snapshot.chaves_candidatas.map(c=><div key={c.tabela} className="flex items-center justify-between gap-3 border-b pb-3 last:border-0"><span>{labels[c.tabela]??c.tabela}</span><span className="text-sm tabular-nums">{value(c.excedentes)} excedentes · {value(c.grupos)} grupos</span></div>)}</div></section>
      <section className="rounded-xl border bg-card p-5"><h2 className="font-semibold">Atualização das fontes RPA</h2><p className="mt-1 text-xs text-muted-foreground">Última importação registrada; ausência de movimento não comprova falha.</p><div className="mt-4 space-y-3">{snapshot.recencia_rpa.map(r=><div key={r.fonte} className="flex flex-wrap justify-between gap-2 border-b pb-3 last:border-0"><span>{labels[r.fonte]??r.fonte}</span><span className="text-sm tabular-nums">{formatDate(r.ultimo)}</span></div>)}</div></section>
    </div>
    <section className="rounded-xl border bg-card p-5"><h2 className="font-semibold">Histórico de verificações</h2><div className="mt-4 overflow-x-auto"><table className="w-full text-sm"><thead className="border-b text-left text-muted-foreground"><tr><th scope="col" className="p-3">Execução</th><th scope="col" className="p-3">Alertas</th></tr></thead><tbody>{snapshot.historico.map(h=><tr className="border-b last:border-0" key={h.dia}><td className="p-3">{formatDate(h.executado_em)}</td><td className="p-3 tabular-nums">{h.alertas}</td></tr>)}</tbody></table></div></section>
  </div>
}
