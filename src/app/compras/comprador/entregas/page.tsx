import {Suspense} from "react"
import {connection} from "next/server"
import {createSupabaseServerClient} from "@/lib/supabase/server"
import {ComprasLogin} from "@/components/compras/compras-auth"
import {PurchasePageLoading} from "@/components/compras/purchase-page-loading"
import {DeliveryBoard} from "@/components/compras/delivery-board"
import {readDeliverySource} from "@/domains/compras/domain/delivery-followup"
type Params={busca?:string;loja?:string}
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
 return <DeliveryBoard buyer={!access?.master} rows={data.rows} base={data.base} initialSearch={typeof p.busca==="string"?p.busca.slice(0,90):""} initialShop={data.rows.some(x=>x.loja===p.loja)?p.loja??"":""}/>
}
