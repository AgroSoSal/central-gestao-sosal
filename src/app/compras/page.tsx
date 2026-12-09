import {redirect} from "next/navigation"
import {Suspense,type ReactNode} from "react"
export {ComprasContent} from "./consulta-siscom/page"
import {PurchasePageLoading} from "@/components/compras/purchase-page-loading"
type Query=Record<string,string|string[]|undefined>
export default function Page({searchParams}:{searchParams:Promise<Query>}){
 return <Suspense fallback={<PurchasePageLoading label="Abrindo portal do comprador..."/>}><Entry searchParams={searchParams}/></Suspense>
}
async function Entry({searchParams}:{searchParams:Promise<Query>}):Promise<ReactNode>{
 const query=await searchParams
 const old=new URLSearchParams()
 for(const key of ["busca","loja","inicio","fim","pagina"]){
  const value=query[key]
  if(typeof value==="string"&&value)old.set(key,value)
 }
 // Links históricos filtrados continuam válidos na consulta administrativa.
 redirect(old.size?"/compras/consulta-siscom?"+old.toString():"/compras/portal/comprador")
}
