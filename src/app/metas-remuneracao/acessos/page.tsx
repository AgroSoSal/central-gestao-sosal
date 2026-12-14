import Link from "next/link"
import { Suspense } from "react"
import { connection } from "next/server"
import { createSupabaseServerClient } from "@/lib/supabase/server"
import { AdminRequests, type AccessRequest, type AccessState } from "@/components/access/access-control"
import { MasterEnrollment, type MasterEnrollmentRow } from "@/components/access/master-enrollment"
import { RegisterUser, type Registration } from "@/components/access/register-user"

export default function AccessPage(){return <Suspense fallback={<p role="status">Carregando acessos…</p>}><AccessContent/></Suspense>}
async function AccessContent(){
 await connection()
 const client=await createSupabaseServerClient()
 if(!client)return <p>Conexão indisponível.</p>
 const {data:{user}}=await client.auth.getUser()
 if(!user)return <p>Entre para continuar.</p>
 const {data,error}=await client.rpc("erp_acesso_estado")
 if(error||!data?.admin_usuarios)return <p role="alert">Acesso exclusivo à conta administrativa titular.</p>
 // This is a request-time value after connection(), not a static render.
 // eslint-disable-next-line react-hooks/purity
 const checkedAt=Date.now()
 const state=data as AccessState
 const [{data:list,error:listError},{data:registrations,error:regError},{data:masters,error:mastersError}]=await Promise.all([client.rpc("erp_acesso_listar"),client.rpc("erp_cadastro_listar"),client.rpc("erp_master_listar")])
 return <div className="space-y-5"><header className="rounded-2xl bg-[#0e1e4f] p-6 text-white"><Link href="/metas-remuneracao" className="text-sm text-blue-200">← Metas e remuneração</Link><h1 className="mt-3 text-3xl font-semibold">Usuários e permissões</h1><p className="mt-2 text-sm text-blue-100">Cadastre funcionários, atribua permissões e gerencie acessos. Somente a conta administrativa titular pode utilizar este módulo.</p></header><section className="rounded-xl border bg-white p-4 text-sm text-slate-700"><strong>Política de acesso</strong><p className="mt-2">Gerentes de filial: apenas a filial atribuída. Gerentes de linha: apenas a linha atribuída. Diretoria: todos os painéis do módulo. Vendedores e outros cargos: cadastro aprovado, sem acesso à remuneração gerencial. Só a conta administrativa titular gerencia usuários.</p></section>{mastersError?<p role="status">Cadastro Master indisponível nesta versão.</p>:<MasterEnrollment rows={Array.isArray(masters)?masters as MasterEnrollmentRow[]:[]}/>}
 {regError?<p role="alert">Não foi possível carregar os cadastros.</p>:<RegisterUser checkedAt={checkedAt} comprasDisponivel={data.cadastro_compras_disponivel===true} lojas={state.lojas} linhas={state.linhas} registrations={(registrations??[]) as Registration[]}/>}<h2 className="text-xl font-bold">Gerenciar usuários ativados</h2>{listError?<p role="alert">Não foi possível carregar as solicitações.</p>:<AdminRequests requests={(list??[]) as AccessRequest[]} lojas={state.lojas} linhas={state.linhas}/>}</div>
}
