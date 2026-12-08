import { PurchaseWorkspace, type PurchaseWorkspaceParams } from "@/components/compras/purchase-workspace"
export default function Page({searchParams}:{searchParams:Promise<PurchaseWorkspaceParams>}){
 return <PurchaseWorkspace searchParams={searchParams} mode="need"/>
}
