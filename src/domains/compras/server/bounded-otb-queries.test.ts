import {describe,it,expect,vi} from "vitest"
import {boundedOtbQueries,prioritizedOtbQueries} from "./bounded-otb-queries"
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

describe("fila contínua do painel gerencial",()=>{
 it("encaixa a próxima consulta ao liberar um lugar e mantém a ordem",async()=>{
  const started:number[]=[]
  let finishSlow!:()=>void
  const slow=new Promise<void>(resolve=>{finishSlow=resolve})
  const result=prioritizedOtbQueries([
   async()=>{started.push(0);await slow;return "lenta"},
   async()=>{started.push(1);return 2},
   async()=>{started.push(2);return 3},
   async()=>{started.push(3);return 4},
  ] as const,2,[0,3])
  await new Promise(resolve=>setTimeout(resolve,0))
  expect(started).toEqual([0,3,1,2])
  finishSlow()
  await expect(result).resolves.toEqual(["lenta",2,3,4])
 })
 it("não inicia trabalhos restantes depois do cancelamento",async()=>{
  const controller=new AbortController()
  const started:number[]=[]
  await expect(prioritizedOtbQueries([
   async()=>{started.push(0);controller.abort(new Error("prazo"));return 0},
   async()=>{started.push(1);return 1},
   async()=>{started.push(2);return 2},
  ] as const,2,[],controller.signal)).rejects.toThrow("prazo")
  expect(started).toEqual([0])
 })
 it("encurta a espera simulada sem elevar a concorrência",async()=>{
  vi.useFakeTimers()
  try{
   // Durações representativas arredondadas dos registros, não medição de produção.
   const durations=[1800,3300,100,100,3800,1500,700,300,300,1200,200,700,300,300,2200,1600,1500]
   const jobs=durations.map((ms,i)=>()=>new Promise<number>(resolve=>setTimeout(()=>resolve(i),ms)))
   const t0=Date.now()
   const old=boundedOtbQueries(jobs,3)
   await vi.runAllTimersAsync(); const expected=await old, before=Date.now()-t0
   const t1=Date.now(), better=prioritizedOtbQueries(jobs,3,[4,1,14,0,15,5,16,9,11,6])
   await vi.runAllTimersAsync()
   expect(await better).toEqual(expected)
   expect(Date.now()-t1).toBeLessThan(before*.8)
  }finally{vi.useRealTimers()}
 })
})
