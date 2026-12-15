"use client"

import { useState } from "react"
import { PurchaseQueryForm } from "@/components/compras/purchase-loading"

type Props = {
  branch: string
  hasBatch?: boolean
  branches: readonly { code: string; name: string }[]
}

export function NovoPedidoHeader({ branch, branches, hasBatch=false }: Props) {
  const [selected, setSelected] = useState(branch)
  return (
    <header className="erp-surface flex shrink-0 flex-wrap items-center justify-between gap-x-4 gap-y-1 rounded-lg border px-3 py-2">
      <div>
        <h1 className="text-base font-bold tracking-tight text-foreground">Novo pedido de compra</h1>
        <p className="text-xs text-muted-foreground">Rascunho ou envio para revisão. O lançamento no SISCOM continua separado.</p>
        <p id="novo-pedido-filial-aviso" className="text-[11px] text-muted-foreground">
          A troca de filial reinicia a montagem. Salve um rascunho antes de trocar.
        </p>
      </div>
      <PurchaseQueryForm action="/compras/novo-pedido" className="flex flex-wrap items-end gap-2">
        <label className="text-xs font-semibold">
          {hasBatch?"Filial do pedido individual":"Filial do pedido"}
          <select name="filial" value={selected} onChange={(event) => setSelected(event.target.value)} aria-describedby="novo-pedido-filial-aviso"
            className="erp-field mt-0.5 block !h-8 w-full rounded-md px-2 sm:min-w-40">
            {branches.map(({ code, name }) => <option key={code} value={code}>{name}</option>)}
          </select>
        </label>
        <button type="submit" disabled={selected === branch} className="min-h-8 rounded-md border border-primary px-3 text-xs font-semibold text-primary hover:bg-primary/5 disabled:border-border disabled:text-muted-foreground disabled:hover:bg-transparent">
          Aplicar filial
        </button>
      </PurchaseQueryForm>

    </header>
  )
}
