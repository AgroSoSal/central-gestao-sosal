import {networkPriceDifference} from "@/domains/compras/domain/purchase-network-reference"

const percentage=new Intl.NumberFormat("pt-BR",{style:"percent",maximumFractionDigits:2})
export function PurchasePriceDifference({price,reference}:{price:unknown;reference:unknown}){
 const difference=networkPriceDifference(price,reference)
 if(difference===null)return null
 const abs=Math.abs(difference)
 const label=abs>0&&abs<0.01?"<0,01%":percentage.format(abs/100)
 const text=difference>0?"+"+label+" acima":difference<0?"−"+label+" abaixo":"0% · igual"
 return <span className={"block text-[11px] font-bold "+(difference>0?"text-red-800":difference<0?"text-emerald-800":"text-muted-foreground")} title="Comparação com a última compra unitária da rede">{text}</span>
}
