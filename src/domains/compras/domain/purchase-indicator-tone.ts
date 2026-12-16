export const purchaseIndicatorTone={
 green:"border-emerald-300 bg-emerald-50 text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950 dark:text-emerald-200",
 yellow:"border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-200",
 red:"border-red-300 bg-red-50 text-red-900 dark:border-red-800 dark:bg-red-950 dark:text-red-200",
 neutral:"border-border bg-muted/40 text-foreground",
} as const
export type PurchaseIndicatorTone=keyof typeof purchaseIndicatorTone
type Signal={tone:PurchaseIndicatorTone;label:string}
const criticalDde=15
export function stockSignal(stock:number|null,dde:number|null):Signal{
 if(stock===null)return {tone:"neutral",label:"Não informado"}
 if(stock<=0)return {tone:"red",label:stock===0?"Zerado":"Saldo negativo"}
 if(dde!==null&&dde<=criticalDde)return {tone:"yellow",label:"Saldo baixo para o giro"}
 return {tone:"green",label:"Com saldo"}
}
export function ddeSignal(dde:number|null,target:number|null, sales:number|null=null):Signal{
 if(dde===null)return {tone:"neutral",label:sales===0?"Sem giro":"Sem cobertura calculada"}
 if(dde<=criticalDde)return {tone:"red",label:"Cobertura crítica"}
 if(target===null||target<=0)return {tone:"neutral",label:"Sem meta cadastrada"}
 return dde>=target?{tone:"green",label:"Na meta ou acima"}:{tone:"yellow",label:"Abaixo da meta"}
}
export function marginSignal(percent:number|null):PurchaseIndicatorTone{
 return percent===null?"neutral":percent<0?"red":percent===0?"yellow":"green"
}
export function abcSignal(curve:string):PurchaseIndicatorTone{
 return curve==="A"?"green":curve==="B"?"yellow":curve==="C"?"red":"neutral"
}
