import {LoaderCircle} from "lucide-react"

export function PurchasePageLoading({label="Carregando módulo de Compras…"}:{label?:string}) {
 return <div role="status" className="grid min-h-[45vh] place-items-center px-4">
  <div className="erp-surface flex max-w-md items-center gap-3 rounded-xl border px-5 py-4 text-sm font-medium text-foreground shadow-sm">
   <LoaderCircle className="size-6 shrink-0 text-primary motion-safe:animate-spin" aria-hidden/>
   {label}
  </div>
 </div>
}
