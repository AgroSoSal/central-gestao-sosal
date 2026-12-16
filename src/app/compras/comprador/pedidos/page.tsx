import {SharedWebHistory,type SharedWebHistoryParams} from "@/components/compras/shared-web-history"
export default function Page({searchParams}:{searchParams:Promise<SharedWebHistoryParams>}){
 return <SharedWebHistory searchParams={searchParams} buyerRoute/>
}
