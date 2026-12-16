import {isArchivedPurchaseTest} from "@/domains/compras/domain/purchase-cutover"
import {PurchaseOrderReference} from "@/components/compras/purchase-order-reference"
import {CASSILANDIA_PURCHASE_BRANCH,purchaseBranchLabel} from "@/domains/compras/domain/purchase-order-destination"
import {purchasePortalNumbers} from "@/domains/compras/domain/purchase-portal-number"
import Link from "next/link"
import {Suspense} from "react"
import {connection} from "next/server"
import {ComprasLogin} from "@/components/compras/compras-auth"
import {PurchasePageLoading} from "@/components/compras/purchase-page-loading"
import {createSupabaseServerClient} from "@/lib/supabase/server"
import {commercialReviewPath,commercialReviewQueueQuery,commercialStatus,reviewNumber} from "@/domains/compras/domain/commercial-review"

type Params={situacao?:string;filial?:string;busca?:string}
type Row={cotacao_id:number;filial:string;fornecedor:string|null;total:number|string;itens:number;estado:string;registrado_em:string}
const filters={aprovacao:"Aguardando aprovação",aprovados:"Autorizados para SISCOM",reprovados:"Reprovados",todos:"Todos"} as const
const statusFor:Record<string,string>={aprovacao:"EM_REVISAO",aprovados:"AUTORIZADO_SISCOM",reprovados:"REPROVADO"}
const branches=["BDS","CG","RIO","CX","PG","AN",CASSILANDIA_PURCHASE_BRANCH,"REDE"]
const brl=new Intl.NumberFormat("pt-BR",{style:"currency",currency:"BRL"})
export default function Page({searchParams}:{searchParams:Promise<Params>}){
 return <Suspense fallback={<PurchasePageLoading label="Carregando fila de revisão…"/>}><Queue searchParams={searchParams}/></Suspense>
}
async function Queue({searchParams}:{searchParams:Promise<Params>}){
 await connection()
 const client=await createSupabaseServerClient()
 if(!client)return <ComprasLogin configured={false}/>
 const {data:{user},error:authError}=await client.auth.getUser()
 if(authError||!user)return <ComprasLogin configured/>
 const query=await searchParams
 const key=query.situacao&&Object.hasOwn(filters,query.situacao)?query.situacao as keyof typeof filters:"aprovacao"
 const branch=branches.includes(query.filial??"")?query.filial!:""
 const search=typeof query.busca==="string"?query.busca.trim().slice(0,80):""
 const returnQuery=commercialReviewQueueQuery({situacao:key,filial:branch,busca:search})
 const {data,error}=await client.rpc("fn_gestao_fila_revisao_comercial",{p_estado:statusFor[key]??null,p_filial:branch||null,p_busca:search||null})
 const rows=!error&&Array.isArray(data)?(data as Row[]).filter(row=>!isArchivedPurchaseTest(row.cotacao_id)):null
 const numbers=rows?.length?await client.rpc("compras_numeros_portal",{p_ids:rows.map(row=>row.cotacao_id)}):null
 const portalNumbers=purchasePortalNumbers(!numbers?.error?numbers?.data:null)
 return <main className="mx-auto grid max-w-[1380px] gap-4 pb-10">
  <header className="erp-surface rounded-xl border p-5">
   <h1 className="text-2xl font-bold">Revisão de pedidos de compra</h1>
   <p className="mt-1 text-sm text-muted-foreground">Confira os itens e autorize ou reprove o pedido. A aprovação autoriza o lançamento manual no SISCOM, sem passar pelo OTB ou pela verba.</p>
  </header>
  <section className="erp-surface overflow-hidden rounded-xl border">
   <form method="get" className="mobile-review-filter flex flex-wrap items-end gap-3 p-4">
    <label className="grid min-w-48 flex-1 gap-1 text-xs">Busca<input name="busca" defaultValue={search} placeholder="Número ou fornecedor" maxLength={80} className="erp-field px-3"/></label>
    <label className="grid gap-1 text-xs">Filial<select name="filial" defaultValue={branch} className="erp-field px-3"><option value="">Todas</option>{branches.map(f=><option key={f} value={f}>{purchaseBranchLabel(f)}</option>)}</select></label>
    <label className="grid gap-1 text-xs">Situação<select name="situacao" defaultValue={key} className="erp-field px-3">{Object.entries(filters).map(([k,v])=><option value={k} key={k}>{v}</option>)}</select></label>
    <button className="rounded-lg bg-primary px-4 py-2 text-sm font-bold text-primary-foreground">Filtrar</button>
   </form>
   {rows===null?<p role="alert" className="p-5">{error?.code==="42501"?"Acesso restrito ao Master ativo.":"Fila indisponível. Nenhum pedido foi presumido."}</p>:rows.length===0?<p className="p-5 text-sm text-muted-foreground">Nenhum pedido com esses filtros.</p>:<>
    <div className="overflow-x-auto"><table role="table" className="mobile-review-table erp-table w-full min-w-[760px] text-left text-sm">
     <thead role="rowgroup"><tr role="row">{["Pedido web","Última revisão","Filial","Fornecedor","Itens","Valor comercial","Situação","Ação"].map(label=><th role="columnheader" className="p-3" scope="col" key={label}>{label}</th>)}</tr></thead>
     <tbody role="rowgroup">{rows.map(row=><tr role="row" key={row.cotacao_id} className="border-t"><th role="rowheader" className="p-3" scope="row"><PurchaseOrderReference id={row.cotacao_id} number={portalNumbers.get(row.cotacao_id)} status={numbers?.error?"error":"ready"}/></th><td role="cell" data-mobile-label="Data" className="p-3">{new Date(row.registrado_em).toLocaleString("pt-BR",{timeZone:"America/Campo_Grande"})}</td><td role="cell" data-mobile-label="Filial" className="p-3">{purchaseBranchLabel(row.filial)}</td><td role="cell" data-mobile-label="Fornecedor" className="p-3">{row.fornecedor??"—"}</td><td role="cell" data-mobile-label="Itens" className="p-3">{row.itens}</td><td role="cell" data-mobile-label="Valor comercial" className="p-3 tabular-nums">{reviewNumber(row.total)===null?"—":brl.format(Number(row.total))}</td><td role="cell" data-mobile-label="Situação" className="p-3">{commercialStatus[row.estado]??row.estado}</td><td role="cell" data-mobile-label="" className="p-3"><Link className="font-semibold text-primary underline" href={commercialReviewPath+"/"+row.cotacao_id+"?"+returnQuery}>{row.estado==="EM_REVISAO"?"Revisar pedido":"Consultar decisão"}</Link></td></tr>)}</tbody>
    </table></div><p className="p-3 text-xs text-muted-foreground">{rows.length} pedido(s) · até 200 por consulta.</p>
   </>}
  </section>
 </main>
}
