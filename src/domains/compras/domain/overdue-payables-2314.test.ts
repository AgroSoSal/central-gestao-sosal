import {describe,it,expect} from "vitest"
import {readOverduePayables2314} from "./overdue-payables-2314"
const base="2026-12-01",load="2026-12-01T13:27:12.730828Z"
const row={data_base:base,ultima_importacao:load,titulos_vencidos:323,valor_vencido:"3300848.10",titulos_invalidos:0}
describe("contas a pagar vencidas 2.3.14",()=>{
 it("aceita somente a mesma carga usada pela agenda futura",()=>{expect(readOverduePayables2314([row],null,base,load)).toMatchObject({count:323,amount:3300848.10})})
 it("não presume zero se carga, valor ou data forem inválidos",()=>{
 expect(readOverduePayables2314([row],null,base,"2026-11-30T13:00:00Z")).toBeNull()
 expect(readOverduePayables2314([{...row,titulos_invalidos:1}],null,base,load)).toBeNull()
 expect(readOverduePayables2314([{...row,valor_vencido:null}],null,base,load)).toBeNull()
 expect(readOverduePayables2314([],null,base,load)).toBeNull()
 })
})
