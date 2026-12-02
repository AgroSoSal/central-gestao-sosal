import {describe,it,expect} from "vitest"
import {compareExpenseBudget} from "./expense-budget-comparison-238"
import type {ExpenseBudgetSnapshot238} from "./expense-budget-238"
const month="2027-01-01"
const ref=(item:string,valor:number|null,tipo="Projetado")=>({dados:{grupo:"Logística",item,tipo,valor}})
const snapshot=(itens:ExpenseBudgetSnapshot238["itens"]):ExpenseBudgetSnapshot238=>({source:"ORC_DADOS_REPLANEJADO_238",status:"manual_sem_homologacao",competencia:month,authorizesPurchases:false,grupos:[],itens})
const edit=(item:string,valor:number)=>({id:1,grupo:"Logística",item,valor,atualizado_em:"2026-12-01"})
describe("Orçamento integrado",()=>{
 it("substitui item identificado, preserva os demais e não soma cenários",()=>{
  const result=compareExpenseBudget([ref("FRETE",-100),ref("COMBUSTÍVEL",-200)],snapshot([edit("FRETE",-150)]),month)
  expect(result.rows.find(r=>r.grupo==="Logística")).toMatchObject({projetado:-300,realizado:null,replanejado_ref:null,base:-300,simulado:-350,variacao:-50,itens_alterados:1})
  expect(result.authorizesPurchases).toBe(false)
 })
 it("não presume zero, nem aceita item desconhecido ou duplicado",()=>{
  for(const edits of [[edit("NOVO",-50)],[edit("FRETE",-50),edit("FRETE",-100)]]){
   expect(compareExpenseBudget([ref("FRETE",-100)],snapshot(edits),month).rows.find(r=>r.grupo==="Logística")?.simulado).toBeNull()
  }
  expect(compareExpenseBudget([ref("FRETE",null)],snapshot([]),month).rows.find(r=>r.grupo==="Logística")?.simulado).toBeNull()
  expect(compareExpenseBudget([ref("FRETE",-100)],null,month).rows.find(r=>r.grupo==="Logística")?.simulado).toBeNull()
 })
 it("em 2026 compara com Replanejado sem sobrescrever Projetado ou Realizado",()=>{
  const r=compareExpenseBudget([ref("FRETE",-100),ref("FRETE",-80,"Realizado"),ref("FRETE",-90,"Replanejado")],snapshot([]),"2026-11-01").rows.find(r=>r.grupo==="Logística")
  expect(r).toMatchObject({projetado:-100,realizado:-80,replanejado_ref:-90,simulado:-90,variacao:0})
 })
})
