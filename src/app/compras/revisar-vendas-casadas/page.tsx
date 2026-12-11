import {Suspense} from "react"
import Link from "next/link"
import {connection} from "next/server"
import {createSupabaseServerClient} from "@/lib/supabase/server"
import {PurchasePageLoading} from "@/components/compras/purchase-page-loading"
import {PurchaseQueryForm,PurchaseRefreshButton} from "@/components/compras/purchase-loading"
import {requestBranches} from "@/domains/compras/domain/branch-requests"
import {DIRECT_REVIEW_PATH,reviewStatuses} from "@/domains/compras/domain/direct-sales-review"
import {ReviewForm} from "./review-form"

type Branch=keyof typeof requestBranches
type Status=keyof typeof reviewStatuses
type Props={searchParams:Promise<Record<string,string|string[]|undefined>>}
type Scope={perfil:"comprador"|"master";filiais:Branch[];data_base:string}
type Candidate={filial:Branch;codigo:string;produto:string;dia_venda:string;venda_qtd:number;mediana_qtd:number;dia_compra:string;compra_qtd:number;confianca:"ALTA"|"MEDIA";decisao:Status;qtd_confirmada:number|null;motivo:string|null;decidido_em:string|null}
const one=(x:string|string[]|undefined)=>typeof x==="string"?x:""
const day=(x:string)=>x.split("-").reverse().join("/")
const fmt=new Intl.NumberFormat("pt-BR",{maximumFractionDigits:3})
const stamp=new Intl.DateTimeFormat("pt-BR",{dateStyle:"short",timeStyle:"short",timeZone:"America/Campo_Grande"})
const surface="erp-surface rounded-xl border p-4 sm:p-5"
const button="inline-flex min-h-10 items-center rounded-lg border px-3 text-sm font-semibold"
const size=30

export default function Page(props:Props){
 return <Suspense fallback={<PurchasePageLoading label="Buscando vendas para revisar…"/>}><Content {...props}/></Suspense>
}
async function Content({searchParams}:Props){
 await connection()
 const client=await createSupabaseServerClient()
 if(!client)return <p role="alert">Conexão indisponível.</p>
 const {data,error}=await client.rpc("compras_vc_contexto")
 const scope=data as Scope|null
 if(error)return <p role="alert">Não foi possível validar o acesso à revisão.</p>
 if(!scope?.filiais?.length || (scope.perfil!=="master"&&scope.perfil!=="comprador"))return <p role="alert">Acesso restrito à equipe de Compras e ao Master.</p>
 const params=await searchParams
 const b=one(params.filial) as Branch
 const branch=scope.filiais.includes(b)?b:null
 const st=one(params.situacao)
 const status=(Object.hasOwn(reviewStatuses,st)?st:"PENDENTE") as Status
 const page=/^\d{1,4}$/.test(one(params.pagina))?Number(one(params.pagina)):0
 const query=await client.rpc("compras_vc_listar",{p_filial:branch,p_situacao:status,p_pagina:page})
 const rows=(query.data??[]) as Candidate[]
 const pathFor=(n:number)=>DIRECT_REVIEW_PATH+"?"+new URLSearchParams({situacao:status,pagina:String(n),...(branch?{filial:branch}:{})})
 return <main className="mx-auto max-w-6xl space-y-4 pb-10">
  <header className={surface}>
   <div className="flex flex-wrap justify-between gap-3">
    <div><p className="text-xs font-semibold uppercase tracking-wide text-primary">Compras · Operações diretas</p>
     <h1 className="mt-1 text-2xl font-bold sm:text-3xl">Revisar vendas casadas</h1>
     <p className="mt-2 text-sm text-muted-foreground">Suspeitas de vendas sob encomenda, com a evidência de compra para conferência.</p>
    </div>
    <PurchaseRefreshButton label="Atualizar fila" className={button}/>
   </div>
   <p className="mt-3 rounded-lg border bg-muted/45 p-3 text-sm"><strong>Fase de revisão.</strong> Confirmar ou descartar não muda o giro, a OTB, os pedidos ou a necessidade de compras.</p>
  </header>
  <section className={surface}>
   <PurchaseQueryForm action={DIRECT_REVIEW_PATH} className="flex flex-wrap items-end gap-3">
    <label className="min-w-40 text-xs font-semibold">Filial<select name="filial" defaultValue={branch??""} className="erp-field mt-1 block w-full px-3"><option value="">Todas as autorizadas</option>{scope.filiais.map(f=><option key={f} value={f}>{requestBranches[f]}</option>)}</select></label>
    <label className="min-w-36 text-xs font-semibold">Situação<select name="situacao" defaultValue={status} className="erp-field mt-1 block w-full px-3">{Object.entries(reviewStatuses).map(([v,label])=><option key={v} value={v}>{label}</option>)}</select></label>
    <button className={button}>Filtrar</button>
   </PurchaseQueryForm>
   <p className="mt-3 text-xs text-muted-foreground">Base até {day(scope.data_base)} · Suspeitas dos últimos 90 dias · Venda total do produto no dia, sem vínculo por nota nesta fonte.</p>
   {scope.perfil==="master"&&<p className="mt-1 text-xs text-muted-foreground">No Master, a fila é de consulta. O comprador registra as decisões.</p>}
  </section>
  <section aria-label="Fila de revisão" className="space-y-3">
   {query.error?<p role="alert" className={surface}>Não foi possível consultar a fila. Atualize para tentar novamente.</p>:rows.length===0?<p className={surface}>Nenhum caso nesta página e nesses filtros.</p>:<ul className="space-y-3">
    {rows.slice(0,size).map(row=><li key={[row.filial,row.codigo,row.dia_venda].join(":")} className={surface}>
     <div className="flex flex-wrap items-start justify-between gap-2">
      <div><h2 className="font-bold">{row.produto}</h2><p className="text-xs text-muted-foreground">{requestBranches[row.filial]} · Código {row.codigo}</p></div>
      <span className="rounded-full border bg-muted/50 px-2 py-1 text-xs font-semibold">{row.confianca==="ALTA"?"Indício alto":"Indício médio"}</span>
     </div>
     <dl className="mt-3 grid grid-cols-2 gap-3 rounded-lg bg-muted/35 p-3 text-sm sm:grid-cols-3">
      <div><dt className="text-xs text-muted-foreground">Venda no dia</dt><dd className="font-bold">{fmt.format(row.venda_qtd)} un.</dd><dd className="text-xs">{day(row.dia_venda)}</dd></div>
      <div><dt className="text-xs text-muted-foreground">Compra compatível</dt><dd className="font-bold">{fmt.format(row.compra_qtd)} un.</dd><dd className="text-xs">{day(row.dia_compra)}</dd></div>
      <div><dt className="text-xs text-muted-foreground">Venda diária típica</dt><dd className="font-bold">{fmt.format(row.mediana_qtd)} un.</dd></div>
     </dl>
     <p className="mt-2 text-xs text-muted-foreground">Mesmo produto e filial, datas próximas e quantidades parecidas. A compra é uma pista, não vínculo comprovado.</p>
     {row.decisao==="PENDENTE"&&scope.perfil==="comprador"&&<ReviewForm filial={row.filial} codigo={row.codigo} dia={row.dia_venda} max={row.venda_qtd}/>}
     {row.decisao!=="PENDENTE"&&<p className="mt-3 text-sm"><strong>{row.decisao==="CONFIRMADA"?"Confirmada: "+fmt.format(row.qtd_confirmada??0)+" un.":"Descartada"}</strong>{row.decidido_em?" · "+stamp.format(new Date(row.decidido_em)):""}{row.motivo?" · "+row.motivo:""}</p>}
    </li>)}
   </ul>}
   {(page>0||rows.length>size)&&<nav aria-label="Paginação da revisão" className="flex gap-2">{page>0&&<Link className={button} href={pathFor(page-1)}>Anterior</Link>}{rows.length>size&&<Link className={button} href={pathFor(page+1)}>Próxima</Link>}</nav>}
  </section>
 </main>
}
