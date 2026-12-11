import { isManagerRequestPath } from "@/domains/compras/domain/branch-requests"
import { NextResponse, type NextRequest } from "next/server"
import { createServerClient } from "@supabase/ssr"
import { browserSessionCookie, browserSessionOptions } from "@/lib/supabase/browser-session"
import { buyerPortalAllowsPath, isPilotBuyer } from "@/domains/compras/domain/buyer-onboarding"
import { PURCHASE_ENTRY } from "@/domains/compras/domain/purchase-portals"

export async function proxy(request:NextRequest){
 const path=request.nextUrl.pathname
 if(path==="/auth/callback")return NextResponse.next()
 const url=process.env.NEXT_PUBLIC_SOSAL_SUPABASE_URL,key=process.env.NEXT_PUBLIC_SOSAL_SUPABASE_PUBLISHABLE_KEY
 if(!url||!key)return NextResponse.next()
 try{if(new URL(url).hostname!=="eclcqhmclfspskawdcaw.supabase.co")return NextResponse.next()}catch{return NextResponse.next()}
 let response=NextResponse.next({request})
 const authHeaders=new Headers()
 const client=createServerClient(url,key,{
  cookieOptions:browserSessionCookie,
  cookies:{
   getAll:()=>request.cookies.getAll(),
   setAll(cookies,headers){
    cookies.forEach(({name,value})=>request.cookies.set(name,value))
    const priorCookies=response.cookies.getAll()
    response=NextResponse.next({request})
    priorCookies.forEach(cookie=>response.cookies.set(cookie))
    cookies.forEach(({name,value,options})=>response.cookies.set(name,value,browserSessionOptions(options)))
    Object.entries(headers).forEach(([name,value])=>authHeaders.set(name,value))
    authHeaders.forEach((value,name)=>response.headers.set(name,value))
   },
  },
 })
 const {data:{user}}=await client.auth.getUser()
 if(!user)return response
 const {data,error}=await client.rpc("erp_acesso_estado")
 if(!error&&data?.master===true)return response
 const buyer=!error&&isPilotBuyer(data)
 if(buyer&&buyerPortalAllowsPath(path))return response
 if(!buyer&&!error&&isManagerRequestPath(path)&&data?.solicitacao?.status==="aprovado"&&data?.solicitacao?.cargo_aprovado==="gerente_filial")return response
 if(!buyer&&(path==="/metas-remuneracao"||path.startsWith("/metas-remuneracao/")))return response
 const target=request.nextUrl.clone()
 target.pathname=buyer?PURCHASE_ENTRY:"/metas-remuneracao";target.search=""
 const denied=path.startsWith("/api/")?NextResponse.json({error:"Acesso restrito ao portal do funcionário"},{status:403}):NextResponse.redirect(target)
 response.cookies.getAll().forEach(c=>denied.cookies.set(c))
 authHeaders.forEach((value,name)=>denied.headers.set(name,value))
 return denied
}
export const config={matcher:["/((?!_next/static|_next/image|favicon.ico|brand/|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|woff2)$).*)"]}
