import Link from "next/link"
import {Suspense} from "react"
import {connection} from "next/server"
import {ComprasLogin} from "./compras-auth"
import {PurchasePageLoading} from "./purchase-page-loading"
import {PurchaseOrderReference} from "./purchase-order-reference"
import {WebOrderPreview} from "./web-order-preview"
import {SharedSiscomEntry} from "./shared-siscom-entry"
import {SendBuyerDraft} from "./send-buyer-draft"
import {createSupabaseServerClient} from "@/lib/supabase/server"
import {purchaseBranchLabel} from "@/domains/compras/domain/purchase-order-destination"
import {webOrderNumber} from "@/domains/compras/domain/web-order-detail"
import {reviewTone} from "@/domains/compras/domain/commercial-review"
import {canMarkSiscomEntry,historyCursor,sharedDecisionBadge,sharedSiscomStatus,webHistoryFilters,webHistoryFilterQuery,webHistoryLines} from "@/domains/compras/domain/shared-web-history"

export type SharedWebHistoryParams={filial?:string;situacao?:string;busca?:string;antes?:string;linha?:string;comprador?:string}
type Row={id:number;filial:string;registrado_em:string;numero:number|null;pedido_siscom:string|null;numero_siscom_informado?:string|null;comprador:string|null;fornecedor:string|null;
 itens:number;total:number|string;estado:string;digitado:boolean|null;versao_digitacao:number|null;meu:boolean}
type History={pedidos:Row[];proximo:number|null;pode_marcar:boolean;comprador:boolean;rascunhos:Draft[];compradores?:string[]}
type Draft={cotacao_id:number;filial:string;fornecedor:string|null}
const branches=["BDS","CG","RIO","CX","PG","AN","CASSILANDIA","REDE"]
const states=["EM_REVISAO","AUTORIZADO_SISCOM","VINCULADO_SISCOM","REPROVADO","DEVOLVIDO","CANCELADO","AGUARDANDO_VERBA"]
const money=new Intl.NumberFormat("pt-BR",{style:"currency",currency:"BRL"})
const day=new Intl.DateTimeFormat("pt-BR",{timeZone:"America/Campo_Grande",dateStyle:"short",timeStyle:"short"})
const status=(code:string)=>sharedDecisionBadge(code).label

export function SharedWebHistory({searchParams,buyerRoute=false}:{searchParams:Promise<SharedWebHistoryParams>;buyerRoute?:boolean}){
 return <Suspense fallback={<PurchasePageLoading label="Carregando pedidos da rede…"/>}><Content searchParams={searchParams} buyerRoute={buyerRoute}/></Suspense>
}
async function Content({searchParams,buyerRoute}:{searchParams:Promise<SharedWebHistoryParams>;buyerRoute:boolean}){
 await connection()
 const client=await createSupabaseServerClient()
 if(!client)return <ComprasLogin configured={false}/>
 const {data:{user},error:auth}=await client.auth.getUser()
 if(auth||!user)return <ComprasLogin configured/>
 const p=await searchParams
 const filial=typeof p.filial==="string"&&branches.includes(p.filial)?p.filial:""
 const situacao=typeof p.situacao==="string"&&states.includes(p.situacao)?p.situacao:""
 const busca=typeof p.busca==="string"?p.busca.trim().slice(0,100):""
 const cursor=historyCursor(p.antes)
 const filters=webHistoryFilters(p)
 const {data,error}=await client.rpc("compras_pedidos_web_historico",{p_filial:filial||null,p_estado:situacao||null,p_busca:busca||null,p_antes:cursor,p_linha:filters.linha,p_comprador:filters.comprador||null})
 if(error||!data||!Array.isArray(data.pedidos))return <p role="alert" className="erp-surface rounded-xl p-5">Não foi possível consultar o histórico de Compras.</p>
 const history=data as History
 const buyers=(Array.isArray(history.compradores)?history.compradores:[]).filter((name):name is string=>typeof name==="string"&&!!name.trim())
 if(filters.comprador&&!buyers.includes(filters.comprador))buyers.unshift(filters.comprador)
 const drafts=history.comprador&&Array.isArray(history.rascunhos)?history.rascunhos:[]
 const path=buyerRoute?"/compras/comprador/pedidos":"/compras/pedidos-web"
 function href(before?:number){
  const q=webHistoryFilterQuery(filters)
  if(filial)q.set("filial",filial)
  if(situacao)q.set("situacao",situacao)
  if(busca)q.set("busca",busca)
  if(before)q.set("antes",String(before))
  return path+(q.size?"?"+q:"")
 }
 return <main className="mx-auto grid max-w-[1450px] gap-4 pb-12">
  <header className="erp-surface rounded-xl border p-5">
   <h1 className="text-2xl font-bold">Pedidos web · rede</h1>
   <p className="mt-1 text-sm text-muted-foreground">A mesma lista de pedidos enviados para toda a equipe de Compras, independentemente de quem criou o pedido. Rascunhos não são compartilhados.</p>
   <p className="mt-1 text-xs text-muted-foreground">O número informado manualmente não substitui o número web nem confirma um vínculo com o SISCOM.</p>
  </header>
  {history.comprador&&!!drafts.length&&<details className="erp-surface rounded-xl border p-4">
   <summary className="cursor-pointer text-sm font-semibold">Meus rascunhos ({drafts.length})</summary>
   <ul className="mt-2 grid gap-2">{drafts.map(d=><li key={d.cotacao_id} className="flex flex-wrap items-center justify-between gap-2 border-t pt-2 text-sm">
    <span>{purchaseBranchLabel(d.filial)} · {d.fornecedor??"Fornecedor a confirmar"}</span><SendBuyerDraft id={d.cotacao_id}/>
   </li>)}</ul>
  </details>}
  <section className="erp-surface overflow-hidden rounded-xl border">
   <form action={path} className="grid gap-2 p-4 sm:grid-cols-2 lg:grid-cols-[minmax(180px,1.5fr)_1fr_1fr_1fr_1fr_auto] sm:items-end">
    <label className="grid gap-1 text-sm">Buscar<input name="busca" maxLength={100} defaultValue={busca} placeholder="Nº web, Nº SISCOM, comprador ou fornecedor" className="erp-field min-h-10 px-2"/></label>
    <label className="grid gap-1 text-sm">Filial<select className="erp-field min-h-10 px-2" name="filial" defaultValue={filial}><option value="">Todas</option>{branches.map(b=><option key={b} value={b}>{purchaseBranchLabel(b)}</option>)}</select></label>
    <label className="grid gap-1 text-sm">Situação<select className="erp-field min-h-10 px-2" name="situacao" defaultValue={situacao}><option value="">Todas</option>{states.map(s=><option key={s} value={s}>{status(s)}</option>)}</select></label>
    <label className="grid gap-1 text-sm">Linha<select className="erp-field min-h-10 px-2" name="linha" defaultValue={filters.linha??""}><option value="">Todas</option>{webHistoryLines.map(({code,label})=><option key={code} value={code}>{label}</option>)}</select></label>
    <label className="grid gap-1 text-sm">Comprador<select className="erp-field min-h-10 px-2" name="comprador" defaultValue={filters.comprador}><option value="">Todos</option>{buyers.map(name=><option key={name} value={name}>{name}</option>)}</select></label>
    <button className="min-h-10 rounded-md bg-primary px-3 text-sm font-bold text-primary-foreground">Filtrar</button>
   </form>
   {!history.pedidos.length?<p className="border-t p-4 text-sm">Nenhum pedido encontrado.</p>:<div className="overflow-auto"><table role="table" className="mobile-review-table erp-table w-full min-w-[1040px] text-left text-sm">
    <thead role="rowgroup"><tr role="row">{["Pedido web","Nº do pedido no SISCOM","Data","Filial","Comprador","Fornecedor","Itens","Total","Situação","Digitação no SISCOM","Consulta"].map(label=><th key={label} scope="col" className="p-3">{label}</th>)}</tr></thead>
    <tbody role="rowgroup">{history.pedidos.map(o=>{const decision=sharedDecisionBadge(o.estado);return <tr role="row" key={o.id}>
     <td role="cell" data-mobile-label="Pedido web" className="p-3"><PurchaseOrderReference id={o.id} number={webOrderNumber(o.numero)}/></td>
     <td role="cell" data-mobile-label="Nº do pedido no SISCOM" className="p-3">
      {o.pedido_siscom?<span className="font-semibold">{o.pedido_siscom}</span>:o.numero_siscom_informado?<><span className="font-semibold">{o.numero_siscom_informado}</span><span className="block text-xs text-muted-foreground">Informado manualmente</span></>:<span className="text-muted-foreground">—</span>}
      {canMarkSiscomEntry(history.pode_marcar,o.estado,o.pedido_siscom)&&<SharedSiscomEntry key={o.versao_digitacao??0} id={o.id} entered={o.digitado} version={o.versao_digitacao} number={o.numero_siscom_informado} allowNumber={o.filial!=="REDE"}/>}
     </td>
     <td role="cell" data-mobile-label="Data" className="p-3">{day.format(new Date(o.registrado_em))}</td>
     <td role="cell" data-mobile-label="Filial" className="p-3">{purchaseBranchLabel(o.filial)}</td>
     <td role="cell" data-mobile-label="Comprador" className="p-3 font-semibold">{o.comprador??"Não informado"}{o.meu&&<span className="ml-1 text-xs font-normal text-muted-foreground">(você)</span>}</td>
     <td role="cell" data-mobile-label="Fornecedor" className="p-3">{o.fornecedor??"Não informado"}</td>
     <td role="cell" data-mobile-label="Itens" className="p-3">{o.itens}</td>
     <td role="cell" data-mobile-label="Total" className="p-3 tabular-nums">{money.format(Number(o.total))}</td>
     <td role="cell" data-mobile-label="Situação" className="p-3">
      <span className={"inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-bold "+reviewTone[decision.tone]}>
       {decision.tone!=="neutral"&&<span aria-hidden="true" className="size-1.5 rounded-full bg-current"/>}{decision.label}
      </span>
     </td>
     <td role="cell" data-mobile-label="Digitação no SISCOM" className="p-3"><span className={o.digitado||o.pedido_siscom?"font-semibold text-emerald-800":"text-muted-foreground"}>{sharedSiscomStatus(o.estado,o.digitado,o.pedido_siscom)}</span>
     </td>
     <td role="cell" data-mobile-label="Consulta" className="p-3"><WebOrderPreview id={o.id} number={webOrderNumber(o.numero)} buyer={history.comprador&&o.meu}/></td>
    </tr>})}</tbody>
   </table></div>}
   {(cursor||history.proximo)&&<nav className="flex flex-wrap justify-end gap-2 border-t p-3 text-sm" aria-label="Paginação dos pedidos">
    {cursor&&<Link className="rounded border px-3 py-2" href={href()}>Mais recentes</Link>}
    {history.proximo&&<Link className="rounded border px-3 py-2" href={href(history.proximo)}>Pedidos anteriores</Link>}
   </nav>}
  </section>
 </main>
}
