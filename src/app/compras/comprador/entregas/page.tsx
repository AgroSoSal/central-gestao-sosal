import Link from "next/link"
import { Suspense } from "react"
import { connection } from "next/server"
import { createSupabaseServerClient } from "@/lib/supabase/server"
import { ComprasLogin } from "@/components/compras/compras-auth"
import { LoadingState } from "@/components/shared/mascot-loader"
import { hasOutstandingDelivery } from "@/domains/compras/domain/purchase-management"
import { decisionKey } from "@/domains/compras/domain/purchase-decisions"
import { getBranchDisplayName } from "@/domains/compras/domain/branches"
import type { ManagementPurchaseItem } from "@/components/compras/management-table"
import type { FollowUpRecord } from "@/components/compras/follow-up-table"

type Params={busca?:string;loja?:string;pagina?:string}
const shops=["CAMPO GRANDE","SO SAL","RIO VERDE","COXIM","PEDRO GOMES","ANASTACIO"]
export default function Page({searchParams}:{searchParams:Promise<Params>}){return <Suspense fallback={<LoadingState label="Consultando entregas..."/>}><Content searchParams={searchParams}/></Suspense>}
async function Content({searchParams}:{searchParams:Promise<Params>}){
 await connection()
 const supabase=await createSupabaseServerClient()
 if(!supabase)return <ComprasLogin configured={false}/>
 const {data:{user},error}=await supabase.auth.getUser()
 if(error||!user)return <ComprasLogin configured/>
 const {error:authz}=await supabase.rpc("fn_listar_decisoes_compra",{p_chaves:[]})
 if(authz)return <p role="alert">Acesso restrito ao Master ativo.</p>
 const p=await searchParams, busca=typeof p.busca==="string"?p.busca.trim().slice(0,90):"", loja=shops.find(x=>x===p.loja)??"", pagina=Math.min(1000,Math.max(1,Number.parseInt(p.pagina??"",10)||1))
 const result=await supabase.rpc("fn_listar_followup_ativos_238",{p_busca:busca||null,p_loja:loja||null,p_inicio:null,p_fim:null,p_pagina:pagina,p_tamanho:50,p_codigos_genericos:(process.env.SOSAL_COMPRAS_CODIGOS_GENERICOS??"545,105329").split(",").map(x=>x.trim()).filter(Boolean)})
 const source=(result.error?[]:result.data??[]) as (ManagementPurchaseItem&{total_itens:number|string|null})[]
 const rows=source.filter(x=>x.loja&&x.pedido&&x.produto_codigo&&hasOutstandingDelivery(x))
 const keys=rows.map(x=>({loja:x.loja!,pedido:x.pedido!,produto_codigo:x.produto_codigo!}))
 const tracking=keys.length?await supabase.rpc("fn_listar_followup_compras",{p_chaves:keys}):{data:[],error:null}
 const map=new Map(((tracking.data??[]) as FollowUpRecord[]).map(x=>[decisionKey(x.loja,x.pedido,x.produto_codigo),x]))
 const pages=Math.max(1,Math.ceil(Number(source[0]?.total_itens??0)/50))
 const href=(n:number)=>"/compras/comprador/entregas?"+new URLSearchParams({busca,loja,pagina:String(n)})
 return <main className="mx-auto max-w-[1240px] space-y-4 pb-12"><header className="erp-surface rounded-xl p-5"><h1 className="text-2xl font-bold">Entregas pendentes</h1><p className="mt-2 text-sm text-muted-foreground">Consulta da rede · itens elegíveis ao acompanhamento, sem edição de decisões.</p><form action="/compras/comprador/entregas" className="mt-4 flex flex-wrap items-end gap-3"><label className="min-w-[220px] flex-1 text-sm">Busca<input name="busca" className="erp-field mt-1 w-full px-3" defaultValue={busca} maxLength={90} placeholder="Pedido, produto, fornecedor"/></label><label className="text-sm">Filial<select name="loja" className="erp-field mt-1 block px-3" defaultValue={loja}><option value="">Todas</option>{shops.map(s=><option key={s}>{s}</option>)}</select></label><button className="rounded-lg bg-primary px-4 py-3 text-sm font-bold text-primary-foreground">Consultar</button></form></header>
 {result.error?<p role="alert">Consulta de entregas indisponível.</p>:<section className="erp-surface overflow-hidden rounded-xl border">{tracking.error&&<p role="alert" className="p-3 text-xs">Previsões e posicionamentos indisponíveis.</p>}<div className="overflow-x-auto"><table className="erp-table w-full min-w-[860px] text-sm"><thead><tr>{["Filial / pedido","Fornecedor","Produto","Qtd. pendente","Previsão","Situação"].map(h=><th key={h} className="p-3 text-left">{h}</th>)}</tr></thead><tbody>{rows.map(x=>{const key=decisionKey(x.loja!,x.pedido!,x.produto_codigo!),t=map.get(key);return <tr key={key}><td className="p-3">{getBranchDisplayName(x.loja!)} · {x.pedido}</td><td className="p-3">{x.fornecedor_nome??"—"}</td><td className="p-3">{x.produto_codigo} · {x.descricao}</td><td className="p-3 tabular-nums">{x.quantidade_pendente??"—"}</td><td className="p-3">{t?.previsao_entrega?.slice(0,10).split("-").reverse().join("/")??"—"}</td><td className="p-3">{t?.status_entrega??x.situacao_recebimento??"—"}</td></tr>})}</tbody></table></div>{rows.length===0&&<p className="p-4 text-sm">Nenhuma entrega pendente encontrada.</p>}<footer className="flex items-center justify-end gap-3 p-4 text-sm">{pagina>1&&<Link href={href(pagina-1)} className="underline">Anterior</Link>}<span>{pagina} / {pages}</span>{pagina<pages&&<Link href={href(pagina+1)} className="underline">Próxima</Link>}</footer></section>}
 </main>
}
