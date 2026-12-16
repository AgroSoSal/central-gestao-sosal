"use client"

import {togglePurchaseDestination} from "@/domains/compras/domain/purchase-order-destination"

type Props={
 selection:readonly string[]
 branches:readonly {code:string;name:string}[]
 onApply:(selection:string[])=>boolean
 syncing?:boolean
 outOfDate?:boolean
}

export function NovoPedidoHeader({selection,branches,onApply,syncing=false,outOfDate=false}:Props){
 const explanation=selection.length>1?"Um pedido por filial. Adicione os itens de cada loja na aba da filial.":selection[0]==="REDE"?"Um pedido com rateio entre as lojas.":"Um pedido para "+(branches.find(b=>b.code===selection[0])?.name??selection[0])+"."
 return <header className="erp-surface shrink-0 rounded-lg border px-3 py-2">
  <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
   <h1 className="text-sm font-bold text-foreground">Novo pedido de compra</h1>
   <div role="group" aria-label="Filiais do pedido" className="flex min-w-0 flex-wrap gap-1">
    {branches.map(({code,name})=>{
     const selected=selection.includes(code)
     return <button key={code} type="button" disabled={syncing} aria-pressed={selected}
      className="min-h-8 rounded-md border border-border px-2 text-xs font-semibold text-muted-foreground hover:bg-muted aria-pressed:border-primary aria-pressed:bg-primary/10 aria-pressed:text-primary"
      onClick={()=>{const next=togglePurchaseDestination(selection,code);if(next.length)onApply(next);else if(outOfDate)onApply([code])}}>
      {code==="REDE"?"Rede com rateio":name}
     </button>
    })}
   </div>
   {outOfDate&&!syncing&&<button type="button" className="text-xs font-semibold text-primary underline" onClick={()=>onApply([...selection])}>Atualizar destino</button>}
  </div>
  <p role="status" className="mt-1 text-[11px] text-muted-foreground">{syncing?"Atualizando a consulta da filial…":outOfDate?"Consulta não atualizada. Atualize o destino.":explanation}</p>
 </header>
}
