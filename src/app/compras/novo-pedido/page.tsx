import { Suspense } from "react"
import { connection } from "next/server"
import { createSupabaseServerClient } from "@/lib/supabase/server"
import { isPilotBuyer } from "@/domains/compras/domain/buyer-onboarding"
import { BuyerWorkstation } from "@/components/compras/buyer-workstation"
import { PurchaseWorkspace, type PurchaseWorkspaceParams } from "@/components/compras/purchase-workspace"

type Props = { searchParams: Promise<PurchaseWorkspaceParams> }

export default function NovoPedidoPage(props: Props) {
 return <Suspense fallback={<p role="status">Carregando pedido…</p>}><OrderEntry {...props}/></Suspense>
}

async function OrderEntry({searchParams}: Props) {
 await connection()
 const client=await createSupabaseServerClient()
 const state=await client?.rpc("erp_acesso_estado")
 if (!state?.error && isPilotBuyer(state?.data)) {
  const scope=await client!.rpc("compras_minhas_filiais")
  return <BuyerWorkstation order initialBranches={scope.data??[]}/>
 }
 return <PurchaseWorkspace searchParams={searchParams} mode="order"/>
}
