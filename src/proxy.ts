import { NextResponse, type NextRequest } from "next/server"
import { createServerClient } from "@supabase/ssr"

export async function proxy(request:NextRequest){
 const path=request.nextUrl.pathname
 if(path==="/auth/callback"||path==="/metas-remuneracao"||path.startsWith("/metas-remuneracao/"))return NextResponse.next()
 const url=process.env.NEXT_PUBLIC_SOSAL_SUPABASE_URL,key=process.env.NEXT_PUBLIC_SOSAL_SUPABASE_PUBLISHABLE_KEY
 if(!url||!key)return NextResponse.next()
 try{if(new URL(url).hostname!=="eclcqhmclfspskawdcaw.supabase.co")return NextResponse.next()}catch{return NextResponse.next()}
 let response=NextResponse.next({request})
 const client=createServerClient(url,key,{cookies:{getAll:()=>request.cookies.getAll(),setAll(cookies){cookies.forEach(({name,value})=>request.cookies.set(name,value));response=NextResponse.next({request});cookies.forEach(({name,value,options})=>response.cookies.set(name,value,options))}}})
 const {data:{user}}=await client.auth.getUser()
 if(!user)return response
 const {data,error}=await client.rpc("erp_acesso_estado")
 if(!error&&data?.master===true)return response
 const target=request.nextUrl.clone()
 target.pathname="/metas-remuneracao";target.search=""
 const denied=path.startsWith("/api/")?NextResponse.json({error:"Acesso restrito ao portal do funcionário"},{status:403}):NextResponse.redirect(target)
 response.cookies.getAll().forEach(c=>denied.cookies.set(c))
 return denied
}
export const config={matcher:["/((?!_next/static|_next/image|favicon.ico|brand/|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|woff2)$).*)"]}
