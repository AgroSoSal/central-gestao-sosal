"use client"

import {useState} from "react"
import {useRouter} from "next/navigation"
import {completeBuyerOrderLines} from "@/domains/compras/domain/buyer-order-change"
import type {WebOrderDetail} from "@/domains/compras/domain/web-order-detail"
import {createSupabaseBrowserClient} from "@/lib/supabase/client"
import {readSupplierSalesperson} from "@/domains/compras/domain/purchase-supplier-salesperson"
import {purchaseCostCenters,purchaseNeedsCostCenter} from "@/domains/compras/domain/purchase-cost-centers"
import {STORED_PURCHASE_ORDER_PURPOSES} from "@/domains/compras/domain/purchase-order-purpose"
import {declaredCostLabels,parseDeclaredCosts,restoreDeclaredCosts,type DeclaredCostInput} from "@/domains/compras/domain/purchase-declared-costs"
import {purchaseOrderInstallmentSummary} from "@/domains/compras/domain/purchase-payment-forecast"
import {purchaseCatalogBranch} from "@/domains/compras/domain/purchase-order-destination"
import type {PurchaseSupplier} from "@/domains/compras/domain/supplier-analysis"
import {SupplierPicker} from "./supplier-picker"
import {PurchaseCatalogAutocomplete} from "./purchase-catalog-autocomplete"

export function BuyerOrderChange({order,onChanged}:{order:WebOrderDetail;onChanged:(message:string)=>void}){
 const router=useRouter()
 const [mode,setMode]=useState<"view"|"edit"|"cancel">("view")
 const [lines,setLines]=useState(()=>order.itens.map(i=>({codigo:i.codigo,descricao:i.descricao,qty:String(i.quantidade),price:String(i.preco),discount:String(i.desconto??0)})))
 const [notes,setNotes]=useState(order.observacoes??"")
 const [supplier,setSupplier]=useState<PurchaseSupplier|null>(()=>order.codigo_fornecedor&&order.fornecedor?{codigo:order.codigo_fornecedor,nome:order.fornecedor,cnpj:order.cnpj,cidade:order.cidade,uf:order.uf}:null)
 const [supplierText,setSupplierText]=useState(order.fornecedor??"")
 const [header,setHeader]=useState({seller:order.vendedor_fornecedor??"",purpose:order.finalidade??"Estoque",center:order.centro_custo??"",tied:order.venda_casada===true,terms:order.pagamento??"",freight:order.frete==="FOB"?"FOB":"CIF",carrier:order.transportadora??"",arrival:order.entrega?.slice(0,10)??"",fiscal:order.fiscal??""})
 const [costs,setCosts]=useState(()=>restoreDeclaredCosts({custos_informados_centavos:order.custos_informados}))
 const [busy,setBusy]=useState(false)
 const [error,setError]=useState("")
 const editHeader=<K extends keyof typeof header>(key:K,value:(typeof header)[K])=>setHeader(old=>({...old,[key]:value}))
 async function submit(action:"EDITAR"|"CANCELAR"){
  if(busy||!order.revisao_editavel)return
  const items=action==="EDITAR"?completeBuyerOrderLines(lines):null
  let packet:Record<string,unknown>|null=null
  if(action==="EDITAR"){
   if(!items){setError("Mantenha pelo menos um item e confira quantidades, preços e descontos.");return}
   if(!supplier){setError("Escolha o fornecedor no cadastro.");return}
   const seller=readSupplierSalesperson(header.seller)
   if(!seller){setError("Informe o vendedor do fornecedor.");return}
   if(purchaseNeedsCostCenter(header.purpose)&&!header.center){setError("Selecione o centro de custo.");return}
   const schedule=purchaseOrderInstallmentSummary(header.terms)
   if(!schedule||schedule.needsSchedule||!/^\d{4}-\d{2}-\d{2}$/.test(header.arrival)){setError("Confira a condição de pagamento e a data prevista.");return}
   const declared=parseDeclaredCosts(costs)
   if(!declared.ok){setError("Confira "+declaredCostLabels[declared.field]+".");return}
   packet={fornecedor_codigo:supplier.codigo,vendedor_fornecedor:seller,finalidade:header.purpose,centro_custo:header.center,
    venda_casada:header.tied,condicao_pagamento:header.terms.trim(),frete:header.freight,transportadora:header.carrier.trim(),
    chegada_prevista:header.arrival,informacoes_fiscais:header.fiscal.trim(),custos_informados_centavos:declared.costs,
    parcelas:String(schedule.count),primeira:schedule.firstDays===null?"":String(schedule.firstDays),
    intervalo:schedule.intervalDays===null?"":String(schedule.intervalDays)}
  }
  const client=createSupabaseBrowserClient()
  if(!client){setError("Conexão indisponível.");return}
  setBusy(true);setError("")
  try{
   const {data,error}=await client.rpc("compras_comprador_alterar_pendente",{p_id:order.protocolo,p_revisao:order.revisao_editavel,
    p_acao:action,p_itens:items,p_observacao:action==="EDITAR"?notes.trim():null,...(packet?{p_cabecalho:packet}:{})}).abortSignal(AbortSignal.timeout(8000))
   if(error||!Number.isSafeInteger(Number(data))||Number(data)<1){
    setError(error?.code==="40001"?"O pedido mudou ou já foi decidido. Feche e reabra para conferir.":error?.code==="22023"&&error.message?error.message:"Não foi possível confirmar a alteração. Reabra o pedido antes de tentar novamente.")
    return
   }
   router.refresh()
   onChanged(action==="EDITAR"?"Pedido atualizado. Continua aguardando revisão, com o mesmo número.":"Pedido cancelado e retirado da fila do Alex. O histórico foi preservado.")
  }catch{setError("Não foi possível confirmar a alteração. Reabra o pedido antes de tentar novamente.")}
  finally{setBusy(false)}
 }
 const button="min-h-10 rounded-md border px-3 text-sm font-semibold disabled:opacity-50"
 const field="erp-field min-h-9 w-full px-2"
 const label="grid gap-1 text-xs"
 return <section className="my-3 grid gap-3 rounded-lg border p-3" aria-label="Alterações antes da aprovação">
  {mode==="view"?<div className="flex flex-wrap gap-2">
   <button type="button" className={button} onClick={()=>setMode("edit")}>Editar pedido</button>
   <button type="button" className={button+" text-red-800"} onClick={()=>setMode("cancel")}>Cancelar pedido</button>
  </div>:mode==="cancel"?<>
   <p className="text-sm">Retirar este pedido da fila do Alex? O número e o histórico ficam guardados.</p>
   <div className="flex flex-wrap gap-2"><button type="button" className={button} disabled={busy} onClick={()=>setMode("view")}>Voltar</button>
    <button type="button" className={button+" text-red-800"} disabled={busy} onClick={()=>void submit("CANCELAR")}>Confirmar cancelamento</button></div>
  </>:<form className="grid gap-3" onSubmit={e=>{e.preventDefault();void submit("EDITAR")}}>
    <p className="text-sm">Edite os dados do pedido enquanto ele está em revisão. Número, filial, comprador e endereço oficial da filial permanecem os mesmos. CNPJ e cidade vêm do fornecedor selecionado.</p>
    <fieldset disabled={busy} className="grid gap-2 rounded-md border p-2 sm:grid-cols-2">
     <legend className="px-1 text-xs font-bold">Dados comerciais e entrega</legend>
     <SupplierPicker branch={order.filial} label="Fornecedor" value={supplierText} selected={supplier} className={field+" mt-1"}
      onChange={(value,row)=>{setSupplierText(value);if(row?.codigo!==supplier?.codigo)editHeader("seller","");setSupplier(row)}}/>
     <label className={label}>Vendedor do fornecedor<input className={field} required maxLength={120} value={header.seller} onChange={e=>editHeader("seller",e.target.value)}/></label>
     <label className={label}>Finalidade<select className={field} value={header.purpose} onChange={e=>editHeader("purpose",e.target.value)}>{STORED_PURCHASE_ORDER_PURPOSES.map(p=><option key={p}>{p}</option>)}</select></label>
     <label className={label}>Centro de custo<select className={field} required={purchaseNeedsCostCenter(header.purpose)} value={header.center} onChange={e=>editHeader("center",e.target.value)}><option value="">Selecione</option>{purchaseCostCenters.map(c=><option key={c}>{c}</option>)}</select></label>
     <label className={label}>Venda casada<select className={field} value={header.tied?"sim":"nao"} onChange={e=>editHeader("tied",e.target.value==="sim")}><option value="nao">Não</option><option value="sim">Sim</option></select></label>
     <label className={label}>Condição de pagamento<input className={field} required maxLength={120} value={header.terms} onChange={e=>editHeader("terms",e.target.value)}/></label>
     <label className={label}>Modalidade de frete<select className={field} value={header.freight} onChange={e=>editHeader("freight",e.target.value)}><option>CIF</option><option>FOB</option></select></label>
     <label className={label}>Transportadora<input className={field} maxLength={150} value={header.carrier} onChange={e=>editHeader("carrier",e.target.value)}/></label>
     <label className={label}>Entrega prevista<input type="date" className={field} required value={header.arrival} onChange={e=>editHeader("arrival",e.target.value)}/></label>
     {(Object.keys(declaredCostLabels) as (keyof DeclaredCostInput)[]).map(key=><label className={label} key={key}>{declaredCostLabels[key]}<input className={field} inputMode="decimal" maxLength={20} value={costs[key]} onChange={e=>setCosts(old=>({...old,[key]:e.target.value}))}/></label>)}
     <label className={label+" sm:col-span-2"}>Informações fiscais<textarea className="erp-field p-2" maxLength={2000} value={header.fiscal} onChange={e=>editHeader("fiscal",e.target.value)}/></label>
    </fieldset>
    {order.filial!=="REDE"&&<fieldset disabled={busy||lines.length>=40} className="min-w-0">
     <legend className="text-sm font-semibold">Adicionar produto ou serviço</legend>
     <PurchaseCatalogAutocomplete buyerMode branch={purchaseCatalogBranch(order.filial)} addedCodes={lines.map(l=>l.codigo)} onAdd={p=>setLines(old=>old.length<40&&!old.some(line=>line.codigo===p.produto_cod)?[...old,{codigo:p.produto_cod,descricao:p.descricao,qty:"1",price:String(p.ultimo_custo??""),discount:"0"}]:old)}/>
    </fieldset>}
    {order.filial==="REDE"&&<p className="text-xs text-muted-foreground">Em pedidos da Rede, os itens existentes e suas quantidades são mantidos para preservar o rateio.</p>}
    {lines.map(line=><fieldset key={line.codigo} className="grid gap-2 rounded-md border p-2 sm:grid-cols-3">
     <legend className="px-1 text-xs font-bold">{line.descricao??line.codigo}</legend>
     {(["qty","price","discount"] as const).map(key=><label key={key} className={label}>{{qty:"Quantidade",price:"Preço unitário",discount:"Desconto (%)"}[key]}
      <input type="number" required step={key==="qty"?"1":"0.0001"} min={key==="qty"?1:key==="price"?0.0001:0} max={key==="discount"?99.9999:1e8} value={line[key]} readOnly={busy||(key==="qty"&&order.filial==="REDE")} className={field}
       onChange={e=>setLines(old=>old.map(x=>x.codigo===line.codigo?{...x,[key]:e.target.value}:x))}/></label>)}
     {lines.length>1&&order.filial!=="REDE"&&<button className="justify-self-start text-xs font-semibold text-red-800 underline" type="button" disabled={busy} onClick={()=>setLines(old=>old.filter(x=>x.codigo!==line.codigo))}>Remover item</button>}
    </fieldset>)}
    <label className={label}>Observações<textarea className="erp-field p-2" maxLength={500} value={notes} disabled={busy} onChange={e=>setNotes(e.target.value)}/></label>
    <div className="flex flex-wrap gap-2"><button type="button" className={button} disabled={busy} onClick={()=>setMode("view")}>Voltar</button>
     <button type="submit" className={button} disabled={busy}>Salvar alterações</button></div>
  </form>}
  {error&&<p role="alert" className="text-sm text-red-800">{error}</p>}
 </section>
}
