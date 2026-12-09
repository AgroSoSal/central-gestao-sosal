const timestamp=new Intl.DateTimeFormat("pt-BR",{
 dateStyle:"short",timeStyle:"short",timeZone:"America/Campo_Grande",
})
export type BuyerOtbFreshness={calculatedAt:string;isPrevious:boolean}

export function BuyerOtbFreshnessNotice({calculatedAt,isPrevious,withOrders=false}:BuyerOtbFreshness&{withOrders?:boolean}){
 return <p role="status" className={isPrevious?"mt-2 rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-sm":"mt-2 text-xs text-muted-foreground"}>
  <strong>{isPrevious?"Último cálculo válido da OTB: ":"OTB calculada em "}</strong>
  <time dateTime={calculatedAt}>{timestamp.format(new Date(calculatedAt))}</time> (Campo Grande).
  {isPrevious&&(withOrders
   ?" Os saldos combinam essa OTB anterior com os vencimentos consultados agora. Use como referência até a atualização."
   :" O cálculo está sendo atualizado; estes valores são de referência.")}
 </p>
}
