import { PurchaseWorkspace, type PurchaseWorkspaceParams } from "@/components/compras/purchase-workspace"

export default function NovoPedidoPage({ searchParams }: { searchParams: Promise<PurchaseWorkspaceParams> }) {
  return <PurchaseWorkspace searchParams={searchParams} mode="order" />
}
