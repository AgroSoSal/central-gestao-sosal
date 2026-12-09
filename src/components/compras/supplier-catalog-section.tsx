"use client"
import {useEffect,useState} from "react"
import {LoaderCircle} from "lucide-react"
import {loadSupplierAnalysis} from "@/app/compras/novo-pedido/supplier-actions"
import type {PurchaseSupplier} from "@/domains/compras/domain/supplier-analysis"
import {SupplierPurchaseAnalysis} from "./supplier-purchase-analysis"
import type {AttendanceProduct} from "./atendimento-fornecedor"

export function SupplierCatalogSection({branch,supplier,addedCodes,onAdd}:{branch:string;supplier:PurchaseSupplier;addedCodes:readonly string[];onAdd:(p:AttendanceProduct)=>void}){
 const [response,setResponse]=useState<Awaited<ReturnType<typeof loadSupplierAnalysis>>>()
 const [retry,setRetry]=useState(0)
 useEffect(()=>{
  let active=true
  void loadSupplierAnalysis(branch,supplier.codigo).then(result=>{if(active)setResponse(result)},()=>{
   if(active)setResponse({state:"unavailable",reason:"Não foi possível concluir a consulta. Tente novamente."})
  })
  return()=>{active=false}
 },[branch,supplier.codigo,retry])
 const refresh=()=>{setResponse(undefined);setRetry(n=>n+1)}
 if(!response)return <section role="status" className="erp-surface flex items-center gap-2 rounded-2xl border p-5 text-sm">
  <LoaderCircle className="size-5 text-primary motion-safe:animate-spin" aria-hidden/> Consultando produtos de {supplier.nome}…
 </section>
 if(response.state==="unavailable")return <section className="erp-surface rounded-2xl border p-5">
  <h2 className="font-bold">Produtos de {supplier.nome}</h2>
  <p role="status" className="mt-2 text-sm text-muted-foreground">{response.reason}</p>
  <button type="button" className="mt-3 rounded-lg border px-3 py-1.5 text-sm font-semibold text-primary" onClick={refresh}>Tentar novamente</button>
 </section>
 return <>
  {response.notice&&<p role="status" className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-sm">{response.notice} Campos indisponíveis não significam zero.</p>}
  <SupplierPurchaseAnalysis key={branch+":"+supplier.codigo} rows={response.rows} supplierName={supplier.nome} complete={response.complete} addedCodes={addedCodes} onAdd={onAdd}/>
 </>
}
