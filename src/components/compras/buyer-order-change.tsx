"use client"

import {useState} from "react"
import {useRouter} from "next/navigation"
import {buyerOrderChanges} from "@/domains/compras/domain/buyer-order-change"
import type {WebOrderDetail} from "@/domains/compras/domain/web-order-detail"
import {createSupabaseBrowserClient} from "@/lib/supabase/client"

export function BuyerOrderChange({order,onChanged}:{order:WebOrderDetail;onChanged:(message:string)=>void}){
 const router=useRouter()
 const [mode,setMode]=useState<"view"|"edit"|"cancel">("view")
 const [lines,setLines]=useState(()=>order.itens.map((i,index)=>({index,qty:String(i.quantidade),price:String(i.preco),discount:String(i.desconto??0)})))
 const [notes,setNotes]=useState(order.observacoes??"")
 const [busy,setBusy]=useState(false)
 const [error,setError]=useState("")
 async function submit(action:"EDITAR"|"CANCELAR"){
  if(busy||!order.revisao_editavel)return
  const items=action==="EDITAR"?buyerOrderChanges(lines):null
  if(action==="EDITAR"&&!items){setError("Mantenha pelo menos um item e confira as quantidades, os preços e os descontos.");return}
  const client=createSupabaseBrowserClient()
  if(!client){setError("Conexão indisponível.");return}
  setBusy(true);setError("")
  try{
   const {data,error}=await client.rpc("compras_comprador_alterar_pendente",{p_id:order.protocolo,p_revisao:order.revisao_editavel,
    p_acao:action,p_itens:items,p_observacao:action==="EDITAR"?notes.trim():null}).abortSignal(AbortSignal.timeout(8000))
   if(error||!Number.isSafeInteger(Number(data))||Number(data)<1){
    setError(error?.code==="40001"?"O pedido mudou ou já foi decidido. Feche e reabra para conferir.":"Não foi possível confirmar a alteração. Reabra o pedido antes de tentar novamente.")
    return
   }
   router.refresh()
   onChanged(action==="EDITAR"?"Pedido atualizado. Continua aguardando revisão, com o mesmo número.":"Pedido cancelado e retirado da fila do Alex. O histórico foi preservado.")
  }catch{setError("Não foi possível confirmar a alteração. Reabra o pedido antes de tentar novamente.")}
  finally{setBusy(false)}
 }
 const button="min-h-10 rounded-md border px-3 text-sm font-semibold disabled:opacity-50"
 return <section className="my-3 grid gap-3 rounded-lg border p-3" aria-label="Alterações antes da aprovação">
  {mode==="view"?<div className="flex flex-wrap gap-2">
   <button type="button" className={button} onClick={()=>setMode("edit")}>Editar pedido</button>
   <button type="button" className={button+" text-red-800"} onClick={()=>setMode("cancel")}>Cancelar pedido</button>
  </div>:mode==="cancel"?<>
   <p className="text-sm">Retirar este pedido da fila do Alex? O número e o histórico ficam guardados.</p>
   <div className="flex flex-wrap gap-2"><button type="button" className={button} disabled={busy} onClick={()=>setMode("view")}>Voltar</button>
    <button type="button" className={button+" text-red-800"} disabled={busy} onClick={()=>void submit("CANCELAR")}>Confirmar cancelamento</button></div>
  </>:<form className="grid gap-3" onSubmit={e=>{e.preventDefault();void submit("EDITAR")}}>
    <p className="text-sm">Edite os itens e as observações. O pedido continua em revisão com o mesmo número. {order.filial==="REDE"&&"A quantidade da Rede não muda aqui, para preservar o rateio."}</p>
    {lines.map(line=><fieldset key={line.index} className="grid gap-2 rounded-md border p-2 sm:grid-cols-3">
     <legend className="px-1 text-xs font-bold">{order.itens[line.index].descricao??order.itens[line.index].codigo}</legend>
     {(["qty","price","discount"] as const).map(key=><label key={key} className="grid gap-1 text-xs">{{qty:"Quantidade",price:"Preço unitário",discount:"Desconto (%)"}[key]}
      <input type="number" required step={key==="qty"?"1":"0.0001"} min={key==="qty"?1:key==="price"?0.0001:0} max={key==="discount"?99.9999:1e8} value={line[key]} readOnly={busy||(key==="qty"&&order.filial==="REDE")} className="erp-field min-h-9 px-2"
       onChange={e=>setLines(old=>old.map(x=>x.index===line.index?{...x,[key]:e.target.value}:x))}/></label>)}
     {lines.length>1&&<button className="justify-self-start text-xs font-semibold text-red-800 underline" type="button" disabled={busy} onClick={()=>setLines(old=>old.filter(x=>x.index!==line.index))}>Remover item</button>}
    </fieldset>)}
    <label className="grid gap-1 text-xs">Observações<textarea className="erp-field p-2" maxLength={500} value={notes} disabled={busy} onChange={e=>setNotes(e.target.value)}/></label>
    <div className="flex flex-wrap gap-2"><button type="button" className={button} disabled={busy} onClick={()=>setMode("view")}>Voltar</button>
     <button type="submit" className={button} disabled={busy}>Salvar alterações</button></div>
  </form>}
  {error&&<p role="alert" className="text-sm text-red-800">{error}</p>}
 </section>
}
