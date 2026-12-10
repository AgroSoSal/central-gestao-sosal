import {Suspense} from "react"
import Link from "next/link"
import {connection} from "next/server"
import {createSupabaseServerClient} from "@/lib/supabase/server"
import {ComprasLogin} from "@/components/compras/compras-auth"
import {PurchasePageLoading} from "@/components/compras/purchase-page-loading"
import {loadOperationalNeeds,loadPurchaseNeeds,needDates} from "@/domains/compras/server/load-purchase-needs"
import {suggestTransfers} from "@/domains/compras/domain/transfer-suggestions"
import {TransferSuggestionsBoard} from "@/components/compras/transfer-suggestions-board"
export default function Page({searchParams}:{searchParams:Promise<{destino?:string}>}){
 return <Suspense fallback={<PurchasePageLoading label="Calculando oportunidades de transferências entre filiais..."/>}><Content searchParams={searchParams}/></Suspense>
}
async function Content({searchParams}:{searchParams:Promise<{destino?:string}>}){
 await connection()
 const client=await createSupabaseServerClient()
 if(!client)return <ComprasLogin configured={false}/>
 const {data:{user},error}=await client.auth.getUser()
 if(error||!user)return <ComprasLogin configured/>
 const {data:access,error:accessError}=await client.rpc("erp_acesso_estado")
 if(accessError||(!access?.master&&!access?.compras_piloto_ativo))return <p role="alert">Acesso de Compras não autorizado.</p>
 const loadNeeds=access.master?loadPurchaseNeeds:loadOperationalNeeds
 const p=await searchParams
 const destination=["BDS","CG","RIO","CX","PG","AN"].find(b=>b===p.destino)??""
 const {base,month}=needDates()
 const data=await loadNeeds(client,"REDE",base,month)
 if(data.state!=="ready")return <main className="mx-auto max-w-5xl space-y-4"><Link className="text-sm text-primary underline" href="/compras/comprador/necessidades">Voltar às necessidades de compras</Link><section className="erp-surface rounded-xl border p-5"><h1 className="text-2xl font-bold">Sugestões de transferências</h1><p role="alert" className="mt-4 text-sm text-amber-600">{data.reason}</p></section></main>
 const available=data.rows.some(r=>r.target!==null&&r.product.curvas_filiais!==undefined)
 if(!available)return <main className="mx-auto max-w-5xl space-y-4"><Link className="text-sm text-primary underline" href="/compras/comprador/necessidades">Voltar às necessidades de compras</Link><p role="alert" className="erp-surface rounded-xl border p-5">Plano de estoque ou curvas locais indisponíveis. Não presumir ausência de oportunidades.</p></main>
 return <TransferSuggestionsBoard suggestions={suggestTransfers(data.rows)} initialDestination={destination} base={base} month={month} warnings={data.warnings} evaluated={data.rows.length}/>
}
