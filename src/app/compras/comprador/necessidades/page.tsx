import {Suspense} from "react"
import {connection} from "next/server"
import {createSupabaseServerClient} from "@/lib/supabase/server"
import {ComprasLogin} from "@/components/compras/compras-auth"
import {LoadingState} from "@/components/shared/mascot-loader"
import {NeedBranchPicker,PurchaseNeedsBoard} from "@/components/compras/purchase-needs-board"
import {suggestTransfers,transferSummary} from "@/domains/compras/domain/transfer-suggestions"
import {loadPurchaseNeeds,needDates} from "@/domains/compras/server/load-purchase-needs"
import type {PurchaseWorkspaceParams} from "@/components/compras/purchase-workspace"
export default function Page({searchParams}:{searchParams:Promise<PurchaseWorkspaceParams>}){
 return <Suspense fallback={<LoadingState label="Calculando carteira de reposição de todos os produtos..."/>}><Content searchParams={searchParams}/></Suspense>
}
async function Content({searchParams}:{searchParams:Promise<PurchaseWorkspaceParams>}){
 await connection()
 const client=await createSupabaseServerClient()
 if(!client)return <ComprasLogin configured={false}/>
 const {data:{user},error}=await client.auth.getUser()
 if(error||!user)return <ComprasLogin configured/>
 const {error:authz}=await client.rpc("fn_listar_decisoes_compra",{p_chaves:[]})
 if(authz)return <p role="alert" className="erp-surface p-6">Acesso restrito ao Master ativo.</p>
 const p=await searchParams,branch=["REDE","BDS","CG","RIO","CX","PG","AN"].find(b=>b===p.filial)??"REDE"
 const {base,month}=needDates()
 const [data,network]=await Promise.all([loadPurchaseNeeds(client,branch,base,month),branch==="REDE"?Promise.resolve(null):loadPurchaseNeeds(client,"REDE",base,month).catch(()=>null)])
 if(data.state!=="ready")return <main className="mx-auto max-w-5xl space-y-4"><section className="erp-surface rounded-xl border p-5"><h1 className="text-2xl font-bold">Necessidade de compras</h1><div className="mt-4"><NeedBranchPicker branch={branch}/></div><p role="alert" className="mt-4 text-sm text-amber-600 dark:text-amber-200">{data.reason}</p></section></main>
 const source=branch==="REDE"?data:network
 const transfers=source?.state==="ready"&&source.rows.some(r=>r.target!==null&&r.product.curvas_filiais!==undefined)?transferSummary(suggestTransfers(source.rows).filter(x=>branch==="REDE"||x.destination===branch)):null
 return <PurchaseNeedsBoard key={branch} rows={data.rows} branch={branch} month={month} base={base} stockAt={data.source.estoque_atualizado} ordersAt={data.source.pedidos_atualizado} excluded={data.excluded} material={data.material} warnings={data.warnings} transfers={transfers} initialSearch={typeof p.busca==="string"?p.busca.slice(0,60):""}/>
}
