"use client"

import {useState} from "react"
import {useRouter} from "next/navigation"
import {createSupabaseBrowserClient} from "@/lib/supabase/client"

export function SharedSiscomEntry({id,entered,version}:{id:number;entered:boolean|null;version:number|null}){
 const router=useRouter()
 const [pending,setPending]=useState<boolean|null>(null)
 const [busy,setBusy]=useState(false)
 const [message,setMessage]=useState("")
 async function save(){
  if(pending===null||busy)return
  const client=createSupabaseBrowserClient()
  if(!client){setMessage("Conexão indisponível.");return}
  setBusy(true);setMessage("")
  try{
   const {data,error}=await client.rpc("compras_siscom_digitacao_registrar",{p_id:id,p_digitado:pending,p_esperado:version}).abortSignal(AbortSignal.timeout(8000))
   if(error||!Number.isSafeInteger(Number(data))||Number(data)<1){
    setMessage(error?.code==="40001"?"O pedido mudou. Atualize a tela antes de marcar.":"Não foi possível confirmar a marcação. Atualize a tela.")
    return
   }
   setPending(null);setMessage("Marcação salva.");router.refresh()
  }catch{setMessage("Não foi possível confirmar. Atualize a tela antes de tentar novamente.")}
  finally{setBusy(false)}
 }
 return <div className="mt-1 grid gap-1.5 text-xs">
  {pending===null?<div className="flex flex-wrap gap-1">
   {entered!==true&&<button type="button" onClick={()=>{setMessage("");setPending(true)}} className="min-h-9 rounded-md border px-2 text-left font-semibold text-primary">Marcar digitado</button>}
   {entered!==false&&<button type="button" onClick={()=>{setMessage("");setPending(false)}} className="min-h-9 rounded-md border px-2 text-left font-semibold text-primary">Marcar não digitado</button>}
  </div>:<>
   <p>Confirmar como {pending?"digitado":"não digitado"}?</p>
   <div className="flex flex-wrap gap-1">
    <button type="button" disabled={busy} className="min-h-9 rounded border px-2 font-semibold" onClick={()=>{setPending(null);setMessage("")}}>Voltar</button>
    <button type="button" disabled={busy} className="min-h-9 rounded border bg-primary px-2 font-semibold text-primary-foreground" onClick={()=>void save()}>{busy?"Salvando…":"Confirmar"}</button>
   </div>
  </>}
  {message&&<p role="status">{message}</p>}
 </div>
}
