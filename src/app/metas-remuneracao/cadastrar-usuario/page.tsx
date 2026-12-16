import {Suspense} from "react"
import {connection} from "next/server"
import Link from "next/link"
import {OperationalUserEnrollment} from "@/components/access/operational-user-enrollment"
import {canInviteOperationalUsers} from "@/domains/shared/operational-user-enrollment"
import {createSupabaseServerClient} from "@/lib/supabase/server"

export default function Page(){
 return <Suspense fallback={<p role="status">Conferindo acesso ao cadastro…</p>}><Content/></Suspense>
}

async function Content(){
 await connection()
 const client=await createSupabaseServerClient()
 if(!client)return <p role="alert">Conexão indisponível.</p>
 const {data:{user},error:authError}=await client.auth.getUser()
 if(authError||!user)return <p role="alert">Entre para continuar.</p>
 const {data,error}=await client.rpc("erp_acesso_estado")
 if(error||!canInviteOperationalUsers(data))return <p role="alert">Cadastro disponível somente para Master e Diretoria autorizados.</p>
 return <main className="mx-auto max-w-3xl space-y-4 pb-10">
  <header className="erp-surface rounded-xl border p-5">
   <h1 className="text-2xl font-bold">Cadastrar usuário</h1>
   <p className="mt-2 text-sm text-muted-foreground">Convide um comprador e escolha as filiais que ele pode acessar. O funcionário define a própria senha e confirma o e-mail.</p>
   {data.admin_usuarios===true&&<Link href="/metas-remuneracao/acessos" className="mt-3 inline-block text-sm font-semibold text-primary underline">Gerenciar usuários e permissões avançadas</Link>}
  </header>
  <OperationalUserEnrollment/>
 </main>
}
