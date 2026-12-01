import type {AttendanceCashPreview} from "./attendance-finance-2314"
import type {OtbAutomaticReference238} from "./otb-automatic-reference-238"
export type AttendanceLineBalance={line:number;month:string;released:number;recorded:number;excess:number;tiedSales:number;balance:number}
export type AttendanceOtbReference={state:"indisponivel";reason:string;authorizesPurchases:false}|{state:"referencia";baseDate:string;rows:AttendanceLineBalance[];complete:boolean;warnings:string[];cashPreview?:AttendanceCashPreview|null;authorizesPurchases:false}
/** OTB G/H/I, J/K/L, M/N/O; saldo da linha, não verba de 90%. MP apenas uma vez. */
export function attendanceOtbReference(source:OtbAutomaticReference238,baseDate:string):AttendanceOtbReference{
 const unavailable=(reason:string):AttendanceOtbReference=>({state:"indisponivel",reason,authorizesPurchases:false})
 if(source.state!=="referencia_parcial")return unavailable(source.reason)
 if(source.result.baseDate!==baseDate||source.result.months.length!==3)return unavailable("Data-base ou competências OTB divergentes.")
 const rows:AttendanceLineBalance[]=[]
 for(const month of source.result.months){
  const seen=new Set<number>()
  for(const l of month.lines){
   const line=Number(l.line.replace(/^Linha /,""))
   if(!Number.isInteger(line)||line<1||line>4||seen.has(line))return unavailable("Linhas OTB inconsistentes.")
   seen.add(line)
   const mp=month.materialBuyer?.line===l.line
   const released=l.released+(mp?month.mpReleased:0),recorded=l.recorded+(mp?month.mpRecorded:0),tiedSales=l.tiedSales+(mp?month.mpTiedSales:0),excess=l.excess
   const balance=released+tiedSales-recorded-excess
   if(![released,recorded,tiedSales,excess,balance].every(Number.isFinite))return unavailable("Saldo OTB inválido.")
   rows.push({line,month:month.month,released,recorded,tiedSales,excess,balance})
  }
  if(month.materialBuyer&&!seen.has(1)){
   const balance=month.mpReleased+month.mpTiedSales-month.mpRecorded
   if(![month.mpReleased,month.mpRecorded,month.mpTiedSales,balance].every(Number.isFinite))return unavailable("Saldo de MP inválido.")
   rows.push({line:1,month:month.month,released:month.mpReleased,recorded:month.mpRecorded,tiedSales:month.mpTiedSales,excess:0,balance})
  }
 }
 const complete=rows.length===12&&source.excludedSubgroups.length===0&&source.orderSummary.unmappedItems===0&&source.orderSummary.unmatchedSubgroups===0&&source.result.months.every(m=>m.mpNeed===0||!!m.materialBuyer)
 return {state:"referencia",baseDate,rows,complete,warnings:[...source.limitations,...(!complete?["Cobertura incompleta: saldo por linha é apenas parcial."]:[])],authorizesPurchases:false}
}
