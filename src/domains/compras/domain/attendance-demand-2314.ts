import { distributePurchase } from "./purchase-zacarini-237"
import { PURCHASE_BRANCHES, type BranchAllocationMetric } from "./purchase-branch-allocation"

export type AttendanceDemand2314 = { code:string; group:string; networkDaily:number; branchDaily:number; snapshotAt:string }

const nonnegative=(value:unknown):number|null=>{
  if ((typeof value!=="number"&&typeof value!=="string")||value==="") return null
  const n=Number(value)
  return Number.isFinite(n)&&n>=0?n:null
}

/** A falta da RPC ou da previsão não se transforma em demanda histórica nem zero. */
export function readAttendanceDemand2314(raw:unknown,error:unknown):AttendanceDemand2314[]{
  if(error||!Array.isArray(raw))return []
  const rows:AttendanceDemand2314[]=[], keys=new Set<string>()
  let snapshotAt=""
  for(const entry of raw){
    if(!entry||typeof entry.produto_codigo!=="string"||typeof entry.grupo_subgrupo!=="string"||
      typeof entry.data_fim!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(entry.data_fim))return []
    const networkDaily=nonnegative(entry.venda_dia_prevista_rede),branchDaily=nonnegative(entry.venda_dia_prevista_filial)
    const key=entry.produto_codigo+"|"+entry.grupo_subgrupo
    if(networkDaily===null||branchDaily===null||branchDaily>networkDaily+1e-8||keys.has(key)||
      (snapshotAt&&snapshotAt!==entry.data_fim))return []
    snapshotAt=entry.data_fim;keys.add(key)
    rows.push({code:entry.produto_codigo,group:entry.grupo_subgrupo,networkDaily,branchDaily,snapshotAt})
  }
  return rows
}

/** Atendimento Fornecedor!J/Y: cobertura com pedidos pendentes. Na filial,
 * calcula a cobertura local correspondente, não a cobertura consolidada da rede. */
export function coverageWithPending2314(stock:number|null,pending:number|null,daily:number|null,orderQuantity=0):number|null{
  if(stock===null||pending===null||daily===null||daily<=0||
    ![stock,pending,daily,orderQuantity].every(v=>Number.isFinite(v)&&v>=0))return null
  const days=(stock+pending+orderQuantity)/daily
  return Number.isFinite(days)?days:null
}

/** AW:BB usa a previsão diária da rede distribuída pela participação histórica.
 * AP:AU arredonda cumulativamente na ordem física do Excel. A saída é
 * remapeada para a ordem do ERP para preservar a associação a cada filial. */
const EXCEL_BRANCH_ORDER=["CG","BDS","PG","RIO","CX","AN"] as const
export function allocatePurchaseByBranch2314(input:{
  quantity:number;targetDde:number|null;networkDaily:number|null;rows:BranchAllocationMetric[]
}):number[]|null {
  const {quantity,targetDde,networkDaily,rows}=input
  if(!Number.isInteger(quantity)||quantity<1||quantity>100000000||targetDde===null||networkDaily===null||
    ![targetDde,networkDaily].every(v=>Number.isFinite(v)&&v>=0)||rows.length!==6)return null
  const indexed=new Map<string,BranchAllocationMetric>()
  for(const row of rows){
    if(!PURCHASE_BRANCHES.some(f=>f===row.filial)||indexed.has(row.filial)||
      [row.stock,row.pending,row.sales90d].some(n=>n===null||!Number.isFinite(n)||n<0))return null
    indexed.set(row.filial,row)
  }
  const totalSales=rows.reduce((sum,row)=>sum+row.sales90d!,0)
  if(!Number.isFinite(totalSales)||totalSales<=0)return null
  const weights=EXCEL_BRANCH_ORDER.map(branch=>{
    const row=indexed.get(branch)!
    return Math.max(0.0001*row.sales90d!,targetDde*networkDaily*row.sales90d!/totalSales-row.stock!-row.pending!)
  })
  if(weights.some(w=>!Number.isFinite(w)||w<0)||!weights.some(w=>w>0))return null
  const parts=distributePurchase(quantity,weights)
  return PURCHASE_BRANCHES.map(branch=>parts[EXCEL_BRANCH_ORDER.indexOf(branch)])
}
