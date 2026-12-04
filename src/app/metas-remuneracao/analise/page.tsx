import Link from "next/link"
import { Suspense } from "react"
import { connection } from "next/server"
import { createSupabaseServerClient } from "@/lib/supabase/server"

type Metric={venda:number|null;meta_venda:number|null;atingimento:number|null;margem_pct:number|null;margem_meta_pct:number|null;estoque:number|null;pedidos:number|null;cmv90:number|null;dde:number|null;sem_previsao:number|null;dados_ate:string|null}
type Detail=Metric&{loja:string;linha:number;nome:string}
type Analysis={periodo:{mes:string;ini:string;fim:string;atual:boolean};lojas:string[];linhas:{id:number;nome:string}[];total:Metric&{n:number;metas_cadastradas:number};detalhe:Detail[];serie:{data:string;venda:number;acumulado:number}[];fontes_atualizadas_em:string|null}
type Props={searchParams:Promise<{loja?:string;linha?:string;mes?:string}>}
const money=(n:number|null)=>n==null?"—":new Intl.NumberFormat("pt-BR",{style:"currency",currency:"BRL"}).format(n)
const pct=(n:number|null)=>n==null?"—":new Intl.NumberFormat("pt-BR",{style:"percent",maximumFractionDigits:1}).format(n)
const days=(n:number|null)=>n==null?"—":new Intl.NumberFormat("pt-BR",{maximumFractionDigits:1}).format(n)+" dias"
const date=(v:string|null)=>v?v.slice(0,10).split("-").reverse().join("/"):"—"
const field="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900"
const btn="rounded-lg bg-[#0e1e4f] px-4 py-2.5 text-sm font-semibold text-white"
const card="rounded-2xl border border-slate-200 bg-white p-5 text-slate-900 shadow-sm"
const base="/metas-remuneracao/analise"
function currentMonth(){const parts=new Intl.DateTimeFormat("en-US",{timeZone:"America/Cuiaba",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(new Date());const num=(k:string)=>Number(parts.find(p=>p.type===k)?.value);return new Date(Date.UTC(num("year"),num("month")-1+(num("day")>=26?1:0),1)).toISOString().slice(0,7)}
export default function AnalisePage(props:Props){return <Suspense fallback={<p role="status">Carregando análise comercial…</p>}><Content {...props}/></Suspense>}
async function Content({searchParams}:Props){
 await connection()
 const params=await searchParams
 const client=await createSupabaseServerClient()
 if(!client)return <p>Conexão indisponível.</p>
 const {data:{user}}=await client.auth.getUser()
 if(!user)return <p>Entre para continuar.</p>
 const loja=params.loja||null, linha=params.linha?Number(params.linha):null, mes=params.mes||null
 const header=<header className="rounded-2xl bg-[#0e1e4f] p-6 text-white"><Link href="/metas-remuneracao" className="text-sm text-blue-200">← Painéis de remuneração</Link><h1 className="mt-3 text-3xl font-semibold">Análise combinada de metas</h1><p className="mt-2 text-sm text-blue-100">Cruze filial, linha de negócio e mês comercial. A análise não altera o cálculo de remuneração.</p></header>
 if((linha!==null&&(!Number.isInteger(linha)||linha<1||linha>4))||(mes!==null&&!/^\d{4}-\d{2}$/.test(mes)))return <div className="space-y-4">{header}<section className={card}>Filtro inválido. <Link className="underline" href={base}>Limpar filtros</Link></section></div>
 const {data,error}=await client.rpc("erp_remuneracao_analise",{p_loja:loja,p_linha:linha,p_mes:mes?mes+"-01":null})
 if(error||!data)return <div className="space-y-4">{header}<section role="alert" className={card}><p>{error?.code==="42501"?"Este recorte não está autorizado para seu cargo.":error?.code==="22023"?"Competência ou filtro inválido.":"Não foi possível carregar a análise neste momento."}</p><Link className="mt-3 inline-block underline" href={base}>Voltar aos filtros autorizados</Link></section></div>
 const a=data as Analysis,t=a.total
 const selectedLoja=loja??(a.lojas.length===1?a.lojas[0]:"")
 const selectedLinha=linha?.toString()??(a.linhas.length===1?String(a.linhas[0].id):"")
 const activeLine=a.linhas.find(x=>String(x.id)===selectedLinha)
 const gap=t.venda!=null&&t.meta_venda!=null?t.meta_venda-t.venda:null
 const ceiling=Math.max(1,...a.serie.map(x=>Math.abs(x.acumulado)),Math.abs(t.meta_venda??0))
 return <div className="space-y-5">{header}
 <section className={card}><h2 className="mb-4 text-lg font-bold">Filtros combináveis</h2><form action={base} method="get" className="grid items-end gap-3 md:grid-cols-3 xl:grid-cols-5">
 <label className="grid gap-1 text-sm font-medium">Filial{a.lojas.length===1?<><input className={field+" bg-slate-100"} value={a.lojas[0]} readOnly/><input type="hidden" name="loja" value={a.lojas[0]}/></>:<select name="loja" className={field} defaultValue={selectedLoja}><option value="">Todas as filiais autorizadas</option>{a.lojas.map(x=><option key={x} value={x}>{x}</option>)}</select>}</label>
 <label className="grid gap-1 text-sm font-medium">Linha de negócio{a.linhas.length===1?<><input className={field+" bg-slate-100"} value={a.linhas[0].nome} readOnly/><input type="hidden" name="linha" value={a.linhas[0].id}/></>:<select name="linha" className={field} defaultValue={selectedLinha}><option value="">Todas as linhas autorizadas</option>{a.linhas.map(x=><option key={x.id} value={x.id}>{x.nome}</option>)}</select>}</label>
 <label className="grid gap-1 text-sm font-medium">Competência comercial<input name="mes" type="month" className={field} defaultValue={a.periodo.mes.slice(0,7)} min="2025-01" max={currentMonth()} required/></label>
 <button className={btn}>Aplicar filtros</button><Link href={base} className="rounded-lg border border-slate-300 px-4 py-2.5 text-center text-sm font-semibold">Limpar filtros</Link></form>
 <div className="mt-4 flex flex-wrap items-center gap-2 text-xs"><span className="rounded-full bg-slate-100 px-3 py-1 font-semibold">{selectedLoja||"Filiais autorizadas"}</span><span className="rounded-full bg-slate-100 px-3 py-1 font-semibold">{activeLine?.nome||"Linhas autorizadas"}</span><span className="rounded-full bg-slate-100 px-3 py-1 font-semibold">{date(a.periodo.ini)} a {date(a.periodo.fim)}</span></div><p className="mt-3 text-xs text-slate-500">Escopo: {t.n} combinações filial × linha nas seis lojas do ERP. Vendas registradas até {date(t.dados_ate)}.{a.fontes_atualizadas_em?" Fontes atualizadas em "+new Intl.DateTimeFormat("pt-BR",{dateStyle:"short",timeStyle:"short",timeZone:"America/Cuiaba"}).format(new Date(a.fontes_atualizadas_em))+".":""}</p></section>
 {t.metas_cadastradas<t.n&&<aside className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">Metas cadastradas para {t.metas_cadastradas} de {t.n} combinações nesta competência. A meta total e o atingimento ficam indisponíveis quando a cobertura é incompleta.</aside>}
 {!a.periodo.atual&&<aside className="rounded-xl border bg-white p-4 text-sm text-slate-600">Consulta histórica de vendas. Estoque e DDE do passado não são reconstruídos com o estoque de hoje.</aside>}
 <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
 {[["Venda realizada",money(t.venda),"Vendas da competência"],["Meta de venda",money(t.meta_venda),"Soma das metas por filial e linha"],["Atingimento",pct(t.atingimento),gap==null?"Meta indisponível":gap>0?"Faltam "+money(gap):"Meta atingida"],["Margem a custo médio",pct(t.margem_pct),"Meta ponderada: "+pct(t.margem_meta_pct)]].map(([label,value,note])=><section className={card} key={label}><p className="text-xs font-medium text-slate-500">{label}</p><p className="mt-2 text-2xl font-bold">{value}</p><p className="mt-2 text-xs text-slate-600">{note}</p></section>)}</div>
 {a.periodo.atual&&<div className="grid gap-3 sm:grid-cols-3">{[["Estoque atual",money(t.estoque)],["Pedidos em aberto",money(t.pedidos)],["DDE comercial",days(t.dde)]].map(([label,value])=><section className={card} key={label}><p className="text-xs text-slate-500">{label}</p><p className="mt-2 text-xl font-bold">{value}</p></section>)}<p className="sm:col-span-3 text-xs text-slate-500">DDE calculado pelos componentes das filiais selecionadas, sujeito às regras vigentes e às previsões de chegada. {t.sem_previsao!=null&&t.sem_previsao>0?"Pedidos sem previsão: "+money(t.sem_previsao)+".":""} Não é o DDE oficial da remuneração de um gerente de linha.</p></div>}
 <section className={card}><h2 className="mb-4 text-lg font-bold">Evolução das vendas acumuladas</h2>{a.serie.length?<><div className="flex items-end gap-1 overflow-x-auto pb-2" role="img" aria-label="Gráfico de vendas acumuladas por dia">{a.serie.map(x=><div key={x.data} className="flex min-w-5 flex-1 flex-col items-center justify-end gap-1"><div className="relative flex h-36 w-full items-end rounded-t bg-slate-50"><div title={date(x.data)+": "+money(x.acumulado)} className="w-full rounded-t bg-[#25598a]" style={{height:Math.max(1,Math.min(100,Math.max(0,x.acumulado)/ceiling*100))+"%"}}/></div><span className="text-[10px] text-slate-500">{x.data.slice(8)}</span></div>)}</div><details className="mt-3 text-sm"><summary className="cursor-pointer">Ver valores diários</summary><div className="overflow-x-auto"><table className="mt-2 w-full text-left text-sm"><thead><tr className="border-b"><th className="p-2">Data</th><th className="p-2">Venda do dia</th><th className="p-2">Acumulado</th></tr></thead><tbody>{a.serie.map(x=><tr key={x.data} className="border-b"><td className="p-2">{date(x.data)}</td><td className="p-2">{money(x.venda)}</td><td className="p-2">{money(x.acumulado)}</td></tr>)}</tbody></table></div></details></>:<p className="text-sm text-slate-500">Nenhum registro de venda no recorte.</p>}</section>
 <section className={card}><h2 className="mb-4 text-lg font-bold">Detalhamento por filial e linha</h2><div className="overflow-x-auto"><table className="w-full whitespace-nowrap text-left text-sm"><thead className="border-b text-xs text-slate-500"><tr>{["Filial","Linha","Venda","Meta","Atingimento","Margem","Meta margem",...(a.periodo.atual?["DDE"]:[])].map(h=><th key={h} className="p-3">{h}</th>)}</tr></thead><tbody>{a.detalhe.map(d=><tr key={d.loja+":"+d.linha} className="border-b border-slate-100"><td className="p-3 font-semibold">{d.loja}</td><td className="p-3">{d.nome}</td><td className="p-3">{money(d.venda)}</td><td className="p-3">{money(d.meta_venda)}</td><td className="p-3">{pct(d.atingimento)}</td><td className="p-3">{pct(d.margem_pct)}</td><td className="p-3">{pct(d.margem_meta_pct)}</td>{a.periodo.atual&&<td className="p-3">{days(d.dde)}</td>}</tr>)}</tbody></table></div></section>
 <p className="text-xs text-slate-500">Análise comercial: margem de saída a custo médio, não margem oficial de comissão. Metas de loja × linha da competência exata, não metas globais do gerente de linha. Remuneração, inadimplência e rotativo permanecem nos painéis com seus respectivos escopos.</p>
 </div>
}
