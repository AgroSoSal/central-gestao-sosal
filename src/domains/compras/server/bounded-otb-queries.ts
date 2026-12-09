/** Evita disparar 19 consultas de planejamento simultâneas no mesmo acesso.
 * Preserva a ordem e os tipos das respostas. Rejeições reais não viram dados vazios.
 */
export async function boundedOtbQueries<T extends readonly (()=>PromiseLike<unknown>)[]>(queries:T,batchSize:2|3=2):Promise<{[K in keyof T]:Awaited<ReturnType<T[K]>>}>{
 const results:unknown[]=[]
 for(let i=0;i<queries.length;i+=batchSize){
  const batch=await Promise.all(queries.slice(i,i+batchSize).map(query=>query()))
  results.push(...batch)
 }
 return results as {[K in keyof T]:Awaited<ReturnType<T[K]>>}
}

/** No painel gerencial, preencher cada vaga assim que abre, sem aumentar o teto. */
export async function prioritizedOtbQueries<T extends readonly (()=>PromiseLike<unknown>)[]>(
 queries:T, limit:2|3, priority:readonly number[], signal?:AbortSignal,
 onRead?:(index:number,state:"start"|"finish")=>void,
):Promise<{[K in keyof T]:Awaited<ReturnType<T[K]>>}>{
 const order=[...new Set([...priority,...queries.map((_,index)=>index)])]
 const result:unknown[]=new Array(queries.length)
 let next=0
 let stopped=false
 const worker=async()=>{
  try{
   while(!stopped&&next<order.length){
    signal?.throwIfAborted()
    const index=order[next++]
    onRead?.(index,"start")
    try{result[index]=await queries[index]()}finally{onRead?.(index,"finish")}
   }
  }catch(error){
   stopped=true
   throw error
  }
 }
 await Promise.all(Array.from({length:Math.min(limit,queries.length)},worker))
 signal?.throwIfAborted()
 return result as {[K in keyof T]:Awaited<ReturnType<T[K]>>}
}
