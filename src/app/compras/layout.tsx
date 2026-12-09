import type {ReactNode} from "react"
import {PurchaseLoadingProvider} from "@/components/compras/purchase-loading"

export default function ComprasLayout({children}:{children:ReactNode}){
 return <PurchaseLoadingProvider>{children}</PurchaseLoadingProvider>
}
