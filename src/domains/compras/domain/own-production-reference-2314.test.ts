import {describe,it,expect} from "vitest"
import {productionReferences2314,productionWeightWarning} from "./own-production-reference-2314"
describe("Produção Própria 2.3.14",()=>{
 it("60 códigos únicos; custo D5:D64 = kg × 200 / 1000",()=>{
 const refs=productionReferences2314()
 expect(refs).toHaveLength(60)
 expect(new Set(refs.map(r=>r.produto_cod)).size).toBe(60)
 expect(refs.every(r=>r.custo_extra_unidade===r.peso_kg*.2)).toBe(true)
 expect(refs.find(r=>r.produto_cod==="373")).toMatchObject({peso_kg:30,custo_extra_unidade:6,origem_peso:"C5"})
 expect(refs.find(r=>r.produto_cod==="2223")?.custo_extra_unidade).toBe(.2)
 expect(refs.find(r=>r.produto_cod==="20203108")?.custo_extra_unidade).toBe(1)
 })
 it("sinaliza SKU 5389/7767 sem mudar o peso manual da planilha",()=>{
 const refs=productionReferences2314()
 for(const id of ["5389","7767"]){const r=refs.find(r=>r.produto_cod===id)!;expect(r.peso_kg).toBe(30);expect(productionWeightWarning(r.descricao,r.peso_kg)).toContain("25 kg")}
 })
})
