import { PurchaseWorkspace, type PurchaseWorkspaceParams } from "@/components/compras/purchase-workspace"

export default function DespesasPage({ searchParams }: { searchParams: Promise<PurchaseWorkspaceParams> }) {
  return <PurchaseWorkspace searchParams={searchParams} mode="expenses" />
}
