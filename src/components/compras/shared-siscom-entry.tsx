"use client"

import {useState} from "react"
import {useRouter} from "next/navigation"
import {createSupabaseBrowserClient} from "@/lib/supabase/client"

export function SharedSiscomEntry({id,entered,version,number=null,allowNumber=false}:{id:number;entered:boolean|null;version:number|null;number?:string|null;allowNumber?:boolean}){
 const router=useRouter()
 const [pending,setPending]=useState<boolean|"number"|null>(null)
 const [value,setValue]=useState(number??"")
 const [busy,setBusy]=useState(false)
 const [message,setMessage]=useState("")
 const normal=value.trim()
 const valid=/^[0-9]{1,18}$/.test(normal)&&/[1-9]/.test(normal)
 async function save(){
  if(pending===null||busy||(pending==="number"&&(!allowNumber||!valid)))return
  const client=createSupabaseBrowserClient()
  if(!client){setMessage("Conexão indisponível.");return}
  setBusy(true);setMessage("")
  try{
   const {data,error}=await client.rpc("compras_siscom_digitacao_registrar",{
    p_id:id,p_digitado:pending==="number"?true:pending,p_esperado:version,...(pending==="number"?{p_numero:normal}:{}),
   }).abortSignal(AbortSignal.timeout(8000))
   if(error||!Number.isSafeInteger(Number(data))||Number(data)<1){
    setMessage(error?.code==="40001"?"O pedido mudou. Atualize a tela antes de salvar.":error?.code==="23505"?"Esse número já consta em outro pedido desta filial. Confira no SISCOM.":"Não foi possível confirmar a gravação. Atualize a tela.")
    return
   }
   setPending(null);setMessage(pending==="number"?"Número do SISCOM salvo.":"Marcação salva.");router.refresh()
  }catch{setMessage("Não foi possível confirmar. Atualize a tela antes de tentar novamente.")}
  finally{setBusy(false)}
 }
 return <div className="mt-1 grid gap-1.5 text-xs">
  {pending===null?<div className="flex flex-wrap gap-1">
   {allowNumber&&<button type="button" onClick={()=>{setValue(number??"");setMessage("");setPending("number")}} className="min-h-9 rounded-md border px-2 text-left font-semibold text-primary">{number?"Corrigir número do SISCOM":"Informar número do SISCOM"}</button>}
   {!allowNumber&&entered!==true&&<button type="button" onClick={()=>{setMessage("");setPending(true)}} className="min-h-9 rounded-md border px-2 text-left font-semibold text-primary">Marcar digitado</button>}
   {entered!==false&&<button type="button" onClick={()=>{setMessage("");setPending(false)}} className="min-h-9 rounded-md border px-2 text-left font-semibold text-primary">Marcar não digitado</button>}
  </div>:<>
   {pending==="number"?<label className="grid gap-1 font-semibold">Número gerado no SISCOM
    <input className="erp-field w-full min-w-24 px-2 text-sm" type="text" inputMode="numeric" autoComplete="off" maxLength={18} value={value} disabled={busy} onChange={e=>setValue(e.currentTarget.value)}/>
   </label>:<p>{pending?"Confirmar como digitado?":number?"Marcar como não digitado e retirar o número informado?":"Confirmar como não digitado?"}</p>}
   <div className="flex flex-wrap gap-1">
    <button type="button" disabled={busy} className="min-h-9 rounded border px-2 font-semibold" onClick={()=>{setPending(null);setMessage("")}}>Voltar</button>
    <button type="button" disabled={busy||(pending==="number"&&!valid)} className="min-h-9 rounded border bg-primary px-2 font-semibold text-primary-foreground disabled:opacity-50" onClick={()=>void save()}>{busy?"Salvando…":pending==="number"?"Salvar número":"Confirmar"}</button>
   </div>
  </>}
  {message&&<p role="status">{message}</p>}
 </div>
}
