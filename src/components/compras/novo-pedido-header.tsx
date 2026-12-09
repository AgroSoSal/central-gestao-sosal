"use client"

import { useState } from "react"
import { PurchaseQueryForm } from "@/components/compras/purchase-loading"

type Props = {
  branch: string
  branches: readonly { code: string; name: string }[]
}

export function NovoPedidoHeader({ branch, branches }: Props) {
  const [selected, setSelected] = useState(branch)
  return (
    <header className="erp-surface rounded-3xl border border-border p-5 sm:p-6">
      <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">Novo pedido de compra</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        Monte o pedido de mercadorias e grave o rascunho ou pedido interno. O lançamento no SISCOM continua separado.
      </p>
      <PurchaseQueryForm action="/compras/novo-pedido" className="mt-5 flex flex-wrap items-end gap-3">
        <label className="basis-full text-sm font-semibold sm:basis-auto">
          Filial do pedido
          <select name="filial" value={selected} onChange={(event) => setSelected(event.target.value)} aria-describedby="novo-pedido-filial-aviso"
            className="erp-field mt-2 block min-h-11 w-full rounded-xl px-3 sm:min-w-56">
            {branches.map(({ code, name }) => <option key={code} value={code}>{name}</option>)}
          </select>
        </label>
        <button type="submit" disabled={selected === branch} className="min-h-11 rounded-xl border border-primary px-4 text-sm font-semibold text-primary hover:bg-primary/5 disabled:border-border disabled:text-muted-foreground disabled:hover:bg-transparent">
          Aplicar filial
        </button>
      </PurchaseQueryForm>
      <p id="novo-pedido-filial-aviso" className="mt-2 text-xs text-muted-foreground">
        A troca de filial reinicia a montagem. Salve um rascunho antes de trocar.
      </p>
    </header>
  )
}
