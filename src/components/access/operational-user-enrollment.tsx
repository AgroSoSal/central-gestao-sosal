"use client"

import {useRef,useState,type FormEvent} from "react"
import {createSupabaseBrowserClient} from "@/lib/supabase/client"
import {isCorporatePurchaseEmail} from "@/domains/compras/domain/buyer-onboarding"
import {purchaseBranchLabel} from "@/domains/compras/domain/purchase-order-destination"

const branches=["BDS","CG","RIO","CX","PG","AN"]
const field="erp-field mt-1 w-full px-3 py-2"
type Invite={email:string;codigo:string;expira_em:string}
export function OperationalUserEnrollment(){
 const [branchesSelected,setBranches]=useState<string[]>([])
 const [busy,setBusy]=useState(false),[message,setMessage]=useState(""),[invite,setInvite]=useState<Invite|null>(null)
 const inFlight=useRef(false)
 async function save(e:FormEvent<HTMLFormElement>){
  e.preventDefault()
  if(inFlight.current||!branchesSelected.length)return
  const form=e.currentTarget
  const values=new FormData(form)
  const email=String(values.get("email")??"").trim()
  const nome=String(values.get("nome")??"").trim()
  if(!isCorporatePurchaseEmail(email)){setMessage("Use um e-mail corporativo @agrososal.com.br.");return}
  const client=createSupabaseBrowserClient()
  if(!client){setMessage("Conexão indisponível.");return}
  inFlight.current=true;setBusy(true);setMessage("")
  try{
   const {data,error}=await client.rpc("erp_convidar_comprador_operacional",{p_email:email,p_nome:nome,p_filiais:branchesSelected})
   if(error||!data){setMessage(error?.code==="23505"?"Já existe uma conta ou cadastro para esse e-mail. Peça à conta titular para conferir.":error?.code==="42501"?"Seu perfil não está autorizado a cadastrar compradores.":"Não foi possível gerar o convite. Confira os dados e tente novamente.");return}
   setInvite(data);form.reset();setBranches([]);setMessage("Convite gerado. Compartilhe o código em particular.")
  }catch{setMessage("Falha de comunicação. Se a tentativa anterior criou um cadastro, procure a conta titular.")}
  finally{inFlight.current=false;setBusy(false)}
 }
 async function copy(){
  if(!invite)return
  try{await navigator.clipboard.writeText("Acesse "+window.location.origin+" e clique em Ativar minha conta. E-mail: "+invite.email+" | Código: "+invite.codigo+" | Válido por 7 dias. Defina sua senha e confirme seu e-mail. Não compartilhe o código.");setMessage("Instruções copiadas.")}
  catch{setMessage("Não foi possível copiar. Selecione o código e copie manualmente.")}
 }
 return <section className="erp-surface rounded-xl border p-5">
  <form onSubmit={save} className="grid gap-4 sm:grid-cols-2">
   <label className="text-sm font-semibold">Nome completo<input name="nome" required minLength={2} maxLength={120} className={field}/></label>
   <label className="text-sm font-semibold">E-mail corporativo<input name="email" type="email" autoComplete="email" required maxLength={254} className={field}/></label>
   <fieldset className="sm:col-span-2"><legend className="text-sm font-semibold">Filiais do comprador</legend>
    <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">{branches.map(b=><label key={b} className="flex min-h-11 items-center gap-2 rounded-lg border px-2 text-sm"><input type="checkbox" checked={branchesSelected.includes(b)} onChange={e=>setBranches(old=>e.target.checked?[...old,b]:old.filter(x=>x!==b))}/>{purchaseBranchLabel(b)}</label>)}</div>
   </fieldset>
   <div className="sm:col-span-2"><button className="min-h-11 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-50" disabled={busy||!branchesSelected.length}>{busy?"Gerando convite…":"Cadastrar e gerar código"}</button></div>
  </form>
  {message&&<p role="status" className="mt-3 text-sm">{message}</p>}
  {invite&&<div className="mt-4 rounded-lg border p-4"><strong>Código de ativação, uso único</strong><p className="mt-1 text-sm">{invite.email}</p><code className="mt-2 block break-all rounded bg-muted p-2 text-sm">{invite.codigo}</code><p className="mt-2 text-xs text-muted-foreground">Válido por 7 dias. Copie agora: não será exibido novamente depois de sair.</p><button type="button" onClick={copy} className="mt-3 min-h-11 rounded-lg border px-3 text-sm font-semibold">Copiar instruções de ativação</button></div>}
 </section>
}
