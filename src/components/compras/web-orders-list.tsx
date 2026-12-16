import {isArchivedPurchaseTest} from "@/domains/compras/domain/purchase-cutover"
import {WebOrderPreview} from "@/components/compras/web-order-preview"
import {PurchaseOrderReference} from "@/components/compras/purchase-order-reference"
import { SendBuyerDraft } from "@/components/compras/send-buyer-draft"
import {CASSILANDIA_PURCHASE_BRANCH,purchaseBranchLabel} from "@/domains/compras/domain/purchase-order-destination"
import {purchasePortalNumbers} from "@/domains/compras/domain/purchase-portal-number"
import Link from "next/link"
import { Suspense } from "react"
import { connection } from "next/server"
import { ArrowLeft, ClipboardList, Plus } from "lucide-react"
import { createSupabaseServerClient } from "@/lib/supabase/server"
import { ComprasLogin } from "@/components/compras/compras-auth"
import { PurchasePageLoading } from "@/components/compras/purchase-page-loading"

import {internalOrderLabels,internalReasonLabels,type InternalStatus,type InternalReason} from "@/domains/compras/domain/internal-order-decision"

type Order = { id:number; cotacao_id:number; filial:string; total:number|string; fornecedor:string|null; itens:number; estado:string; pedido_siscom:string|null; registrado_em:string; motivos?:InternalReason[]; decisaoInterna?:boolean }
type InternalRow=Omit<Order,"id"|"pedido_siscom"|"estado">&{pedido_id:number|null;estado:InternalStatus}
type Params = { filial?:string; situacao?:string; busca?:string }
const labels:Record<string,string>={...internalOrderLabels,RASCUNHO:"Rascunho",EM_REVISAO:"Em revisão",AGUARDANDO_VERBA:"Validado pelo Master",AUTORIZADO_SISCOM:"Autorizado para lançar no SISCOM",REGISTRADO:"Aguardando aprovação",LIBERADO_MANUAL:"Liberado · aprovação manual",RESERVA_FINANCEIRA:"Liberado · reserva registrada",VINCULADO_SISCOM:"Vinculado ao SISCOM",CANCELADO:"Cancelado",DEVOLVIDO:"Devolvido para revisão"}
const branches=["REDE","BDS","CG","RIO","CX","PG","AN",CASSILANDIA_PURCHASE_BRANCH]
const money=new Intl.NumberFormat("pt-BR",{style:"currency",currency:"BRL"})
export function WebOrdersList({searchParams,operational=false,buyerPreview=false}:{searchParams:Promise<Params>;operational?:boolean;buyerPreview?:boolean}) {
 return <Suspense fallback={<PurchasePageLoading label="Consultando pedidos web..."/>}><Content searchParams={searchParams} operational={operational} buyerPreview={buyerPreview}/></Suspense>
}
async function Content({searchParams,operational,buyerPreview}:{searchParams:Promise<Params>;operational:boolean;buyerPreview:boolean}) {
 await connection()
 const client=await createSupabaseServerClient()
 if(!client)return <ComprasLogin configured={false}/>
 const {data:{user},error:authError}=await client.auth.getUser()
 if(authError||!user)return <ComprasLogin configured/>
 const params=await searchParams
 const filial=branches.includes(params.filial??"")?params.filial!:""
 const situacao=["pendentes","aprovacao","vinculados","revisao","todos"].includes(params.situacao??"")?params.situacao!:"todos"
 const busca=typeof params.busca==="string"?params.busca.trim().slice(0,100):""
 const {data:access}=buyerPreview?await client.rpc("erp_acesso_estado"):{data:null}
 const scoped=buyerPreview&&access?.master!==true&&access?.compras_piloto_ativo===true
 const [{data,error},automatic]=await Promise.all([
  scoped?client.rpc("compras_pedidos_operacionais"):client.rpc("fn_gestao_pedidos_operacionais_listar",{p_limite:200}),
  scoped?Promise.resolve({data:[],error:null}):client.rpc("fn_gestao_pedidos_decisao_interna_listar"),
 ])
 const decisionRows=(!automatic.error&&Array.isArray(automatic.data)?automatic.data:[]) as InternalRow[]
 const internalByQuote=new Map(decisionRows.map(r=>[r.cotacao_id,r]))
 const baseRows=!error&&Array.isArray(data)?data as Order[]:null
 const rows=baseRows&&[
  ...baseRows.map(o=>{
   const decision=internalByQuote.get(o.cotacao_id)
   return decision&&o.estado==="REGISTRADO"?{...o,estado:decision.estado,motivos:decision.motivos,decisaoInterna:true}:o
  }),
  ...decisionRows.filter(r=>!baseRows.some(o=>o.cotacao_id===r.cotacao_id))
   .map(r=>({...r,id:r.pedido_id??r.cotacao_id,pedido_siscom:null,decisaoInterna:true})),
 ].filter(o=>!isArchivedPurchaseTest(o.cotacao_id)).sort((a,b)=>b.registrado_em.localeCompare(a.registrado_em)).slice(0,200)
 const ids=rows?.map(o=>o.cotacao_id)??[]
 const numberResult=ids.length?await client.rpc("compras_numeros_portal",{p_ids:ids}):null
 const portalNumbers=purchasePortalNumbers(!numberResult?.error?numberResult?.data:null)
 const pending=(o:Order)=>!o.pedido_siscom&&(["LIBERADO_MANUAL","RESERVA_FINANCEIRA"].includes(o.estado)||scoped&&o.estado==="AUTORIZADO_SISCOM")
 const visible=rows?.filter(o=>(!filial||o.filial===filial)&&(situacao==="todos"||situacao==="pendentes"&&pending(o)||situacao==="aprovacao"&&["REGISTRADO","EM_ANALISE","EM_REVISAO","APROVADO_INTERNO"].includes(o.estado)||situacao==="vinculados"&&o.estado==="VINCULADO_SISCOM"||situacao==="revisao"&&["DEVOLVIDO","CANCELADO","REPROVADO"].includes(o.estado))&&(!busca||[o.id,o.cotacao_id,o.fornecedor,o.pedido_siscom,portalNumbers.get(o.cotacao_id)].some(v=>String(v??"").toLocaleLowerCase("pt-BR").includes(busca.toLocaleLowerCase("pt-BR")))))
 return <main className="mx-auto max-w-[1400px] space-y-5 pb-12">
 <header className="erp-surface rounded-2xl p-6"><Link href={buyerPreview?"/compras/portal/comprador":"/compras"} className="inline-flex items-center gap-2 text-sm"><ArrowLeft size={16}/> {buyerPreview?"Meu painel":"Compras"}</Link><div className="mt-4 flex flex-wrap items-center justify-between gap-3"><div><p className="text-xs font-semibold uppercase tracking-wide text-cyan-500">{operational?"Operacional · revisão e vínculo":"Gerencial · consulta"}</p><h1 className="mt-2 text-3xl font-bold">{operational?"Revisão e vínculo SISCOM":buyerPreview?"Pedidos web · rede":"Consulta de pedidos web"}</h1><p className="mt-2 text-sm text-muted-foreground">{operational?"Confira os pedidos aguardando aprovação e encaminhe somente os liberados ao SISCOM.":"Consulte pedidos internos gravados, sem alterar registros. Rascunhos não entram nesta fila."}</p></div>{operational&&<Link href="/compras/novo-pedido" className="inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-3 text-sm font-bold text-primary-foreground"><Plus size={16}/> Novo pedido</Link>}</div></header>
 {rows===null?<p role="alert" className="erp-surface rounded-xl p-5 text-amber-500">{error?.code==="42501"?"Acesso restrito ao Master ativo.":"Consulta indisponível. Nenhum pedido foi presumido."}</p>:<>
 {automatic.error&&automatic.error.code!=="PGRST202"&&<p role="status" className="erp-surface rounded-xl p-3 text-sm">Decisões automáticas indisponíveis nesta consulta.</p>}
 <section className="grid gap-3 sm:grid-cols-4">{[["Aguardando aprovação",rows.filter(o=>["REGISTRADO","EM_ANALISE","EM_REVISAO","APROVADO_INTERNO"].includes(o.estado)).length],["Liberados para lançamento",rows.filter(pending).length],["Vinculados ao SISCOM",rows.filter(o=>o.estado==="VINCULADO_SISCOM").length],["Reprovados, devolvidos ou cancelados",rows.filter(o=>["DEVOLVIDO","CANCELADO","REPROVADO"].includes(o.estado)).length]].map(([label,count])=><div key={label} className="erp-surface rounded-xl p-4"><p className="text-sm text-muted-foreground">{label}</p><p className="mt-1 text-2xl font-bold">{count}</p></div>)}</section>
 <section className="erp-surface overflow-hidden rounded-xl"><form method="get" className="mobile-review-filter flex flex-wrap items-end gap-3 p-4"><label className="grid flex-1 gap-1 text-xs">Busca<input name="busca" className="erp-field px-3" defaultValue={busca} placeholder="Pedido web, fornecedor ou SISCOM" maxLength={100}/></label><label className="grid gap-1 text-xs">Filial<select name="filial" defaultValue={filial} className="erp-field px-3"><option value="">Todas</option>{branches.map(f=><option key={f} value={f}>{purchaseBranchLabel(f)}</option>)}</select></label><label className="grid gap-1 text-xs">Situação<select name="situacao" defaultValue={situacao} className="erp-field px-3"><option value="pendentes">Liberados para lançamento</option><option value="aprovacao">Aguardando aprovação</option><option value="vinculados">Vinculados</option><option value="revisao">Reprovados / devolvidos / cancelados</option><option value="todos">Todos</option></select></label><button className="rounded-lg bg-primary px-4 py-2 font-semibold text-primary-foreground">Filtrar</button></form>
 <p className="px-4 pb-3 text-xs text-muted-foreground">{visible?.length??0} resultado(s) · filtros sobre os últimos {rows.length} registros (limite 200). Pendência não equivale a aprovação financeira.</p>
 <div className="overflow-x-auto"><table role="table" className="mobile-review-table mobile-web-orders erp-table w-full min-w-[980px] text-left text-sm"><thead role="rowgroup"><tr role="row">{["Pedido web","Data","Filial","Fornecedor","Itens","Valor comercial","Situação","Nº SISCOM","Consulta"].map(h=><th key={h} className="p-3">{h}</th>)}</tr></thead><tbody role="rowgroup">{visible?.map(o=><tr role="row" key={o.cotacao_id}><td role="cell" data-mobile-label="Pedido" className="p-3 font-semibold"><PurchaseOrderReference id={o.cotacao_id} number={portalNumbers.get(o.cotacao_id)} status={numberResult?.error?"error":"ready"}/></td><td role="cell" data-mobile-label="Data" className="p-3">{new Date(o.registrado_em).toLocaleString("pt-BR",{timeZone:"America/Campo_Grande"})}</td><td role="cell" data-mobile-label="Filial" className="p-3">{purchaseBranchLabel(o.filial)}</td><td role="cell" data-mobile-label="Fornecedor" className="p-3">{o.fornecedor??"Não informado"}</td><td role="cell" data-mobile-label="Itens" className="p-3">{o.itens}</td><td role="cell" data-mobile-label="Valor comercial" className="p-3 tabular-nums">{money.format(Number(o.total))}</td><td role="cell" data-mobile-label="Situação" className="p-3">{labels[o.estado]??"Conferir situação"}{o.motivos?.length?<p className="text-xs text-muted-foreground">{o.motivos.map(r=>internalReasonLabels[r]).filter(Boolean).join(" ")}</p>:null}</td><td role="cell" data-mobile-label="Nº SISCOM" className="p-3">{o.pedido_siscom??"—"}</td><td role="cell" data-mobile-label="" className="p-3"><div className="flex flex-wrap items-center gap-2">{(!scoped||o.estado!=="RASCUNHO")&&<WebOrderPreview id={o.cotacao_id} number={portalNumbers.get(o.cotacao_id)} buyer={scoped}/>}{scoped&&o.estado==="RASCUNHO"&&<SendBuyerDraft id={o.cotacao_id}/>}
 {!scoped&&(operational||!o.decisaoInterna||o.estado==="APROVADO_INTERNO")&&<Link className="inline-flex items-center gap-1 text-xs font-semibold underline" href={operational?"/compras/atendimento/rascunho/"+o.cotacao_id:(buyerPreview?"/compras/comprador/pedidos/":"/compras/pedidos-web/")+o.cotacao_id}><ClipboardList size={15}/> {operational?(pending(o)?"Conferir / vincular":"Revisar pedido"):"Abrir ficha"}</Link>}</div></td></tr>)}</tbody></table></div>{!visible?.length&&<p className="p-6 text-sm text-muted-foreground">Nenhum pedido encontrado com os filtros atuais.</p>}</section></>}
 <p className="text-xs text-muted-foreground">O sistema não emite pedidos no SISCOM. O vínculo existente confirma o número após a importação/conciliação; pedidos de rede exigem conferência individual por filial.</p>
 </main>
}
