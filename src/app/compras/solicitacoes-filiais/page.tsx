import { randomUUID } from "node:crypto"
import Link from "next/link"
import { Suspense } from "react"
import { connection } from "next/server"
import { createSupabaseServerClient } from "@/lib/supabase/server"
import { BRANCH_REQUESTS_PATH as path, requestBranches, requestStatuses } from "@/domains/compras/domain/branch-requests"
import { BranchRequestForm, BranchRequestStatusForm } from "./forms"

type Branch = keyof typeof requestBranches
type Status = keyof typeof requestStatuses
type Scope = { perfil: "comprador"|"gerente"|"master"; filiais: Branch[] }
type Item = {id:string;filial:Branch;criado_em:string;produto_cod:string;produto:string;quantidade:number;motivo:string;situacao:Status}
type Props = {searchParams:Promise<Record<string,string|string[]|undefined>>}
const fmt = new Intl.DateTimeFormat("pt-BR",{dateStyle:"short",timeStyle:"short",timeZone:"America/Campo_Grande"})
const number = new Intl.NumberFormat("pt-BR",{maximumFractionDigits:3})
const box = "erp-surface rounded-2xl border p-4 sm:p-6"
const input = "rounded-lg border bg-background px-3 py-2 text-sm"
const btn = "inline-flex min-h-10 items-center rounded-lg border px-3 py-2 text-sm font-semibold"
const first = (v:string|string[]|undefined) => typeof v==="string"?v:""

export default function Page(props:Props) {
 return <Suspense fallback={<p role="status">Carregando solicitações…</p>}><Content {...props}/></Suspense>
}

async function Content({searchParams}:Props) {
 await connection()
 const client = await createSupabaseServerClient()
 if(!client) return <p role="alert">Conexão indisponível.</p>
 const {data,error}=await client.rpc("compras_solicitacoes_contexto")
 const scope = data as Scope | null
 if(error) return <p role="alert">Não foi possível conferir seu acesso. Tente novamente.</p>
 if(!scope?.filiais.length || !["gerente","comprador","master"].includes(scope.perfil)) return <p role="alert">Solicitações disponíveis apenas para gerentes de filial, compradores autorizados e Master.</p>
 const params=await searchParams
 const manager=scope.perfil==="gerente"
 const master=scope.perfil==="master"
 const canUpdate=scope.perfil==="comprador"
 const q=manager?first(params.q).trim().slice(0,80):""
 const candidate=first(params.filial)
 const branch=!manager&&scope.filiais.includes(candidate as Branch)?candidate as Branch:null
 const rawPage=first(params.pagina)
 const page=/^\d{1,5}$/.test(rawPage)?Number(rawPage):0
 const [list,find]=await Promise.all([
  client.rpc("compras_solicitacoes_listar",{p_filial:branch,p_pagina:page}),
  q.length>=2?client.rpc("compras_solicitacoes_produtos",{p_busca:q}):null,
 ])
 const items=(list.data??[]) as Item[]
 const products=(find?.data??[]) as {codigo:string;nome:string}[]
 const href=(pageNo:number)=>path+"?"+new URLSearchParams({...branch?{filial:branch}:{},pagina:String(pageNo)}).toString()
 return <main className="mx-auto max-w-6xl space-y-5 pb-10">
  <header className={box}>
   <Link href={manager?"/metas-remuneracao":master?"/compras/portal/gerencial":"/compras/portal/comprador"} className="text-sm font-semibold text-primary">← {manager?"Voltar ao painel":master?"Painel Gerencial":"Central do Comprador"}</Link>
   <h1 className="mt-3 text-2xl font-bold sm:text-3xl">{manager?"Solicitar produtos":"Solicitações das filiais"}</h1>
   <p className="mt-2 text-sm text-muted-foreground">{manager?<>Filial: <strong>{requestBranches[scope.filiais[0]]}</strong>. A solicitação avisa o comprador; não gera pedido de compra.</>:"Veja quais produtos as filiais estão precisando e acompanhe o atendimento."}</p>
  </header>
  {manager&&<section className={box} aria-label="Nova solicitação">
   <h2 className="font-bold">Nova solicitação</h2>
   <form method="get" action={path} className="mt-3 flex flex-wrap items-end gap-2">
    <label className="flex min-w-48 flex-1 flex-col gap-1 text-sm font-semibold">Buscar por nome ou código<input name="q" className={input} defaultValue={q} required minLength={2} maxLength={80} placeholder="Ex.: Bovicalm"/></label>
    <button className={btn}>Buscar produto</button>
   </form>
   {find?.error?<p role="alert" className="mt-3 text-sm">Falha na busca. Tente novamente.</p>:q.length>=2&&(products.length?<BranchRequestForm products={products} requestId={randomUUID()}/>:<p className="mt-3 text-sm">Nenhum produto encontrado.</p>)}
  </section>}
  <section className={box} aria-label={manager?"Minhas solicitações":master?"Acompanhamento da rede":"Fila do comprador"}>
   <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
    <h2 className="font-bold">{manager?"Minhas solicitações":master?"Acompanhamento da rede":"Fila do comprador"}</h2>
    {!manager&&<form method="get" action={path} className="flex flex-wrap items-end gap-2">
     <label className="flex flex-col gap-1 text-sm font-semibold">Filial<select name="filial" defaultValue={branch??""} className={input}><option value="">Todas as autorizadas</option>{scope.filiais.map(code=><option key={code} value={code}>{requestBranches[code]}</option>)}</select></label>
     <button className={btn}>Filtrar</button>
    </form>}
   </div>
   {list.error?<p role="alert">Não foi possível carregar as solicitações. Tente novamente.</p>:!items.length?<p className="text-sm text-muted-foreground">Nenhuma solicitação neste recorte.</p>:<div className="overflow-x-auto"><table className="w-full min-w-[640px] text-left text-sm">
    <thead className="bg-muted"><tr>{["Produto","Filial","Qtd.","Motivo","Enviada em","Situação",...canUpdate?["Acompanhar"]:[]].map(label=><th key={label} scope="col" className="px-3 py-2">{label}</th>)}</tr></thead>
    <tbody>{items.slice(0,50).map(item=><tr key={item.id} className="border-b align-top">
     <td className="px-3 py-3 font-semibold">{item.produto}<span className="block text-xs font-normal text-muted-foreground">{item.produto_cod}</span></td>
     <td className="whitespace-nowrap px-3 py-3">{requestBranches[item.filial]}</td>
     <td className="px-3 py-3">{number.format(item.quantidade)}</td>
     <td className="min-w-32 max-w-64 break-words px-3 py-3">{item.motivo}</td>
     <td className="whitespace-nowrap px-3 py-3">{fmt.format(new Date(item.criado_em))}</td>
     <td className="whitespace-nowrap px-3 py-3 font-semibold">{requestStatuses[item.situacao]}</td>
     {canUpdate&&<td className="px-3 py-3"><BranchRequestStatusForm id={item.id} status={item.situacao}/></td>}
    </tr>)}</tbody>
   </table></div>}
   {(page>0||items.length>50)&&<nav aria-label="Paginação" className="mt-4 flex gap-2">{page>0&&<Link href={href(page-1)} className={btn}>Anterior</Link>}{items.length>50&&<Link href={href(page+1)} className={btn}>Próxima</Link>}</nav>}
  </section>
 </main>
}
