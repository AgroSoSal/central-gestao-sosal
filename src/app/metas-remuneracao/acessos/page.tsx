import Link from "next/link"
import { Suspense } from "react"
import { connection } from "next/server"
import { createSupabaseServerClient } from "@/lib/supabase/server"
import { AdminRequests, type AccessRequest, type AccessState } from "@/components/access/access-control"

export default function AccessPage(){return <Suspense fallback={<p role="status">Carregando acessos…</p>}><AccessContent/></Suspense>}
async function AccessContent(){
 await connection()
 const client=await createSupabaseServerClient()
 if(!client)return <p>Conexão indisponível.</p>
 const {data:{user}}=await client.auth.getUser()
 if(!user)return <p>Entre para continuar.</p>
 const {data,error}=await client.rpc("erp_acesso_estado")
 if(error||!data?.master)return <p role="alert">Acesso exclusivo à administração Master.</p>
 const state=data as AccessState
 const {data:list,error:listError}=await client.rpc("erp_acesso_listar")
 return <div className="space-y-5"><header className="rounded-2xl bg-[#0e1e4f] p-6 text-white"><Link href="/metas-remuneracao" className="text-sm text-blue-200">← Metas e remuneração</Link><h1 className="mt-3 text-3xl font-semibold">Gestão de acessos</h1><p className="mt-2 text-sm text-blue-100">Aprove o cargo e a responsabilidade de cada funcionário. O acesso Master existente não pode ser alterado aqui.</p></header><section className="rounded-xl border bg-white p-4 text-sm text-slate-700"><strong>Política de acesso</strong><p className="mt-2">Gerentes de filial: apenas a filial atribuída. Gerentes de linha: apenas a linha atribuída. Diretoria: todos os painéis do módulo. Vendedores e outros cargos: cadastro aprovado, sem acesso à remuneração gerencial. Somente Master gerencia usuários.</p></section>{listError?<p role="alert">Não foi possível carregar as solicitações.</p>:<AdminRequests requests={(list??[]) as AccessRequest[]} lojas={state.lojas} linhas={state.linhas}/>}</div>
}
