import {addPlanMonths} from "./otb-monthly-plan"

const monthPattern=/^20\d{2}-(0[1-9]|1[0-2])-01$/
const validMoney=(v:unknown):number|null=>{
 if(typeof v!=="number"&&(typeof v!=="string"||!v.trim()))return null
 const n=Number(v);return Number.isFinite(n)&&Math.abs(n)<=1e12?n:null
}
type FinanceRef={tipo:string;data_ref:string;dados:Record<string,unknown>}
export type FinanceCoverageRow={month:string;interest:number|null;amortization:number|null;funding:number|null;debtNet:number|null;investments:number|null;financialExpense:number|null}
export function financeReferenceHorizon(data:unknown,start:string):FinanceCoverageRow[]{
 if(!monthPattern.test(start))return []
 const rows=Array.isArray(data)?data.filter((v):v is FinanceRef=>!!v&&typeof v==="object"&&typeof v.tipo==="string"&&typeof v.data_ref==="string"&&!!v.dados&&typeof v.dados==="object"):[]
 const rowFor=(month:string,type:string)=>{
  const found=rows.filter(r=>r.tipo===type&&r.data_ref===month)
  return found.length===1&&found[0].dados.mes===month?found[0].dados:null
 }
 return Array.from({length:12},(_,i)=>{
  const month=addPlanMonths(start,i)
  const d=month.startsWith("2026-")?rowFor(month,"dividas_2026"):null
  const b=month.startsWith("2027-")?rowFor(month,"orcamento_2027"):null
  const interest=validMoney(d?.juros),amortization=validMoney(d?.amortizacao),funding=validMoney(d?.captacoes),debtNet=validMoney(d?.fluxo),service=validMoney(d?.servico)
  const valid=interest!==null&&amortization!==null&&funding!==null&&debtNet!==null&&service!==null&&interest<=0&&amortization<=0&&funding>=0&&Math.abs(interest+amortization-service)<=.02&&Math.abs(service+funding-debtNet)<=.02
  const investments=validMoney(b?.investimentos),financialExpense=validMoney(b?.financeiras)
  return {month,interest:valid?interest:null,amortization:valid?amortization:null,funding:valid?funding:null,debtNet:valid?debtNet:null,investments:investments!==null&&investments<=0?investments:null,financialExpense:financialExpense!==null&&financialExpense<=0?financialExpense:null}
 })
}
export type AccountEvidence={referencia_tecnica:string;numero_conta:string;data_ultimo_saldo:string|null;data_importacao_local:string|null;situacao_carga:string|null;saldo_informado_siscom?:number|string|null;conciliado_com_banco?:boolean}
const dateValid=(v:unknown):v is string=>typeof v==="string"&&/^20\d{2}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v
export function auditBankCoverage(accounts:readonly AccountEvidence[],today:string,expected:number){
 const validDate=dateValid(today)
 const duplicates=new Set(accounts.filter((a,i)=>accounts.findIndex(b=>b.referencia_tecnica===a.referencia_tecnica)!==i).map(a=>a.referencia_tecnica))
 const rows=accounts.map(a=>{
  const saldo=validMoney(a.saldo_informado_siscom)
  const known=validDate&&!!a.referencia_tecnica&&!duplicates.has(a.referencia_tecnica)&&saldo!==null&&dateValid(a.data_ultimo_saldo)&&a.data_ultimo_saldo<=today
  const currentLoad=dateValid(a.data_importacao_local)&&a.data_importacao_local===today
  const confirmed=a.situacao_carga==="REENVIO_IDENTICO_CONFIRMADO"
  const validLoad=known&&((currentLoad&&["CARGA_HOJE","CARGA_HOJE_SEM_MOVIMENTO_NA_DATA"].includes(a.situacao_carga??""))||confirmed)
  const reconciled=known&&a.conciliado_com_banco===true
  const status=!known?"saldo_ausente":!validLoad?"atualizar_arquivo":!reconciled?"conciliar":"conferir_homologacao"
  return {...a,saldo,known,validLoad,reconciled,status}
 })
 return {rows,completeInventory:Number.isSafeInteger(expected)&&expected>0&&rows.length===expected&&duplicates.size===0&&rows.every(r=>r.known),identified:rows.filter(r=>r.known).length,currentEvidence:rows.filter(r=>r.validLoad).length,reconciled:rows.filter(r=>r.reconciled).length,authorizesPurchases:false as const}
}
