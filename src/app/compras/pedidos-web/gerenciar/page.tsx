import { WebOrdersList } from "@/components/compras/web-orders-list"
export default function Page({searchParams}:{searchParams:Promise<{filial?:string;situacao?:string;busca?:string}>}) {
 return <WebOrdersList searchParams={searchParams} operational/>
}
