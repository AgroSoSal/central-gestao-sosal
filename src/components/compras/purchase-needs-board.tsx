"use client"
import {normalizeBoardPriority} from "@/domains/compras/domain/buyer-dashboard"
import {needWorklistAction} from "@/domains/compras/domain/need-worklist"
import type {transferSummary} from "@/domains/compras/domain/transfer-suggestions"
import {Fragment,useCallback,useMemo,useState} from "react"
import {PurchaseRefreshButton,usePurchaseTransition} from "./purchase-loading"
import Link from "next/link"
import {useRouter} from "next/navigation"
import {AlertTriangle,PackageSearch,ShoppingCart,Clock,Filter,Search,ArrowRight,ChevronDown,ChevronRight,MapPin,ArrowLeftRight} from "lucide-react"
import {branchDetails,isNeed,needSummary,type NeedRow,type NeedPriority,type NeedBranchDetail} from "@/domains/compras/domain/purchase-needs"
const money=new Intl.NumberFormat("pt-BR",{style:"currency",currency:"BRL"})
const number=new Intl.NumberFormat("pt-BR",{maximumFractionDigits:1})
const fmt=(n:number|null)=>n===null?"—":number.format(n)
const cash=(n:number|null)=>n===null?"—":money.format(n)
const branches=[["REDE","Rede consolidada"],["BDS","Bandeirantes"],["CG","Campo Grande"],["RIO","Rio Verde"],["CX","Coxim"],["PG","Pedro Gomes"],["AN","Anastácio"]]
const lines:Record<number,string>={1:"Nutrição",2:"Saúde",3:"Outros",4:"Pastagem"}
const priorities:Record<NeedPriority,string>={ruptura:"Ruptura",critica:"Crítica · até 15 dias",reposicao:"Reposição",acompanhar:"Acompanhar pedidos",pendente:"Dados pendentes",adequado:"Cobertura adequada"}
const tone:Record<NeedPriority,string>={ruptura:"border-red-500/30 bg-red-500/10 text-red-600 dark:text-red-300",critica:"border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-200",reposicao:"border-blue-500/30 bg-blue-500/10 text-blue-700 dark:text-blue-300",acompanhar:"border-violet-500/30 bg-violet-500/10 text-violet-700 dark:text-violet-300",pendente:"border-amber-500/30 text-amber-700 dark:text-amber-200",adequado:"border-border text-muted-foreground"}
const norm=(s:string)=>s.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase()
const pageSize=40
const branchNames = Object.fromEntries(branches)
const localLabels:Record<NeedBranchDetail["status"],string>={...priorities,sem_giro:"Sem giro positivo"}
const localTone:Record<NeedBranchDetail["status"],string>={...tone,sem_giro:"border-border text-muted-foreground"}
function BranchDetailTable({row,detail,branch}:{row:NeedRow;detail:NeedBranchDetail[]|null;branch:string}){
 if(!detail)return <div className="p-5 text-sm text-amber-600 dark:text-amber-200">Detalhamento indisponível. Atualize os dados da carteira.</div>
 const positive=detail.filter(d=>d.quantity!==null&&d.quantity>0)
 const total=positive.reduce((sum,d)=>sum+d.quantity!,0)
 const localRupture=detail.filter(d=>d.status==="ruptura")
 const excess=detail.filter(d=>(d.excess??0)>0)
 return <section className="space-y-3 rounded-xl border border-border bg-background p-4" aria-label={"Estoque por filial de "+row.product.produto_cod}>
 <div className="flex flex-wrap items-start justify-between gap-3"><div><h3 className="text-sm font-bold text-foreground">Análise de estoque por filial</h3><p className="mt-1 text-xs text-muted-foreground">SKU {row.product.produto_cod} · {row.product.descricao??""} · DDE meta do subgrupo: {fmt(row.target)} dias</p></div><div className="flex flex-wrap gap-2 text-xs"><span className="rounded border border-red-500/30 bg-red-500/10 px-2 py-1 text-red-600 dark:text-red-300">Ruptura física: {localRupture.map(d=>d.branch).join(", ")||"Nenhuma"}</span><span className="rounded border px-2 py-1">Necessidade bruta local: {fmt(total)} un.</span></div></div>
 <div className="overflow-x-auto"><table className="erp-table w-full min-w-[1000px] text-xs"><thead className="bg-muted/50"><tr>{["Filial","Situação","Estoque físico","Pedidos SISCOM","Segurados","Web em análise","Venda 90d","Venda/dia","DDE físico","DDE + pedidos","DDE meta","Necessidade local","Excesso físico potencial","Valor estimado"].map(h=><th key={h} className="whitespace-nowrap px-2 py-2 text-left">{h}</th>)}</tr></thead><tbody className="divide-y divide-border">{detail.map(d=><tr key={d.branch} className={branch===d.branch?"bg-primary/5":""}><td className="whitespace-nowrap p-2 font-semibold">{d.branch} · {branches.find(([id])=>id===d.branch)?.[1]}</td><td className="p-2"><span className={"inline-flex rounded-md border px-2 py-1 font-semibold "+localTone[d.status]}>{localLabels[d.status]}</span></td><td className={"p-2 font-bold tabular-nums "+(d.stock===0&&d.daily!==null?"text-red-600 dark:text-red-300":"")}>{fmt(d.stock)}</td>{[d.incoming,d.held,d.internal,d.sales90,d.daily,d.dde,d.ddeIncoming,d.target].map((v,i)=><td key={i} className="p-2 tabular-nums">{fmt(v)}</td>)}<td className="p-2 font-bold tabular-nums text-primary">{fmt(d.quantity)}</td><td className="p-2 font-semibold tabular-nums">{fmt(d.excess)}</td><td className="p-2 tabular-nums">{cash(d.estimate)}</td></tr>)}</tbody></table></div>
 {positive.length>0&&excess.length>0&&<p className="rounded-lg border border-emerald-500/30 bg-emerald-500/5 p-3 text-xs"><strong>Conferir transferência antes de comprar:</strong> estoque físico acima da meta em {excess.map(d=>d.branch+" ("+fmt(d.excess)+" un.)").join(", ")}. Necessidades em {positive.map(d=>d.branch+" ("+fmt(d.quantity)+" un.)").join(", ")}. É uma sinalização consultiva; confira disponibilidade, logística e aprovação.</p>}
 <p className="text-[11px] text-muted-foreground">Ruptura física = estoque zero com giro positivo, mesmo que haja pedidos pendentes. A quantidade local desconta pedidos elegíveis e compromissos web. O excesso potencial usa somente estoque físico acima do DDE meta, com giro positivo; sem giro ou dados faltantes não geram sugestão automática. A soma das necessidades locais pode superar a necessidade consolidada por causa da distribuição desigual do estoque e dos arredondamentos. Não representa autorização financeira nem ordem de transferência.</p>
 </section>
}

function MobileBranchDetails({detail,branch}:{detail:NeedBranchDetail[]|null;branch:string}){
 if(!detail)return <p className="text-xs text-muted-foreground">Detalhamento por filial indisponível nesta consulta.</p>
 const ordered=branch==="REDE"?detail:[...detail].sort((a,b)=>Number(b.branch===branch)-Number(a.branch===branch))
 return <div className="space-y-2">
  <h3 className="text-xs font-bold uppercase tracking-wide text-muted-foreground">Estoque por filial</h3>
  {ordered.map(d=><details key={d.branch} className="rounded-lg border border-border bg-background">
   <summary className="cursor-pointer px-3 py-2.5 text-sm font-semibold">
    {branchNames[d.branch]??d.branch}<span className="ml-2 text-xs font-normal text-muted-foreground">{localLabels[d.status]}</span>
   </summary>
   <dl className="grid grid-cols-2 gap-x-3 gap-y-2 border-t px-3 py-3 text-xs">
    {([["Estoque físico",d.stock],["Pedidos SISCOM",d.incoming],["Segurados",d.held],["Web em análise",d.internal],["Venda em 90 dias",d.sales90],["Venda/dia",d.daily],["DDE físico",d.dde],["DDE + pedidos",d.ddeIncoming],["DDE meta",d.target],["Necessidade local",d.quantity],["Excesso físico potencial",d.excess]] as const).map(([label,value])=><div key={label} className="min-w-0"><dt className="text-muted-foreground">{label}</dt><dd className="font-semibold tabular-nums">{fmt(value)}</dd></div>)}
    <div><dt className="text-muted-foreground">Valor estimado</dt><dd className="font-semibold tabular-nums">{cash(d.estimate)}</dd></div>
   </dl>
  </details>)}
  <p className="text-xs text-muted-foreground">Necessidades locais e saldo consolidado podem diferir. Os valores não autorizam compra nem transferência.</p>
 </div>
}

export function NeedBranchPicker({branch,allowedBranches}:{branch:string;allowedBranches?:readonly string[]}){
 const router=useRouter(),run=usePurchaseTransition()
 return <label className="text-xs font-medium">Filial<select className="erp-field mt-1 block w-full min-w-0 px-3" value={branch} onChange={e=>{const filial=e.target.value;run(()=>router.push("/compras/comprador/necessidades?filial="+encodeURIComponent(filial)))}}>{branches.filter(([id])=>!allowedBranches||allowedBranches.includes(id)||id===branch).map(([id,n])=><option key={id} value={id}>{n}</option>)}</select></label>
}
export function PurchaseNeedsBoard({rows,branch,month,base,stockAt,ordersAt,excluded,material,warnings,transfers,initialSearch="",initialPriority,isMaster=false,allowedBranches}:{rows:NeedRow[];branch:string;month:string;base:string;stockAt:string;ordersAt:string;excluded:number;material:number;warnings:string[];transfers:ReturnType<typeof transferSummary>|null;initialSearch?:string;initialPriority?:string;isMaster?:boolean;allowedBranches?:readonly string[]}){
 const [search,setSearch]=useState(initialSearch),[line,setLine]=useState(""),[group,setGroup]=useState(""),[supplier,setSupplier]=useState(""),[abc,setAbc]=useState(""),[priority,setPriority]=useState<string>(normalizeBoardPriority(initialPriority)),[page,setPage]=useState(0),[selected,setSelected]=useState<string[]>([])
 const [sort,setSort]=useState("priority")
 const [showAdvanced,setShowAdvanced]=useState(false)
 const [expanded,setExpanded]=useState<string|null>(null)
 const detailsByCode=useMemo(()=>new Map(rows.map(r=>[r.product.produto_cod,branchDetails(r)])),[rows])
 const localRupture=useCallback((r:NeedRow)=>detailsByCode.get(r.product.produto_cod)?.some(d=>d.status==="ruptura"&&(branch==="REDE"||d.branch===branch))??false,[detailsByCode,branch])
 const baseFilter=useMemo(()=>rows.filter(r=>(!line||String(r.product.linha)===line)&&(!abc||r.abc===abc)&&(!search||norm([r.product.produto_cod,r.product.descricao,r.product.marca,r.product.fornecedor,r.product.grupo_subgrupo].join(" ")).includes(norm(search.trim())))),[rows,line,abc,search])
 const groups=useMemo(()=>[...new Set(baseFilter.filter(r=>!supplier||r.product.fornecedor===supplier).map(r=>r.product.grupo_subgrupo??"").filter(Boolean))].sort((a,b)=>a.localeCompare(b,"pt-BR")),[baseFilter,supplier])
 const suppliers=useMemo(()=>[...new Set(baseFilter.filter(r=>!group||r.product.grupo_subgrupo===group).map(r=>r.product.fornecedor??"").filter(Boolean))].sort((a,b)=>a.localeCompare(b,"pt-BR")),[baseFilter,group])
 const scoped=useMemo(()=>baseFilter.filter(r=>(!group||r.product.grupo_subgrupo===group)&&(!supplier||r.product.fornecedor===supplier)),[baseFilter,group,supplier])
 const totals=useMemo(()=>needSummary(scoped),[scoped])
 const localCount=scoped.filter(localRupture).length
 const filtered=useMemo(()=>{
  const list=scoped.filter(r=>priority==="todos"?true:priority==="necessidade"?isNeed(r):priority==="ruptura_filial"?localRupture(r):r.priority===priority)
  if(sort==="valor")list.sort((a,b)=>(b.estimate??-1)-(a.estimate??-1))
  if(sort==="quantidade")list.sort((a,b)=>(b.quantity??-1)-(a.quantity??-1))
  if(sort==="dde")list.sort((a,b)=>(a.dde??Infinity)-(b.dde??Infinity))
  return list
 },[scoped,priority,sort,localRupture])
 const pages=Math.max(1,Math.ceil(filtered.length/pageSize)),current=Math.min(page,pages-1),visible=filtered.slice(current*pageSize,(current+1)*pageSize)
 const byCode=useMemo(()=>new Map(rows.map(r=>[r.product.produto_cod,r])),[rows])
 const chosen=selected.map(c=>byCode.get(c)).filter((r):r is NeedRow=>!!r&&isNeed(r))
 function rowInsight(row:NeedRow){
  const detail=detailsByCode.get(row.product.produto_cod)??[]
  const affected=detail.filter(d=>(branch==="REDE"||d.branch===branch)&&(d.status==="ruptura"||(d.quantity??0)>0))
  const mayTransfer=affected.some(d=>(d.quantity??0)>0)&&detail.some(d=>(d.excess??0)>0&&!affected.some(a=>a.branch===d.branch))
  return {affected,action:needWorklistAction(row.priority,mayTransfer,affected.some(d=>d.status==="ruptura"))}
 }
 const chosenSupplier=chosen[0]?.product.fornecedor??null
 const canChoose=(r:NeedRow)=>isNeed(r)&&!!r.product.fornecedor&&r.cost!==null&&(!chosenSupplier||chosenSupplier===r.product.fornecedor)&&(chosen.length<40||selected.includes(r.product.produto_cod))
 function toggle(r:NeedRow){if(selected.includes(r.product.produto_cod))setSelected(s=>s.filter(c=>c!==r.product.produto_cod));else if(canChoose(r))setSelected(s=>[...s,r.product.produto_cod])}
 const selectedTotal=chosen.reduce((s,r)=>s+(r.estimate??0),0)
 const orderHref="/compras/novo-pedido?"+new URLSearchParams({filial:branch,selecionados:chosen.map(r=>r.product.produto_cod).join(",")})
 const card=(title:string,value:string,sub:string,key:string,style:string,Icon:typeof PackageSearch)=><button type="button" aria-pressed={priority===key} onClick={()=>{setPriority(key);setPage(0)}} className={"erp-surface flex min-h-[88px] min-w-0 flex-col items-start rounded-xl border p-3 text-left sm:min-h-28 sm:p-4 transition hover:border-primary "+(priority===key?"ring-2 ring-primary/40 ":"")}><span className="flex w-full items-center justify-between gap-2 text-xs font-medium text-muted-foreground">{title}<Icon size={17} className={style}/></span><strong className={"mt-2 max-w-full break-words text-xl tabular-nums sm:text-2xl "+style}>{value}</strong><span className="mt-1 text-[11px] text-muted-foreground">{sub}</span></button>
 return <main className="mx-auto max-w-[1680px] space-y-4 pb-24">
  <header className="erp-surface rounded-2xl border p-5"><div className="flex flex-wrap items-start justify-between gap-4"><div><p className="text-xs font-semibold uppercase tracking-widest text-primary">Planejamento de compras · carteira de reposição</p><h1 className="mt-2 text-2xl font-bold tracking-tight sm:text-3xl">Necessidade de compras</h1><p className="mt-2 text-sm text-muted-foreground">Veja o que falta em cada filial, entenda a prioridade e decida o próximo passo.</p><p className="mt-2 text-xs text-muted-foreground">Base {base.split("-").reverse().join("/")} · DDE meta {month.slice(0,7).split("-").reverse().join("/")} · Estoque {new Date(stockAt).toLocaleString("pt-BR",{timeZone:"America/Campo_Grande"})} · Carteira {new Date(ordersAt).toLocaleString("pt-BR",{timeZone:"America/Campo_Grande"})}</p></div><div className="flex items-end gap-2"><span className="self-center text-sm font-semibold text-muted-foreground">{branches.find(([id])=>id===branch)?.[1]}</span><PurchaseRefreshButton compact label="Atualizar dados" className="rounded-lg border p-3"/></div></div></header>
  <section className="erp-surface rounded-xl border p-4">
   <div className="mb-3 flex items-center justify-between gap-3"><h2 className="flex items-center gap-2 text-sm font-bold"><Filter size={16}/> Filtrar carteira de reposição</h2><button className="text-xs font-semibold text-primary underline" onClick={()=>{setSearch("");setLine("");setGroup("");setSupplier("");setAbc("");setPriority("necessidade");setSort("priority");setPage(0);}}>Limpar filtros</button></div>
   <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7">
    <NeedBranchPicker branch={branch} allowedBranches={allowedBranches}/>
    <label className="text-xs font-medium sm:col-span-2">Busca opcional<div className="relative mt-1"><Search className="absolute left-3 top-3 text-muted-foreground" size={16}/><input className="erp-field w-full pl-9 pr-3" value={search} onChange={e=>{setSearch(e.target.value);setGroup("");setSupplier("");setPage(0)}} placeholder="Código, produto, marca ou fornecedor"/></div></label>
    <div id="mobile-filtros-avancados" className={showAdvanced?"contents":"hidden md:contents"}>
    <label className="text-xs font-medium">Linha<select className="erp-field mt-1 w-full px-3" value={line} onChange={e=>{setLine(e.target.value);setGroup("");setSupplier("");setPage(0)}}><option value="">Todas</option>{Object.entries(lines).map(([v,n])=><option key={v} value={v}>{n}</option>)}</select></label>
    <label className="min-w-0 text-xs font-medium">Subgrupo<select className="erp-field mt-1 w-full truncate px-3" value={group} onChange={e=>{setGroup(e.target.value);setPage(0)}}><option value="">Todos</option>{groups.map(n=><option key={n}>{n}</option>)}</select></label>
    <label className="min-w-0 text-xs font-medium">Fornecedor<select className="erp-field mt-1 w-full truncate px-3" value={supplier} onChange={e=>{setSupplier(e.target.value);setPage(0)}}><option value="">Todos</option>{suppliers.map(n=><option key={n}>{n}</option>)}</select></label>
    <label className="text-xs font-medium">Curva ABC<select className="erp-field mt-1 w-full px-3" value={abc} onChange={e=>{setAbc(e.target.value);setGroup("");setSupplier("");setPage(0)}}><option value="">Todas</option>{["A","B","C","—"].map(n=><option key={n} value={n}>{n==="—"?"Sem margem positiva":n}</option>)}</select></label>
    </div>
   </div>
   <button type="button" aria-expanded={showAdvanced} aria-controls="mobile-filtros-avancados mobile-situacao-ordenacao" onClick={()=>setShowAdvanced(v=>!v)} className="mt-2 inline-flex min-h-10 items-center gap-1 rounded-lg border px-3 text-xs font-semibold md:hidden">{showAdvanced?"Menos filtros":"Mais filtros"}<ChevronDown size={15} className={showAdvanced?"rotate-180":""} aria-hidden/></button>
   <div id="mobile-situacao-ordenacao" className={(showAdvanced?"flex":"hidden md:flex")+" mt-3 flex-wrap items-end gap-3"}><label className="text-xs">Situação<select className="erp-field mt-1 block px-3" value={priority} onChange={e=>{setPriority(e.target.value);setPage(0)}}><option value="necessidade">Necessidade de compra</option><option value="todos">Todos os SKUs avaliados</option><option value="ruptura_filial">Ruptura física por filial</option>{Object.entries(priorities).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label><label className="text-xs">Ordenar<select className="erp-field mt-1 block px-3" value={sort} onChange={e=>{setSort(e.target.value);setPage(0)}}><option value="priority">Prioridade / ABC / DDE</option><option value="valor">Maior valor</option><option value="quantidade">Maior quantidade</option><option value="dde">Menor DDE físico</option></select></label>{isMaster&&<Link href="/compras/portal/gerencial" className="ml-auto self-center text-xs font-semibold text-primary underline">Consultar OTB no Painel Gerencial <ArrowRight size={13} className="inline"/></Link>}</div>
  </section>
  <div className="grid grid-cols-2 gap-2 sm:gap-3 xl:grid-cols-6">
   {card(branch==="REDE"?"Ruptura consolidada":"Ruptura na filial",number.format(totals.ruptura),"Sem estoque no escopo · compra adicional","ruptura","text-red-600 dark:text-red-300",AlertTriangle)}
   {card("Ruptura por filial",number.format(localCount),"SKU zerado em pelo menos uma filial do escopo","ruptura_filial","text-red-600 dark:text-red-300",MapPin)}
   {card("Necessidade crítica",number.format(totals.critica),"Cobertura física até 15 dias","critica","text-amber-600 dark:text-amber-200",Clock)}
   {card("Reposição planejada",number.format(totals.reposicao),"Abaixo da meta após compromissos","reposicao","text-primary",PackageSearch)}
   {card("Acompanhar pedidos",number.format(totals.acompanhar),"Necessidade já coberta","acompanhar","text-violet-600 dark:text-violet-300",Clock)}
   {isMaster?card("Investimento estimado",totals.count>0&&totals.count===totals.withoutCost?"—":money.format(totals.estimate),totals.count+" SKUs · "+totals.withoutCost+" sem custo","necessidade","text-foreground",ShoppingCart):card("Itens com sugestão de compra",number.format(totals.count),"Quantidade calculada, sem gerar pedido","necessidade","text-foreground",ShoppingCart)}
  </div>
  <Link href={"/compras/comprador/transferencias"+(branch==="REDE"?"":"?destino="+branch)} className="erp-surface group flex flex-wrap items-center justify-between gap-4 rounded-xl border border-primary/25 p-5 transition hover:border-primary"><div className="flex items-center gap-4"><span className="rounded-xl bg-primary/10 p-3 text-primary"><ArrowLeftRight size={24}/></span><div><p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Oportunidades de transferência · {branch==="REDE"?"Rede":branch}</p><div className="mt-1 flex flex-wrap items-baseline gap-2"><strong className="text-2xl tabular-nums text-primary">{transfers?number.format(transfers.skus):"—"}</strong><span className="text-sm font-semibold">produtos com sugestão</span></div><p className="mt-1 text-xs text-muted-foreground">{transfers?transfers.movements+" movimentos sugeridos"+(isMaster?" · "+money.format(transfers.value)+" em estoque reaproveitável"+(transfers.missingCost?" · "+transfers.missingCost+" SKUs sem custo":""):""):"Curvas ou metas indisponíveis."} · Carteira completa do escopo, independente dos filtros abaixo.</p></div></div><span className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-3 text-sm font-bold text-primary-foreground">Ver sugestões de transferências <ArrowRight size={16}/></span></Link>
  <section className="erp-surface overflow-hidden rounded-xl border">
   <div className="flex flex-wrap items-center justify-between gap-3 border-b p-4"><div><h2 className="font-bold">Carteira de reposição priorizada</h2><p className="mt-1 text-xs text-muted-foreground">{filtered.length} resultados · {rows.length} mercadorias avaliadas na filial selecionada. Abra o detalhe do produto para conferir a situação por filial. Selecione até 40 itens de um fornecedor.</p></div>{supplier&&<button type="button" className="rounded-lg border px-3 py-2 text-xs font-semibold" onClick={()=>setSelected(s=>[...new Set([...s,...visible.filter(canChoose).map(r=>r.product.produto_cod)])].slice(0,40))} disabled={!!chosenSupplier&&chosenSupplier!==supplier}>Selecionar página do fornecedor</button>}</div>
   <ul className="divide-y divide-border md:hidden" aria-label="Fila de reposição">
    {visible.map(r=>{
     const insight=rowInsight(r),code=r.product.produto_cod
     const isOpen=expanded===code
     const where=insight.affected.map(d=>branchNames[d.branch]??d.branch).join(", ")||(branch==="REDE"?"Rede consolidada":branchNames[branch]??branch)
     return <li key={code} className={selected.includes(code)?"bg-primary/5":""}>
      <div className="px-3 py-3 sm:px-4">
       <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3">
        <div className="min-w-0">
         <span className={"inline-flex max-w-full rounded-md border px-2 py-0.5 text-[11px] font-semibold "+tone[r.priority]}>{priorities[r.priority]}</span>
         <h3 className="mt-1.5 break-words text-sm font-bold leading-snug">{r.product.descricao??code}</h3>
         <p className="mt-1 break-words text-xs text-muted-foreground"><span className="font-semibold text-foreground">{where}</span><span aria-hidden> · </span>{code}</p>
        </div>
        <div className="rounded-lg bg-primary/5 px-2.5 py-2 text-right">
         <p className="text-[10px] font-medium leading-tight text-muted-foreground">Sugestão (un.)</p>
         <p className="text-xl font-bold leading-tight tabular-nums text-primary">{fmt(r.quantity)}</p>
        </div>
       </div>
       <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
        <span>Estoque <strong className="tabular-nums text-foreground">{fmt(r.stock)}</strong></span>
        <span>Pedidos SISCOM <strong className="tabular-nums text-foreground">{fmt(r.incoming)}</strong></span>
       </div>
       <div className="mt-2 flex flex-wrap items-center justify-between gap-x-2 border-t border-border/70 text-xs">
        <label className="flex min-h-11 cursor-pointer items-center gap-2"><input type="checkbox" aria-label={"Selecionar "+code} checked={selected.includes(code)} disabled={!canChoose(r)} onChange={()=>toggle(r)}/>Selecionar</label>
        <button type="button" aria-expanded={isOpen} onClick={()=>setExpanded(c=>c===code?null:code)} className="inline-flex min-h-11 items-center gap-1 px-1 font-semibold text-primary">
         {isOpen?"Fechar detalhes":"Ver detalhes"}<ChevronDown size={15} className={isOpen?"rotate-180":""} aria-hidden/>
        </button>
       </div>
       {isOpen&&<div className="space-y-3 rounded-lg bg-muted/35 p-3">
        <div><p className="text-xs font-semibold text-primary">{insight.action}</p><p className="mt-1 text-sm leading-relaxed">{r.reason}</p><p className="mt-1 break-words text-xs text-muted-foreground">{r.product.fornecedor??"Sem fornecedor"}{r.product.grupo_subgrupo?" · "+r.product.grupo_subgrupo:""}</p></div>
        <dl className="grid grid-cols-2 gap-3 border-y py-3 text-xs">
         {([["Curva ABC",r.abc],["Web em análise",fmt(r.internal)],["Pedidos segurados",fmt(r.held)],["Venda/dia",fmt(r.daily)],["DDE físico",fmt(r.dde)],["DDE + pedidos",fmt(r.ddeIncoming)],["DDE meta",fmt(r.target)],["Último custo",cash(r.cost)],["Total estimado",cash(r.estimate)]] as const).map(([label,value])=><div key={label}><dt className="text-muted-foreground">{label}</dt><dd className="font-semibold tabular-nums">{value}</dd></div>)}
        </dl>
        <MobileBranchDetails detail={detailsByCode.get(code)??null} branch={branch}/>
       </div>}
      </div>
     </li>
    })}
   </ul>
   <div className="hidden overflow-x-auto md:block"><table className="erp-table w-full min-w-[1370px] text-xs"><thead className="bg-muted/50"><tr>{["","Prioridade e próximo passo","Produto / fornecedor","ABC","Estoque","Em pedido","Web em análise","Venda/dia","DDE físico","DDE + pedidos","DDE meta","Comprar","Últ. custo","Total estimado"].map(h=><th key={h} className="whitespace-nowrap px-3 py-3 text-left">{h}</th>)}</tr></thead><tbody className="divide-y divide-border">{visible.map(r=><Fragment key={r.product.produto_cod}><tr className={selected.includes(r.product.produto_cod)?"bg-primary/5":"hover:bg-muted/30"}><td className="px-3 py-3"><input type="checkbox" aria-label={"Selecionar "+r.product.produto_cod} checked={selected.includes(r.product.produto_cod)} disabled={!canChoose(r)} onChange={()=>toggle(r)}/></td><td className="p-3"><span title={r.reason} className={"inline-flex rounded-md border px-2 py-1 font-semibold "+tone[r.priority]}>{priorities[r.priority]}</span><p className="mt-1 max-w-[210px] text-muted-foreground">{r.reason}</p><p className="mt-1 text-xs font-semibold text-primary">{rowInsight(r).action}</p></td><td className="min-w-[220px] p-3"><button type="button" className="flex items-start gap-1 text-left font-semibold text-primary hover:underline" aria-expanded={expanded===r.product.produto_cod} onClick={()=>setExpanded(c=>c===r.product.produto_cod?null:r.product.produto_cod)}>{expanded===r.product.produto_cod?<ChevronDown size={15} className="shrink-0"/>:<ChevronRight size={15} className="shrink-0"/>}{r.product.descricao??r.product.produto_cod}</button><div className="mt-1 flex flex-wrap gap-1">{detailsByCode.get(r.product.produto_cod)?.filter(d=>d.status==="ruptura"&&(branch==="REDE"||d.branch===branch)).map(d=><span key={d.branch} title="Estoque zerado e giro positivo" className="rounded border border-red-500/30 bg-red-500/10 px-1.5 py-0.5 text-[10px] font-bold text-red-600 dark:text-red-300">{d.branch} zerado</span>)}</div><p className="mt-1 text-xs font-medium">{rowInsight(r).affected.map(d=>branchNames[d.branch]??d.branch).join(", ")||(branch==="REDE"?"Recorte consolidado":branchNames[branch]??branch)}</p><p className="mt-1 text-muted-foreground">{r.product.produto_cod} · {r.product.fornecedor??"Sem fornecedor"}</p><p className="mt-1 max-w-[300px] truncate text-[10px] text-muted-foreground" title={r.product.grupo_subgrupo??""}>{r.product.grupo_subgrupo}</p></td><td className="p-3"><span className="rounded border px-2 py-1 font-bold">{r.abc}</span></td><td className="p-3 tabular-nums">{fmt(r.stock)}</td><td className="p-3 tabular-nums">{fmt(r.incoming)}{(r.held??0)>0&&<p className="text-amber-600">Segurado {fmt(r.held)}</p>}</td><td className="p-3 tabular-nums">{fmt(r.internal)}</td>{[r.daily,r.dde,r.ddeIncoming,r.target].map((n,i)=><td key={i} className="p-3 tabular-nums">{fmt(n)}</td>)}<td className="p-3 font-bold tabular-nums text-primary">{fmt(r.quantity)}</td><td className="p-3 tabular-nums">{cash(r.cost)}</td><td className="p-3 font-semibold tabular-nums">{cash(r.estimate)}</td></tr>{expanded===r.product.produto_cod&&<tr><td colSpan={14} className="bg-muted/30 p-3"><BranchDetailTable row={r} detail={detailsByCode.get(r.product.produto_cod)??null} branch={branch}/></td></tr>}</Fragment>)}</tbody></table></div>
   {!visible.length&&<p className="p-8 text-center text-sm text-muted-foreground">Nenhum produto encontrado nesta combinação de filtros.</p>}
   <div className="flex flex-wrap items-center justify-between gap-3 border-t p-4 text-xs"><span>Exibindo {filtered.length?current*pageSize+1:0}–{Math.min(filtered.length,(current+1)*pageSize)} de {filtered.length}</span><div className="flex items-center gap-3"><button className="rounded border px-3 py-2 disabled:opacity-40" disabled={current===0} onClick={()=>setPage(current-1)}>Anterior</button><span>{current+1} / {pages}</span><button className="rounded border px-3 py-2 disabled:opacity-40" disabled={current+1>=pages} onClick={()=>setPage(current+1)}>Próxima</button></div></div>
  </section>
  <details className="erp-surface rounded-xl border p-4 text-xs"><summary className="cursor-pointer font-bold">Como a necessidade é calculada · cobertura das fontes</summary><p className="mt-3">Sugestão = máximo entre zero e arredondamento para cima de (venda média diária de 90 dias × DDE meta − estoque − pedidos SISCOM elegíveis − pedidos internos ativos não vinculados). DDE físico usa só estoque; DDE + pedidos usa a carteira SISCOM. Ruptura exige estoque zero e compra adicional. A faixa crítica de 15 dias é operacional, não autorização da OTB.</p><p className="mt-2">ABC auxiliar por margem bruta observada nos últimos 90 dias (80% / 95% acumulados), não a ABC projetada da OTB. Produção própria e grupos não elegíveis: {excluded} SKUs; matéria-prima: {material} SKUs com giro histórico, tratada no planejamento de produção. {totals.pendente} itens nos filtros atuais sem dados/metas suficientes. Custos ausentes não viram zero. Seleção não reserva verba.</p>{warnings.map(w=><p key={w} className="mt-2 text-amber-600 dark:text-amber-200">{w}</p>)}</details>
  {chosen.length>0&&<div className="sticky bottom-3 z-20 flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-background p-4 shadow-lg"><div><p className="font-bold">{chosen.length} / 40 itens · {chosenSupplier}</p><p className="text-xs text-muted-foreground">{isMaster?"Estimativa "+money.format(selectedTotal)+" · ":""}Selecionar não registra pedido.</p></div><div className="flex flex-wrap gap-2"><button onClick={()=>setSelected([])} className="rounded-lg border px-4 py-2 text-sm">Limpar seleção</button><Link href={orderHref} className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-bold text-primary-foreground"><ShoppingCart size={17}/> Montar pedido</Link></div></div>}
 </main>
}
