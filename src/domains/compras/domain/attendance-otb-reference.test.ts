import {describe,it,expect} from "vitest"
import {attendanceOtbReference} from "./attendance-otb-reference"
import type {OtbAutomaticReference238} from "./otb-automatic-reference-238"
const source={state:"referencia_parcial",result:{baseDate:"2026-12-01",months:["2027-01-01","2027-02-01","2027-03-01"].map(month=>({month,lines:[1,2,3,4].map(i=>({line:"Linha "+i,released:100,recorded:20,excess:30,tiedSales:5})),mpNeed:60,mpReleased:50,mpRecorded:10,mpTiedSales:2,materialBuyer:{line:"Linha 1"}}))},excludedSubgroups:[],orderSummary:{unmappedItems:0,unmatchedSubgroups:0},limitations:[]} as unknown as OtbAutomaticReference238
describe("Atendimento 2.3.14",()=>{
 it("reproduz G-H-excesso e soma MP apenas uma vez",()=>{
 const r=attendanceOtbReference(source,"2026-12-01")
 expect(r.state).toBe("referencia")
 if(r.state!=="referencia")return
 expect(r.complete).toBe(true)
 expect(r.authorizesPurchases).toBe(false)
 expect(r.rows[0]).toMatchObject({released:150,recorded:30,tiedSales:7,excess:30,balance:97})
 expect(r.rows[1].balance).toBe(55)
 })
 it("bloqueia fonte ausente ou data divergente",()=>{
 expect(attendanceOtbReference({state:"indisponivel",reason:"Sem projeção",authorizesPurchases:false},"2026-12-01").state).toBe("indisponivel")
 expect(attendanceOtbReference(source,"2026-12-02").state).toBe("indisponivel")
 })
})
