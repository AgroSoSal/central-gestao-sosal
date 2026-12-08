import { WebOrderDetail } from "@/components/compras/web-order-detail"
export default function Page({params}:{params:Promise<{id:string}>}){return <WebOrderDetail params={params} buyerPreview/>}
