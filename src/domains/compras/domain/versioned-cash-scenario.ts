import type {CashForecastResult} from "./zacarini-cash-forecast"
export type CashPremiseVersion={id:number;competencia_inicio:string;saldo_inicial_caixa:number|string;colchao_caixa:number|string;observacao:string;criado_em:string}
export type VersionedCashScenario={state:"indisponivel";reason:string}|{state:"simulado";version:CashPremiseVersion;opening:number;floor:number;delta:number;minimum13:number;minimumWorst12:number;rows:{month:string;normal:number;worst:number;withoutPurchases:number|null}[];authorizesPurchases:false}
function money(value:unknown,negative:boolean):number|null{
 if((typeof value!=="number"&&typeof value!=="string")||String(value).trim()==="")return null
 const n=Number(value)
 return Number.isFinite(n)&&Math.abs(n)<=1e12&&(negative||n>=0)?n:null
}
/** Sensibilidade independente: o motor existente não usa o piso para gerar
 * obrigações. Trocar o caixa inicial desloca todos os saldos pela diferença.
 * Não substitui a abertura bancária, não aprova nem persiste a projeção. */
export function versionedCashScenario(raw:unknown,forecast:CashForecastResult,month:string):VersionedCashScenario{
 if(!Array.isArray(raw)||!raw.length)return {state:"indisponivel",reason:"Nenhuma versão financeira registrada para esta competência."}
 const version=raw[0] as CashPremiseVersion
 if(!version||version.competencia_inicio!==month||!Number.isSafeInteger(Number(version.id)))return {state:"indisponivel",reason:"Versão financeira inválida."}
 const opening=money(version.saldo_inicial_caixa,true),floor=money(version.colchao_caixa,false)
 if(opening===null||floor===null)return {state:"indisponivel",reason:"Saldo ou reserva da versão inválidos."}
 if(forecast.state!=="simulado")return {state:"indisponivel",reason:forecast.reasons.join(" ")}
 const original=forecast.monthlyLedger?.noventa?.[0]?.saldoInicial
 if(typeof original!=="number"||!Number.isFinite(original)||forecast.monthLabels?.length!==12||forecast.monthly?.noventa?.length!==12||forecast.monthlyWorst?.length!==12||forecast.weekly?.noventa?.withPurchases?.length!==26)return {state:"indisponivel",reason:"Motor financeiro sem série completa."}
 const delta=opening-original
 const values=[...forecast.monthly.noventa,...forecast.monthlyWorst,...forecast.weekly.noventa.withPurchases]
 if(values.some(v=>!Number.isFinite(v)))return {state:"indisponivel",reason:"Série financeira inconsistente."}
 return {state:"simulado",version,opening,floor,delta,minimum13:Math.min(...forecast.weekly.noventa.withPurchases.slice(0,13))+delta,minimumWorst12:Math.min(...forecast.monthlyWorst)+delta,rows:forecast.monthLabels.map((month,i)=>({month,normal:forecast.monthly.noventa[i]+delta,worst:forecast.monthlyWorst[i]+delta,withoutPurchases:null})),authorizesPurchases:false}
}
