import {createHash} from "node:crypto"
import type {loadOtbSnapshot} from "./load-otb-snapshot"
import { buyerBudgetForMonth238 } from "@/domains/compras/domain/automatic-purchase-preview"
import { PURCHASE_BUYER_SHARE } from "@/domains/compras/domain/purchase-budget-policy"
import {attendanceOtbReference} from "@/domains/compras/domain/attendance-otb-reference"
import {attendanceCashPreview2314} from "@/domains/compras/domain/attendance-finance-2314"
type Snapshot=Awaited<ReturnType<typeof loadOtbSnapshot>>
export type CertificationCandidate={base:string;opening:number;floor:number;first:string;projection:{mes:string;pior_caixa_livre:number;limite_acumulado:number}[];caps:{mes:string;teto:number}[];lines:{linha:number;saldo:number}[];weeks:{data:string;limite:number}[];warnings:string[]}
const down=(x:number)=>Math.floor(Math.max(0,x)*100)/100
export function certificationCandidate(s:Snapshot):{candidate:CertificationCandidate|null;blockers:string[];digest:string|null}{
 const blockers:string[]=[]
 const ref=s.automaticReference,f=s.forecast
 if(s.ateste?.certificado!==true||s.ateste.data_base!==s.todayISO)blockers.push("Conferir saldos atuais das contas no Fluxo de Caixa.")
 if(ref.state!=="referencia_parcial"||f.state!=="simulado")return {candidate:null,blockers:[...blockers,ref.state==="indisponivel"?ref.reason:"Projeção 12M indisponível."],digest:null}
 const lines=attendanceOtbReference(ref,s.todayISO)
 if(lines.state!=="referencia"||!lines.complete)blockers.push("Cobertura da carteira e dos subgrupos incompleta: corrigir cadastros antes de autorizar.")
 const weekly=attendanceCashPreview2314(f,s.plannedSource,s.todayISO,ref.firstDueMonth??null)
 const opening=s.indicativeFinance.opening
 if(opening===null||!Number.isFinite(opening)||!weekly||!weekly.firstDueMonth||ref.cash.cumulativeLimits.length!==12||ref.freeCashReconciliation.freeCashForOtb.length!==12||!ref.existingOrderReserve||lines.state!=="referencia")return {candidate:null,blockers:[...blockers,"Calendário de caixa ou fonte de abertura incompleto."],digest:null}
 if(s.ateste?.certificado===true&&Math.round(Number(s.ateste.saldo_confirmado)*100)!==Math.round(opening*100))blockers.push("Abertura da projeção não coincide com o caixa atestado.")
 if(f.safetyFloor<1000000)blockers.push("Piso inferior à referência de R$ 1 milhão.")
 const projection=f.monthLabels.map((mes,i)=>({mes,pior_caixa_livre:Math.floor((ref.freeCashReconciliation.freeCashForOtb[i]-ref.existingOrderReserve!.cumulative[i])*100)/100,limite_acumulado:down(ref.cash.cumulativeLimits[i])}))
 const caps=ref.result.months.map(m=>({mes:m.month,teto:down(m.cashCap)}))
 const distribution=buyerBudgetForMonth238(ref.result.months[0])
 const normalized=[1,2,3,4].map(linha=>({linha,saldo:down(distribution.lines.find(x=>x.line==="Linha "+linha)?.buyer??0)}))
 if(distribution.lines.length!==4||distribution.protectedAboveCashCap||
  normalized.reduce((sum,line)=>sum+line.saldo,0)>down(caps[0].teto*PURCHASE_BUYER_SHARE)+0.0001){
  blockers.push("A verba de referência da planilha excede o teto certificável. Nenhuma reserva foi liberada.")
 }
 const weeks=weekly.limits.map(w=>({data:w.data,limite:down(Math.min(w.limite,projection.find(m=>m.mes===w.data.slice(0,7)+"-01")?.limite_acumulado??0))}))
 if(weeks.length!==26||weeks.some((w,i)=>i>0&&w.limite<weeks[i-1].limite))blockers.push("Calendário semanal inconsistente.")
 const first=weekly.firstDueMonth>s.todayISO?weekly.firstDueMonth:s.todayISO
 if(first>weekly.endDate)blockers.push("Primeiro vencimento fora das 26 semanas.")
 const candidate={base:s.todayISO,opening:Math.round(opening*100)/100,floor:Math.round(f.safetyFloor*100)/100,first,projection,caps,lines:normalized,weeks,warnings:[...f.warnings,...ref.limitations,...s.indicativeFinance.extensions.map(e=>"Extensão sazonal "+e.target+" a partir de "+e.source), "Verba do comprador limitada a 90% do teto e ao saldo da linha; sem liberação automática da reserva da diretoria."]}
 if([...projection.flatMap(r=>[r.pior_caixa_livre,r.limite_acumulado]),...caps.map(r=>r.teto),...normalized.map(r=>r.saldo),...weeks.map(r=>r.limite),candidate.opening,candidate.floor].some(v=>!Number.isFinite(v)||Math.abs(v)>1e12))return {candidate:null,blockers:[...blockers,"Valor financeiro fora dos limites."],digest:null}
 return {candidate,blockers,digest:createHash("sha256").update(JSON.stringify(candidate)).digest("hex")}
}
