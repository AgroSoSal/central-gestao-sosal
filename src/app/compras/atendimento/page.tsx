import { PurchaseWorkspace, type PurchaseWorkspaceParams } from "@/components/compras/purchase-workspace"
import { redirect } from "next/navigation"

export default async function AtendimentoPage({ searchParams }: { searchParams: Promise<PurchaseWorkspaceParams> }) {
  const params = await searchParams
  if (params.novo === "1") {
    const query = new URLSearchParams()
    for (const key of ["filial", "busca", "conferirOtb"] as const) {
      if (typeof params[key] === "string") query.set(key, params[key])
    }
    const suffix = query.size ? `?${query.toString()}` : ""
    redirect(`/compras/novo-pedido${suffix}`)
  }
  return <PurchaseWorkspace searchParams={Promise.resolve(params)} mode="consultation" />
}
