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
