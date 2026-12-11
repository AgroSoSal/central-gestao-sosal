import type {readPartialPurchaseRuptures} from "@/domains/compras/domain/partial-purchase-ruptures"
import Link from "next/link"
import {AlertTriangle,PackageSearch,ShoppingCart,ArrowLeftRight} from "lucide-react"
import {PurchaseRefreshButton} from "@/components/compras/purchase-loading"
import {Suspense} from "react"
import {connection} from "next/server"
import {createSupabaseServerClient} from "@/lib/supabase/server"
import {ComprasLogin} from "@/components/compras/compras-auth"
import {PurchasePageLoading} from "@/components/compras/purchase-page-loading"
import {NeedBranchPicker,PurchaseNeedsBoard} from "@/components/compras/purchase-needs-board"
import {suggestTransfers,transferSummary} from "@/domains/compras/domain/transfer-suggestions"
import {loadOperationalNeeds,loadPurchaseNeeds,needDates} from "@/domains/compras/server/load-purchase-needs"
import type {PurchaseWorkspaceParams} from "@/components/compras/purchase-workspace"
export default function Page({searchParams}:{searchParams:Promise<PurchaseWorkspaceParams>}){
 return <Suspense fallback={<PurchasePageLoading label="Calculando carteira de reposição de todos os produtos..."/>}><Content searchParams={searchParams}/></Suspense>
}
async function Content({searchParams}:{searchParams:Promise<PurchaseWorkspaceParams>}){
 await connection()
 const client=await createSupabaseServerClient()
 if(!client)return <ComprasLogin configured={false}/>
 const {data:{user},error}=await client.auth.getUser()
 if(error||!user)return <ComprasLogin configured/>
 const {data:access,error:accessError}=await client.rpc("erp_acesso_estado")
 if(accessError||(!access?.master&&!access?.compras_piloto_ativo))return <p role="alert">Acesso de Compras não autorizado.</p>
 const loadNeeds=access.master?loadPurchaseNeeds:loadOperationalNeeds
 const p=await searchParams
 const scope=access.master?null:(await client.rpc("compras_minhas_filiais")).data as string[]|null
 const allowedBranches=access.master?undefined:scope?.length===6?["REDE",...scope]:scope??[]
 const requested=["REDE","BDS","CG","RIO","CX","PG","AN"].find(b=>b===p.filial)??"REDE"
 const branch=scope&&!(requested==="REDE"&&scope.length===6)&&!scope.includes(requested)?scope[0]??"REDE":requested
 const {base,month}=needDates()
 const [data,network]=await Promise.all([loadNeeds(client,branch,base,month),branch==="REDE"||(!access.master&&!allowedBranches?.includes("REDE"))?Promise.resolve(null):loadNeeds(client,"REDE",base,month).catch(()=>null)])
 if(data.state!=="ready")return <main className="mx-auto max-w-[1440px] space-y-4">
  <header className="erp-surface rounded-2xl border p-5">
   <div className="flex flex-wrap items-start justify-between gap-3">
    <div><p className="text-xs font-semibold uppercase tracking-widest text-primary">Planejamento de compras · carteira de reposição</p>
    <h1 className="mt-2 text-2xl font-bold tracking-tight sm:text-3xl">Necessidade de compras</h1>
    <p className="mt-2 text-sm text-muted-foreground">A rede consolidada é consultada na abertura. Use o filtro apenas para ver uma filial.</p></div>
    <div className="flex flex-wrap gap-2">{access.master&&<Link href="/compras/dashboard" className="inline-flex items-center rounded-lg border px-3 py-2 text-sm font-semibold text-primary">Ver gráficos de Compras</Link>}<PurchaseRefreshButton label="Atualizar consulta" className="inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-sm"/></div>
   </div><div className="mt-4 max-w-sm"><NeedBranchPicker branch={branch} allowedBranches={allowedBranches}/></div>
  </header>
  <div role="alert" className="flex gap-3 rounded-xl border border-amber-500/35 bg-amber-500/10 p-4 text-sm text-foreground">
   <AlertTriangle className="size-5 shrink-0 text-amber-700 dark:text-amber-300" aria-hidden/>
   <div><strong>Reposição não calculada</strong><p className="mt-1">{data.reason}</p><p className="mt-1 text-muted-foreground">Valores indisponíveis não significam estoque ou necessidade zero.</p></div>
  </div>
  <section aria-labelledby="need-source-title" className="erp-surface rounded-xl border p-5">
   <h2 id="need-source-title" className="text-base font-bold">Situação das fontes</h2>
   <p className="mt-1 text-xs text-muted-foreground">Data-base da consulta: {base.split("-").reverse().join("/")}</p>
   <ul className="mt-4 grid gap-3 sm:grid-cols-3">{data.coverage.map(item=><li key={item.label} className="rounded-lg border p-3">
    <p className="text-sm font-semibold">{item.label}</p><p className={`mt-1 text-sm ${item.current?"text-foreground":"text-muted-foreground"}`}>{item.status}</p></li>)}</ul>
  </section>
  {data.partial&&<PhysicalRupturePreview data={data.partial}/>}
  <section aria-labelledby="need-waiting-metrics" className="erp-surface rounded-xl border p-5">
   <h2 id="need-waiting-metrics" className="text-base font-bold">Indicadores de compras</h2>
   <ul className="mt-4 grid gap-3 sm:grid-cols-3">{[{label:"Produtos em ruptura na rede",icon:PackageSearch},{label:"Necessidade de reposição",icon:ShoppingCart},{label:"Oportunidades de transferência",icon:ArrowLeftRight}].map(({label,icon:Icon})=><li key={label} className="rounded-lg border p-3">
    <p className="flex items-center gap-2 text-sm font-semibold"><Icon className="size-4 shrink-0 text-primary" aria-hidden/>{label}</p>
    <p className="mt-1 text-xs text-muted-foreground">Aguardando uma base válida</p></li>)}</ul>
  </section>
 </main>
 const source=branch==="REDE"?data:network
 const transfers=source?.state==="ready"&&source.rows.some(r=>r.target!==null&&r.product.curvas_filiais!==undefined)?transferSummary(suggestTransfers(source.rows).filter(x=>branch==="REDE"||x.destination===branch)):null
 return <PurchaseNeedsBoard key={JSON.stringify([branch,p.situacao,p.busca])} initialPriority={p.situacao} rows={data.rows} branch={branch} month={month} base={base} stockAt={data.source.estoque_atualizado} ordersAt={data.source.pedidos_atualizado} excluded={data.excluded} material={data.material} warnings={data.warnings} transfers={transfers} isMaster={access.master===true} allowedBranches={allowedBranches} initialSearch={typeof p.busca==="string"?p.busca.slice(0,60):""}/>
}

const branchNames:Record<string,string>={BDS:"Bandeirantes",CG:"Campo Grande",RIO:"Rio Verde",CX:"Coxim",PG:"Pedro Gomes",AN:"Anastácio"}

function PhysicalRupturePreview({data}:{data:NonNullable<ReturnType<typeof readPartialPurchaseRuptures>>}){
 const format=new Intl.NumberFormat("pt-BR",{maximumFractionDigits:2})
 return <section aria-labelledby="partial-rupture-title" className="erp-surface rounded-xl border p-5">
  <h2 id="partial-rupture-title" className="text-base font-bold">Rupturas físicas confirmadas</h2>
  <p className="mt-1 text-sm text-muted-foreground">Filiais com dados verificados na consulta: {data.branches.map(branch=>branchNames[branch]??branch).join(", ")}.</p>
  <p className="mt-1 text-xs text-muted-foreground">Parcial: estoque físico zero com venda nos últimos 90 dias. Não considera pedidos a caminho e não calcula quantidade a comprar.</p>
  {!data.total?<p className="mt-4 text-sm">Nenhuma ruptura física identificada no recorte verificado.</p>:<>
   <p className="mt-3 text-xs text-muted-foreground">Mostrando {format.format(data.rows.length)} de {format.format(data.total)} ocorrências por produto e filial, por maior giro.</p>
   <div className="mt-2 overflow-x-auto rounded-lg border" role="region" aria-label="Ruptura física por filial" tabIndex={0}>
    <table className="erp-table w-full min-w-[540px] text-sm">
     <thead><tr><th scope="col" className="p-3 text-left">Produto</th><th scope="col" className="p-3 text-left">Filial</th><th scope="col" className="p-3 text-right">Estoque físico</th><th scope="col" className="p-3 text-right">Venda em 90 dias</th></tr></thead>
     <tbody className="divide-y divide-border">{data.rows.map(r=><tr key={r.branch+":"+r.code}>
      <th scope="row" className="p-3 text-left font-medium">{r.name}<span className="block text-xs text-muted-foreground">{r.code}</span></th>
      <td className="p-3">{branchNames[r.branch]??r.branch}</td><td className="p-3 text-right font-semibold text-red-700 dark:text-red-300">0</td>
      <td className="p-3 text-right tabular-nums">{format.format(r.sold90)}</td></tr>)}</tbody>
    </table>
   </div>
  </>}
 </section>
}
