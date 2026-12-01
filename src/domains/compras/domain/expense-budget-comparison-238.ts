import {EXPENSE_BUDGET_GROUPS_238, type ExpenseBudgetSnapshot238,type ExpenseBudgetGroup238} from "./expense-budget-238"

type RefItem={grupo:ExpenseBudgetGroup238;item:string;tipo:"Projetado"|"Realizado"|"Replanejado";valor:number|null}
const money=(v:unknown):number|null=>{
 if(typeof v!=="number"&&(typeof v!=="string"||!v.trim()))return null
 const n=Number(v)
 return Number.isFinite(n)&&Math.abs(n)<=1e12?Math.round(n*100)/100:null
}
const key=(group:string,item:string)=>JSON.stringify([group,item])
const total=(items:readonly {valor:number|null}[])=>items.length&&items.every(i=>i.valor!==null)?Math.round(items.reduce((s,i)=>s+i.valor!,0)*100)/100:null

/** Exact group+item matching; original snapshots remain unchanged. A partially
 * edited group uses baseline only for the explicitly identified unchanged items.
 * Not a cash forecast, ledger posting, approval or expense execution. */
export function compareExpenseBudget(data:unknown,snapshot:ExpenseBudgetSnapshot238|null,month:string){
 const reference:RefItem[]=Array.isArray(data)?data.flatMap(r=>{
  const d=r?.dados
  if(!d||!EXPENSE_BUDGET_GROUPS_238.includes(d.grupo)||typeof d.item!=="string"||!d.item.trim()||!["Projetado","Realizado","Replanejado"].includes(d.tipo))return []
  return [{grupo:d.grupo,item:d.item,tipo:d.tipo,valor:money(d.valor)} as RefItem]
 }):[]
 const basis=month.startsWith("2026-")?"Replanejado":"Projetado"
 const editable=reference.filter(r=>r.tipo===basis&&r.valor!==null&&reference.filter(t=>t.tipo===basis&&key(t.grupo,t.item)===key(r.grupo,r.item)).length===1)
 const rows=EXPENSE_BUDGET_GROUPS_238.map(grupo=>{
  const refs=reference.filter(r=>r.grupo===grupo)
  const unique=(items:RefItem[])=>new Set(items.map(r=>key(r.grupo,r.item))).size===items.length
  const by=(tipo:RefItem["tipo"])=>{const x=refs.filter(r=>r.tipo===tipo);return unique(x)?total(x):null}
  const baseline=refs.filter(r=>r.tipo===basis)
  const edits=(snapshot?.itens??[]).filter(r=>r.grupo===grupo)
  const editKeys=new Set(edits.map(r=>key(r.grupo,r.item)))
  const baseKeys=new Set(baseline.map(r=>key(r.grupo,r.item)))
  const unmatched=edits.filter(r=>!baseKeys.has(key(r.grupo,r.item))).length
  const invalid=editKeys.size!==edits.length||edits.some(r=>money(r.valor)===null)
  const baselineTotal=unique(baseline)?total(baseline):null
  const matched=edits.length-unmatched
  const simulated=snapshot&&baselineTotal!==null&&!invalid&&!unmatched?total(baseline.map(r=>({valor:editKeys.has(key(r.grupo,r.item))?money(edits.find(e=>key(e.grupo,e.item)===key(r.grupo,r.item))?.valor):r.valor}))):null
  return {grupo,projetado:by("Projetado"),realizado:by("Realizado"),replanejado_ref:by("Replanejado"),base:baselineTotal,simulado:simulated,variacao:simulated!==null&&baselineTotal!==null?Math.round((simulated-baselineTotal)*100)/100:null,itens_base:baseline.length,itens_alterados:matched,itens_sem_correspondencia:unmatched,situacao:!snapshot?"Cadastro indisponível":baselineTotal===null?"Referência incompleta":invalid||unmatched?"Revisar correspondência":matched?"Simulação com alterações":"Referência sem alterações"}
 })
 return {basis,editable,rows,authorizesPurchases:false as const}
}
