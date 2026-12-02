import {describe,it,expect} from "vitest"
import {boundedOtbQueries} from "./bounded-otb-queries"
describe("Consultas OTB com concorrência limitada",()=>{
 it("preserva a ordem, os resultados e limita o máximo a duas consultas",async()=>{
  let active=0,peak=0
  const values=await boundedOtbQueries(Array.from({length:19},(_,i)=>async()=>{
   active++;peak=Math.max(peak,active)
   await Promise.resolve()
   active--
   return i
  }))
  expect(values).toEqual(Array.from({length:19},(_,i)=>i))
  expect(peak).toBe(2)
 })
 it("propaga falhas sem disparar lotes posteriores",async()=>{
  let later=false
  await expect(boundedOtbQueries([async()=>1,async()=>{throw new Error("timeout")},async()=>{later=true;return 3}] as const)).rejects.toThrow("timeout")
  expect(later).toBe(false)
 })
})
