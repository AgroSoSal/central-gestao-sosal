import {Suspense} from "react"
import {connection} from "next/server"
import {createSupabaseServerClient} from "@/lib/supabase/server"
import {ComprasLogin} from "@/components/compras/compras-auth"
import {PurchasePageLoading} from "@/components/compras/purchase-page-loading"
import {DeliveryBoard} from "@/components/compras/delivery-board"
import {deliveryBranch} from "@/domains/compras/domain/buyer-dashboard"
import {requestBranches} from "@/domains/compras/domain/branch-requests"
import {readDeliverySource} from "@/domains/compras/domain/delivery-followup"
type Params={busca?:string;loja?:string;filial?:string;situacao?:string}
export default function Page({searchParams}:{searchParams:Promise<Params>}){return <Suspense fallback={<PurchasePageLoading label="Carregando carteira de follow-up..."/>}><Content searchParams={searchParams}/></Suspense>}
async function Content({searchParams}:{searchParams:Promise<Params>}){
 await connection()
 const supabase=await createSupabaseServerClient()
 if(!supabase)return <ComprasLogin configured={false}/>
 const {data:{user},error}=await supabase.auth.getUser()
 if(error||!user)return <ComprasLogin configured/>
 const {data:access}=await supabase.rpc("erp_acesso_estado")
 const result=await supabase.rpc(access?.master?"fn_compras_followup_carteira":"compras_entregas_operacionais")
 const data=result.error?null:readDeliverySource(result.data)
 if(!data)return <section className="erp-surface mx-auto max-w-3xl rounded-xl border p-6"><h1 className="text-xl font-bold">Follow-up de compras</h1><p role="alert" className="mt-3 text-sm">Carteira indisponível ou incompleta. Não é possível apresentar indicadores confiáveis; atualize a página.</p></section>
 const p=await searchParams
 const branch=typeof p.filial==="string"&&Object.hasOwn(requestBranches,p.filial)?p.filial:null
 const showRows=branch?data.rows.filter(row=>deliveryBranch(row.filial_nf,row.loja)===branch):data.rows
 const period=typeof p.situacao==="string"&&["atrasada","sem_previsao","proximos7","futura"].includes(p.situacao)?p.situacao:""
 return <DeliveryBoard key={JSON.stringify([p.busca,p.loja,branch,period])} initialPeriod={period} branchScope={branch?requestBranches[branch as keyof typeof requestBranches]:null} buyer={!access?.master} rows={showRows} base={data.base} initialSearch={typeof p.busca==="string"?p.busca.slice(0,90):""} initialShop={showRows.some(x=>x.loja===p.loja)?p.loja??"":""}/>
}
