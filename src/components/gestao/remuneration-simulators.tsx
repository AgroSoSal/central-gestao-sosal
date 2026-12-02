"use client"
import {useState} from "react"
import {evaluateManager,evaluateOperations,operationRules,weightedMargin,type Reading} from "@/domains/gestao/manager-remuneration-238"
export type ManagerTarget={filial:string;annualRevenue:Reading;sales:Reading;margins:Reading[];overrideMargin:Reading;dde:Reading;expenses:Reading;delinquency:Reading;customers:Reading;observed?:{sales:Reading[];margin:Reading;dde:Reading;delinquency:Reading;days:Reading;periodDays:Reading;cutoff:string;position:string|null}}
const money=(n:Reading)=>n===null?"—":n.toLocaleString("pt-BR",{style:"currency",currency:"BRL"})
const num=(v:string):Reading=>v.trim()===""?null:Number.isFinite(Number(v))?Number(v):null
const pct=(n:Reading)=>n===null?"—":(n*100).toLocaleString("pt-BR",{maximumFractionDigits:2})+"%"
const fmt=(n:Reading)=>n===null?"—":n.toLocaleString("pt-BR",{maximumFractionDigits:2})
const box="erp-surface rounded-2xl border border-slate-700 bg-[#101d2e] p-4 sm:p-6"
function Field({label,value,onChange}:{label:string;value:string;onChange:(s:string)=>void}){
 return <label className="grid min-w-0 gap-1.5 text-xs text-slate-300">{label}<input type="number" step="any" value={value} onChange={e=>onChange(e.target.value)} placeholder="Sem dado" className="min-w-0 rounded-lg border border-slate-600 bg-slate-950 p-2 text-white"/></label>
}
function ManagerSimulation({target,month}:{target:ManagerTarget;month:string}){
 const [annual,setAnnual]=useState(target.annualRevenue===null?"":String(target.annualRevenue))
 const observed=target.observed
 const value=(n:Reading|undefined,factor=1)=>n===null||n===undefined?"":String(Number((n*factor).toFixed(8)))
 const [sales,setSales]=useState(()=>Array.from({length:4},(_,i)=>value(observed?.sales[i])))
 const [real,setReal]=useState(()=>[value(observed?.margin,100),value(observed?.dde),"",value(observed?.delinquency,100),""])
 const canProject=observed?.days!=null&&observed.periodDays!=null&&observed.days>0&&observed.days<observed.periodDays&&observed.sales.every(n=>n!==null)
 function projectSales(){if(canProject&&observed)setSales(observed.sales.map(n=>value(n,observed.periodDays!/observed.days!)))}
 const s=sales.map(num),total=s.every(v=>v!==null)?s.reduce<number>((a,b)=>a+(b??0),0):null
 const margin=weightedMargin(s,target.margins,target.overrideMargin)
 const actuals=[total,num(real[0])===null?null:num(real[0])!/100,num(real[1]),num(real[2]),num(real[3])===null?null:num(real[3])!/100,num(real[4])===null?null:num(real[4])!/100]
 const result=evaluateManager(num(annual),[target.sales,margin,target.dde,target.expenses,target.delinquency,target.customers],actuals)
 return <div className="space-y-4"><p className="text-xs text-slate-400">Competência {month} · {target.filial}. Preencha somente valores de simulação. Não grava pagamentos nem fechamento. Faturamento anual pré-preenchido, quando existente, é da referência 2.3.8.</p>{observed&&<div className="rounded-xl border border-cyan-400/20 p-3 text-xs text-cyan-100"><p>Campos preenchidos automaticamente com dados observados até {observed.cutoff} ({observed.days??"—"}/{observed.periodDays??"—"} dias). Posição de estoque/receber: {observed.position??"não disponível"}. Valores não homologados.</p>{canProject&&<button type="button" onClick={projectSales} className="mt-2 rounded-lg border border-cyan-400/40 px-3 py-2">Projetar vendas pelo ritmo do período (C33)</button>}</div>}
  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4"><Field label="Receita anual fechada anterior (R$)" value={annual} onChange={setAnnual}/>{["Nutrição","Saúde","Pastagem","Outros"].map((l,i)=><Field key={l} label={"Venda realizada "+l+" (R$)"} value={sales[i]} onChange={v=>setSales(old=>old.map((x,j)=>i===j?v:x))}/>)}{["Margem realizada (%)","DDE realizado (dias)","Despesas controláveis líquidas (R$)","Inadimplência ativa (%)","Clientes ativos 90d (%)"].map((l,i)=><Field key={l} label={l} value={real[i]} onChange={v=>setReal(old=>old.map((x,j)=>i===j?v:x))}/>)}</div>
  <div className="grid gap-3 sm:grid-cols-3"><div><p className="text-xs text-slate-400">Porte / fixo</p><p className="text-xl font-bold">{result.size?.name??"Pendente"} · {money(result.size?.fixed??null)}</p></div><div><p className="text-xs text-slate-400">Prêmio parcial calculável</p><p className="text-xl font-bold">{result.size?money(result.partial):"—"}</p></div><div><p className="text-xs text-slate-400">Remuneração simulada completa</p><p className="text-xl font-bold">{money(result.total)}</p></div></div>
  <div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead className="text-slate-400"><tr>{["KPI","Peso","Meta","Realizado","Atingimento","Multiplicador","Prêmio"].map(l=><th key={l} className="p-2 whitespace-nowrap">{l}</th>)}</tr></thead><tbody>{result.rows.map((r,i)=><tr key={r.label} className="border-t border-slate-700"><td className="p-2">{r.label}</td><td className="p-2">{pct(r.weight)}</td><td className="p-2">{[1,4,5].includes(i)?pct(r.meta):i===2?fmt(r.meta):money(r.meta)}</td><td className="p-2">{[1,4,5].includes(i)?pct(r.actual):i===2?fmt(r.actual):money(r.actual)}</td><td className="p-2">{pct(r.attainment)}</td><td className="p-2">{fmt(r.multiplier)}</td><td className="p-2">{money(r.prize)}</td></tr>)}</tbody></table></div>
  <p className="text-xs text-amber-200">{result.complete?"Simulação completa — ainda não homologada.":"Existem metas, porte ou realizados ausentes; total não calculado."} Faixas: &lt;80% = 0; 80–&lt;100% = 0,5; 100–&lt;120% = 1; ≥120% = 1,5.</p>
 </div>
}
function OperationsSimulation({referenceDate}:{referenceDate:string}){
 const [values,setValues]=useState(Array<string>(5).fill(""))
 const [targets,setTargets]=useState(operationRules.map(r=>String(r.percent?Number((r.target*100).toFixed(4)):r.target)))
 const [start,setStart]=useState("")
 const actual=values.map((v,i)=>{const n=num(v);return n===null?null:operationRules[i].percent?n/100:n})
 const goals=targets.map((v,i)=>{const n=num(v);return n===null?null:operationRules[i].percent?n/100:n})
 const r=evaluateOperations(actual,goals)
 const d=start?new Date(start+"T00:00:00Z"):null
 const validDate=d&&!Number.isNaN(d.getTime())?d:null
 const trial=validDate?new Date(validDate.getTime()+90*86400000).toISOString().slice(0,10):"—"
 const anniversary=validDate?new Date(Date.UTC(validDate.getUTCFullYear()+1,validDate.getUTCMonth(),Math.min(validDate.getUTCDate(),new Date(Date.UTC(validDate.getUTCFullYear()+1,validDate.getUTCMonth()+1,0)).getUTCDate()))).toISOString().slice(0,10):"—"
 return <section className={box}><h2 className="text-lg font-semibold">Gerente de Operações · simulação contratual</h2><p className="mt-2 text-xs text-slate-400">Fixo R$ 18.000; prêmio mensal máximo R$ 6.000; Unimed estimada R$ 800; experiência 90 dias; continuidade de um fixo a cada 12 meses. Contrato PJ e data inicial não preenchidos na referência.</p>
 <div className="my-4 grid gap-3 sm:grid-cols-3"><label className="grid gap-1 text-xs">Início do contrato (simulação)<input type="date" value={start} onChange={e=>setStart(e.target.value)} className="rounded-lg border border-slate-600 bg-slate-950 p-2"/></label><div><p className="text-xs text-slate-400">Fim da experiência</p>{trial}</div><div><p className="text-xs text-slate-400">Primeiro marco de continuidade</p>{anniversary}</div></div>
 <p className="text-xs text-slate-400">Data de consulta: {referenceDate}. Marco contratual não autoriza pagamento.</p>
 <div className="mt-4 overflow-x-auto"><table className="w-full text-sm"><thead className="text-left text-slate-400"><tr>{["KPI","Meta do mês","Realizado","Prêmio se atingir","Prêmio calculado"].map(x=><th key={x} className="p-2 whitespace-nowrap">{x}</th>)}</tr></thead><tbody>{r.rows.map((x,i)=><tr key={x.label} className="border-t border-slate-700"><td className="p-2">{x.label}</td><td className="min-w-36 p-2"><Field label={x.percent?"Meta (%)":"Meta (dias)"} value={targets[i]} onChange={v=>setTargets(old=>old.map((a,j)=>i===j?v:a))}/></td><td className="min-w-36 p-2"><Field label={x.percent?"Realizado (%)":"Realizado (dias)"} value={values[i]} onChange={v=>setValues(old=>old.map((a,j)=>i===j?v:a))}/></td><td className="p-2">{money(x.prize)}</td><td className="p-2">{money(x.earned)}</td></tr>)}</tbody></table></div>
 <div className="mt-4 flex flex-wrap gap-6"><div><p className="text-xs text-slate-400">Prêmio parcial</p><p className="text-xl font-bold">{money(r.partial)}</p></div><div><p className="text-xs text-slate-400">Fixo + prêmio completo</p><p className="text-xl font-bold">{money(r.total)}</p></div></div><p className="mt-3 text-xs text-amber-200">Simulação sem gravação. DDE inclui consignado e exclui lojas novas nos primeiros 90 dias na apuração oficial; ruptura, inventário e bases de redução precisam de evidência.</p></section>
}
export function RemunerationSimulators({targets,month,referenceDate}:{targets:ManagerTarget[];month:string;referenceDate:string}){
 const [branch,setBranch]=useState(targets[0]?.filial??"")
 const selected=targets.find(t=>t.filial===branch)
 return <div className="space-y-6"><section className={box}><div className="flex flex-wrap items-center justify-between gap-3"><h2 className="text-lg font-semibold">Remuneração dos gerentes de loja · simulação</h2>{targets.length>0&&<label className="text-xs">Filial <select value={branch} onChange={e=>setBranch(e.target.value)} className="rounded-lg border border-slate-600 bg-slate-950 p-2">{targets.map(t=><option key={t.filial} value={t.filial}>{t.filial}</option>)}</select></label>}</div>{selected?<ManagerSimulation key={selected.filial} target={selected} month={month}/>:<p className="mt-3 text-sm text-amber-200">Não há metas gerenciais na referência para essa competência. Selecione out/2026 a dez/2027.</p>}</section><OperationsSimulation referenceDate={referenceDate}/></div>
}
