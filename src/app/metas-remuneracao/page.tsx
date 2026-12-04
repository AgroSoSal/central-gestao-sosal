import Link from "next/link"
import { revalidatePath } from "next/cache"
import { redirect } from "next/navigation"
import { createSupabaseServerClient } from "@/lib/supabase/server"

import { Suspense } from "react"
import { connection } from "next/server"
import { AnaliseCombinada } from "@/components/access/analise-combinada"

type Option = { chave: string; nome: string }
type Catalog = { diretoria: boolean; lojas: Option[]; linhas: Option[] }
type Card = { indicador: string; real: number | null; meta: number | null; atingimento: number | null; premio: number | null; fatia?: number | null; maximo?: number | null }
type Point = { data: string; acumulado: number; meta: number }
type Detail = { linha?: number; loja?: string; vendido: number; ritmo?: number; meta_venda?: number; margem_meta_pct?: number; saida?: number; lucro?: number }
type Preview = { tipo: string; chave: string; periodo: { ini:string; fim:string; mes_ref:string }; vendas_ate:string|null; venda_real:number; venda_ritmo:number|null; margem_pct:number|null; fixo:number|null; premio:number|null; total:number|null; maximo:number|null; cartoes:Card[]; detalhe:Detail[]; serie:Point[]; dde:{ estoque:number|null; pedidos:number|null; cmv90:number|null; sem_previsao?:number|null }; avisos:string[]; erro?:string }
const labels: Record<string,string> = { venda:"Venda", margem:"Margem", dde:"Estoque · DDE", rotativo:"Rotativo de balanço", inad:"Inadimplência", venda_130:"Supermeta de venda" }
const lines:Record<number,string> = { 1:"Nutrição",2:"Saúde",3:"Outros",4:"Pastagem" }
const brl = (v:number|null|undefined) => v == null ? "—" : new Intl.NumberFormat("pt-BR",{style:"currency",currency:"BRL"}).format(v)
const pct = (v:number|null|undefined) => v == null ? "—" : new Intl.NumberFormat("pt-BR",{style:"percent",maximumFractionDigits:1}).format(v)
const date = (v:string|null|undefined) => v ? v.split("-").reverse().join("/") : "—"
const format = (key:string,v:number|null) => v == null ? "Sem dados" : key === "dde" ? new Intl.NumberFormat("pt-BR",{maximumFractionDigits:1}).format(v)+" dias" : key.startsWith("venda") ? brl(v) : pct(v)
const cardClass = "rounded-2xl border border-slate-200 bg-white p-5 shadow-sm text-slate-900"

async function saveRotativo(form: FormData) {
  "use server"
  const loja = String(form.get("loja") ?? "")
  const data = String(form.get("data") ?? "")
  const estado = String(form.get("estado") ?? "")
  const target = "/metas-remuneracao?tipo=loja&chave="+encodeURIComponent(loja)
  const client = await createSupabaseServerClient()
  if (!client || !["enviado","pendente","dispensado"].includes(estado)) redirect(target+"&status=erro")
  const { data:{user} } = await client.auth.getUser()
  if (!user) redirect("/metas-remuneracao")
  const { error } = await client.rpc("erp_remuneracao_rotativo",{p_loja:loja,p_data:data,p_exigido:estado!=="dispensado",p_enviado:estado==="enviado"})
  revalidatePath("/metas-remuneracao")
  redirect(target+(error?"&status=erro":"&status=ok"))
}

function SalesChart({points}:{points:Point[]}) {
  if (!points.length) return <p className="text-sm text-slate-500">Nenhuma venda carregada.</p>
  const max = Math.max(1,...points.flatMap(p=>[p.acumulado,p.meta]))
  const min = Math.min(0,...points.flatMap(p=>[p.acumulado,p.meta]))
  const path = (key:"acumulado"|"meta") => points.map((p,i)=>(i?"L":"M")+" "+(20+i*560/Math.max(1,points.length-1))+" "+(180-160*(p[key]-min)/(max-min))).join(" ")
  return <div><svg viewBox="0 0 600 200" role="img" aria-label="Venda acumulada em comparação à meta proporcional" className="w-full"><path d="M20 20 V180 H580" stroke="#cbd5e1" fill="none"/><path d={path("meta")} fill="none" stroke="#64748b" strokeWidth="2" strokeDasharray="6 5"/><path d={path("acumulado")} fill="none" stroke="#0e1e4f" strokeWidth="3" strokeLinejoin="round"/>{points.map((p,i)=><circle key={p.data} cx={20+i*560/Math.max(1,points.length-1)} cy={180-160*(p.acumulado-min)/(max-min)} r="3" fill="#0e1e4f"><title>{date(p.data)}: {brl(p.acumulado)} · Meta {brl(p.meta)}</title></circle>)}</svg><div className="flex justify-between text-xs text-slate-500"><span>{date(points[0]?.data)}</span><span>{date(points.at(-1)?.data)}</span></div><p className="mt-2 text-xs text-slate-600">Linha azul: realizado acumulado · Tracejado: caminho da meta</p></div>
}

type PageProps = {searchParams:Promise<{tipo?:string;chave?:string;status?:string;modo?:string;responsavel?:string;loja?:string;linha?:string;mes?:string}>}
export default function RemuneracaoPage(props:PageProps) {
  return <Suspense fallback={<p role="status">Carregando indicadores…</p>}><RemuneracaoContent {...props}/></Suspense>
}
async function RemuneracaoContent({searchParams}:PageProps) {
  await connection()
  const params=await searchParams
  if(params.modo!=="remuneracao"&&!params.tipo&&!params.chave)return <AnaliseCombinada searchParams={searchParams}/>
  const client=await createSupabaseServerClient()
  if (!client) return <p>Conexão indisponível.</p>
  const {data:{user}}=await client.auth.getUser()
  if(!user) return <p>Entre para consultar o módulo.</p>
  const [{data,error},{data:accessState}]=await Promise.all([client.rpc("erp_remuneracao_catalogo"),client.rpc("erp_acesso_estado")])
  if(error) return <p role="alert">Não foi possível consultar as permissões do módulo.</p>
  const catalog=data as Catalog
  const options=[...catalog.lojas.map(o=>({...o,tipo:"loja"})),...catalog.linhas.map(o=>({...o,tipo:"linha"}))]
  if(!options.length) return <section className={cardClass}><h1 className="text-xl font-bold">Metas e remuneração</h1><p className="mt-2">Seu usuário ainda não possui autorização para este módulo.</p></section>
  const selected=options.find(o=>params.responsavel?o.tipo+":"+o.chave===params.responsavel:o.tipo===params.tipo&&o.chave===params.chave)??options[0]
  const query=new URLSearchParams(Object.entries({loja:params.loja??(selected.tipo==="loja"?selected.chave:""),linha:params.linha??(selected.tipo==="linha"?selected.chave:""),mes:params.mes??""}).filter(([,v])=>v)).toString()
  const [{data:raw,error:previewError},{data:history,error:historyError}]=await Promise.all([client.rpc("erp_remuneracao_previa",{p_tipo:selected.tipo,p_chave:selected.chave}),client.rpc("erp_remuneracao_fechamentos",{p_tipo:selected.tipo,p_chave:selected.chave})])
  const p=raw as Preview|null
  return <div className="space-y-6">
    <header className="rounded-2xl bg-[#0e1e4f] px-6 py-7 text-white"><p className="text-xs font-semibold uppercase tracking-widest text-blue-200">Gestão de desempenho · Homologação</p><h1 className="mt-2 text-3xl font-semibold">Metas e remuneração</h1><p className="mt-2 text-sm text-blue-100">Prévia de indicadores do mês comercial. Não constitui fechamento nem autorização de pagamento.</p></header>
    <nav className="flex flex-wrap gap-2" aria-label="Modo de consulta"><Link className="rounded-lg border bg-white px-4 py-2 text-sm font-semibold text-slate-800" href={"/metas-remuneracao?"+query}>Análise de metas · filtros combináveis</Link><span aria-current="page" className="rounded-lg border border-[#0e1e4f] bg-white px-4 py-2 text-sm font-bold text-slate-800">Remuneração por responsável</span>{catalog.diretoria&&<><Link className="rounded-lg border bg-white px-4 py-2 text-sm font-semibold" href="/metas-remuneracao/gestao">Visão da diretoria</Link><Link className="rounded-lg border bg-white px-4 py-2 text-sm font-semibold" href="/metas-remuneracao/gestao?aba=metas">Metas e parâmetros</Link></>}{accessState?.admin_usuarios===true&&<Link className="rounded-lg border bg-white px-4 py-2 text-sm font-semibold" href="/metas-remuneracao/acessos">Usuários e permissões</Link>}</nav>
    <section className={cardClass}><h2 className="font-bold">Painel de remuneração do responsável</h2><p className="mt-1 text-sm text-slate-600">Cada gerente possui sua própria régua. A remuneração considera o escopo completo do responsável e a competência atual, não um cruzamento parcial de filial e linha.</p>{options.length===1?<p className="mt-3 text-sm">Responsável autorizado: <strong>{selected.nome}</strong></p>:<form method="get" action="/metas-remuneracao" className="mt-4 flex flex-wrap items-end gap-3"><input type="hidden" name="modo" value="remuneracao"/>{Object.entries({loja:params.loja,linha:params.linha,mes:params.mes}).filter(([,v])=>v).map(([k,v])=><input key={k} type="hidden" name={k} value={v}/>)}<label className="grid gap-1 text-sm font-semibold">Responsável<select key={selected.tipo+selected.chave} name="responsavel" defaultValue={selected.tipo+":"+selected.chave} className="min-w-[220px] rounded-lg border border-slate-300 bg-white p-2 text-sm">{[["loja","Gerentes de filial"],["linha","Gerentes de linha"]].map(([tipo,label])=>{const group=options.filter(o=>o.tipo===tipo);return group.length>0&&<optgroup label={label} key={tipo}>{group.map(o=><option key={o.chave} value={o.tipo+":"+o.chave}>{o.nome}</option>)}</optgroup>})}</select></label><button className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold">Consultar remuneração</button></form>}</section>
    {previewError||!p||p.erro ? <p role="alert" className={cardClass}>Dados indisponíveis para o painel selecionado. Verifique a carga e a vigência das metas.</p> : <>
    <div className="flex flex-wrap items-end justify-between gap-2"><div><h2 className="text-2xl font-bold">{selected.nome}</h2><p className="text-sm text-slate-500">{date(p.periodo.ini)} a {date(p.periodo.fim)} · Vendas até {date(p.vendas_ate)}</p></div><span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-bold text-amber-900">PRÉVIA NÃO HOMOLOGADA</span></div>
    <div className="grid gap-3 md:grid-cols-3"><section className={cardClass}><p className="text-xs text-slate-500">Venda realizada</p><p className="mt-2 text-2xl font-bold">{brl(p.venda_real)}</p><p className="mt-2 text-sm text-slate-600">No ritmo: {brl(p.venda_ritmo)}</p></section><section className={cardClass}><p className="text-xs text-slate-500">Margem do mês</p><p className="mt-2 text-2xl font-bold">{pct(p.margem_pct)}</p><p className="mt-2 text-sm text-slate-600">Fonte: {p.tipo==="loja"?"Relatório de comissão":"Custo médio · saída"}</p></section><section className={cardClass}><p className="text-xs text-slate-500">{selected.tipo==="linha"&&p.fixo===null?"Acompanhamento de vendas":selected.tipo==="loja"?"Remuneração projetada · regra nova":"Remuneração projetada"}</p><p className="mt-2 text-2xl font-bold">{brl(selected.tipo==="linha"&&p.fixo===null?p.venda_ritmo:p.total)}</p>{p.fixo!==null&&<p className="mt-2 text-sm text-slate-600">Fixo {brl(p.fixo)} · Prêmio {brl(p.premio)}</p>}{p.maximo!=null&&<p className="mt-1 text-xs text-slate-600">Máximo previsto {brl(p.maximo)}</p>}{p.total===null&&p.fixo!==null&&<p className="mt-1 text-xs text-amber-800">Indicador ou remuneração indisponível.</p>}</section></div>
    {p.avisos.length>0&&<aside className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900"><strong>Pendências da prévia</strong><ul className="mt-2 list-disc space-y-1 pl-5">{p.avisos.map(a=><li key={a}>{a}</li>)}</ul></aside>}
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{p.cartoes.map(c=>{const a=c.atingimento;const color=a==null?"#94a3b8":a>=1?"#1e7a4f":a>=.8?"#b7791f":"#c8102e";return <section className={cardClass} key={c.indicador}><div className="flex justify-between gap-3"><h3 className="font-bold">{labels[c.indicador]??c.indicador}</h3><span style={{color}} className="font-bold">{pct(a)}</span></div><p className="mt-4 text-2xl font-semibold">{format(c.indicador,c.real)}</p><p className="mt-1 text-sm text-slate-500">Meta: {format(c.indicador,c.meta)}</p><div className="mt-4 h-2 overflow-hidden rounded bg-slate-100"><div className="h-full rounded" style={{width:Math.min(100,Math.max(0,(a??0)*100/(selected.tipo==="loja"?1.2:1)))+"%",backgroundColor:color}}/></div><div className="mt-2 flex justify-between text-xs text-slate-500"><span>0%</span>{selected.tipo==="loja"&&<span>80%</span>}<span>100%</span>{selected.tipo==="loja"&&<span>120%</span>}</div><p className="mt-4 text-sm">Prêmio: <strong>{brl(c.premio)}</strong>{c.fatia!=null&&" · "+pct(c.fatia)+" da margem"}</p><details className="mt-3 border-t border-slate-100 pt-3 text-xs text-slate-600"><summary className="cursor-pointer font-semibold">Ver de onde vem este número</summary><p className="mt-2">{["dde","inad"].includes(c.indicador)?"Meta ÷ realizado":"Realizado ÷ meta"}. Valores calculados no servidor.</p>{c.indicador==="dde"&&<p>Estoque {brl(p.dde.estoque)} · Pedidos {brl(p.dde.pedidos)} · CMV 90 dias {brl(p.dde.cmv90)}</p>}</details></section>})}</div>
    <section className={cardClass}><h3 className="mb-4 text-lg font-bold">Venda do mês, dia a dia</h3><SalesChart points={p.serie}/></section>
    <section className={cardClass}><h3 className="mb-4 text-lg font-bold">{selected.tipo==="loja"?"Resultado por linha":"Resultado por loja"}</h3><div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead className="border-b text-slate-500"><tr><th className="p-3">Dimensão</th><th className="p-3">Venda</th><th className="p-3">{selected.tipo==="loja"?"Projeção":"Saída"}</th><th className="p-3">{selected.tipo==="loja"?"Meta":"Lucro médio"}</th></tr></thead><tbody>{p.detalhe.map((d,i)=><tr className="border-b border-slate-100" key={d.loja??d.linha??i}><td className="p-3 font-medium">{d.loja??lines[d.linha??0]??"Sem linha"}</td><td className="p-3">{brl(d.vendido)}</td><td className="p-3">{brl(selected.tipo==="loja"?d.ritmo:d.saida)}</td><td className="p-3">{brl(selected.tipo==="loja"?d.meta_venda:d.lucro)}</td></tr>)}</tbody></table></div></section>
    {selected.tipo==="loja"&&<section className={cardClass}><h3 className="text-lg font-bold">Rotativo de balanço</h3><p className="mt-1 text-sm text-slate-600">Registre a situação da contagem diária.</p>{params.status&&<p role="status" className="mt-2 text-sm">{params.status==="ok"?"Lançamento registrado.":"Não foi possível registrar. Confira as permissões e a data."}</p>}<form action={saveRotativo} className="mt-4 flex flex-wrap items-end gap-3"><input type="hidden" name="loja" value={selected.chave}/><label className="grid gap-1 text-sm">Data<input name="data" type="date" min={p.periodo.ini} max={p.periodo.fim} required className="rounded-lg border border-slate-300 p-2"/></label><label className="grid gap-1 text-sm">Situação<select name="estado" className="rounded-lg border border-slate-300 p-2"><option value="enviado">Enviado</option><option value="pendente">Não enviado</option>{catalog.diretoria&&<option value="dispensado">Não exigido</option>}</select></label><button className="rounded-lg bg-[#0e1e4f] px-4 py-2 font-semibold text-white">Registrar</button></form></section>}
    <section className={cardClass}><h3 className="text-lg font-bold">Fechamentos e homologação</h3><p className="mt-2 text-sm text-slate-600">O fechamento oficial permanece bloqueado até conciliação das fontes e aprovação das regras pendentes. Não há dados fictícios ou pagamento automático.</p>{historyError?<p className="mt-3 text-sm text-amber-800">Histórico indisponível.</p>:Array.isArray(history)&&history.length>0?<div className="mt-3 space-y-2">{(history as {mes:string;status:string;gerado_em:string}[]).map(h=><div key={h.mes} className="flex justify-between rounded-lg border p-3 text-sm"><span>{date(h.mes)}</span><strong>{h.status}</strong></div>)}</div>:<p className="mt-3 text-sm text-slate-500">Nenhum fechamento histórico importado.</p>}</section>
    </>}
  </div>
}
