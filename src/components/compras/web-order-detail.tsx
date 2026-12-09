import Link from "next/link"
import { Suspense } from "react"
import { connection } from "next/server"
import { ComprasLogin } from "@/components/compras/compras-auth"
import { PurchasePageLoading } from "@/components/compras/purchase-page-loading"
import { SiscomOrderSheet } from "@/components/compras/siscom-order-sheet"
import { createSupabaseServerClient } from "@/lib/supabase/server"
import type { ComponentProps } from "react"
export function WebOrderDetail({params,buyerPreview=false}:{params:Promise<{id:string}>;buyerPreview?:boolean}){
 return <Suspense fallback={<PurchasePageLoading label="Consultando pedido web..."/>}><Content params={params} buyerPreview={buyerPreview}/></Suspense>
}
async function Content({params,buyerPreview}:{params:Promise<{id:string}>;buyerPreview:boolean}){
 await connection()
 const supabase=await createSupabaseServerClient()
 if(!supabase)return <ComprasLogin configured={false}/>
 const {data:{user},error}=await supabase.auth.getUser()
 if(error||!user)return <ComprasLogin configured/>
 const {id}=await params
 if(!/^[1-9]\d{0,14}$/.test(id))return <p role="alert">Identificador inválido.</p>
 const [q,i,l,m,f]=await Promise.all([
  supabase.rpc("fn_compras_cotacao_rascunho_detalhar_238",{p_id:Number(id)}),
  supabase.rpc("fn_gestao_pedido_interno_detalhar",{p_id:Number(id)}),
  supabase.rpc("fn_gestao_cotacao_vinculo_siscom",{p_id:Number(id)}),
  supabase.rpc("fn_gestao_pedido_liberacao_manual_status",{p_id:Number(id)}),
  supabase.rpc("fn_gestao_pedido_financeiro_status",{p_id:Number(id)})
 ])
 const internal=Array.isArray(i.data)?i.data[0]:null
 const quote=q.data as ComponentProps<typeof SiscomOrderSheet>["quote"]|null
 const valid=!q.error&&!i.error&&!l.error&&internal&&quote?.id===Number(id)&&Array.isArray(quote.itens)&&quote.itens.length>0&&quote.itens.length<=40&&Number.isFinite(Number(quote.total))&&quote.itens.every(x=>typeof x.produto_codigo==="string"&&[x.quantidade,x.custo_unitario,x.desconto_percentual].every(v=>v!==null&&String(v).trim()!==""&&Number.isFinite(Number(v))&&Number(v)>=0))
 const linked=Array.isArray(l.data)&&l.data.length>0
 const released=linked||!!internal?.ativo&&((!m.error&&Number(m.data?.pedido_interno_id)===internal.id)||(!f.error&&!!f.data?.reserva&&!f.data.reserva.estornada))
 return <main className="mx-auto max-w-[1400px] space-y-4 pb-12"><Link href={buyerPreview?"/compras/comprador/pedidos":"/compras/pedidos-web"} className="text-sm font-semibold underline">Voltar à consulta de pedidos web</Link>{valid&&quote?<><p role="status" className="erp-surface rounded-xl p-4 font-semibold">{linked?"Vinculado ao SISCOM":released?"Liberação registrada":"Aguardando aprovação financeira · consulta apenas, não emitir"}</p><SiscomOrderSheet quote={quote} internalId={internal.id} active={internal.ativo===true} linked={linked}/></>:<p role="alert" className="erp-surface rounded-xl p-5">Pedido interno inexistente ou consulta indisponível. Rascunhos não fazem parte desta consulta.</p>}</main>
}
