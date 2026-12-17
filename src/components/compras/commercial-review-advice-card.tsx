import {AlertTriangle,ClipboardCheck,PackagePlus} from "lucide-react"
import type {ReviewAdvice} from "@/domains/compras/domain/commercial-review-advice"

const fmt=new Intl.NumberFormat("pt-BR",{maximumFractionDigits:1})
const status={
 caution:"border-amber-300 bg-amber-50 text-amber-900",
 positive:"border-emerald-300 bg-emerald-50 text-emerald-800",
 neutral:"border-slate-300 bg-slate-50 text-slate-800",
}
const days=(x:number|null)=>x===null?"—":fmt.format(x)
const units=(x:number|null)=>x===null?"—":fmt.format(x)+" un."

export function CommercialReviewAdviceCard({advice,branch,multiple=false}:{advice:ReviewAdvice;branch:string;multiple?:boolean}){
 const {focus}=advice
 const percent=focus?.projected!=null&&focus.target!==null&&focus.target>0?Math.min(100,Math.max(0,100*focus.projected/focus.target)):null
 const fields=focus?[
  ["Estoque atual",units(focus.stock)],["Estoque após receber",units(focus.afterStock)],
  ["DDE atual → após",[days(focus.dde),days(focus.projected)].join(" → ")+" dias"],
  ["Meta de cobertura",focus.target===null?"—":days(focus.target)+" dias"],
 ]:[]
 const columns=[
  {name:"Benefício",rows:advice.benefits,icon:PackagePlus,color:"border-emerald-200 bg-emerald-50/70 text-emerald-900",empty:"Nenhum benefício pôde ser confirmado pelos dados disponíveis."},
  {name:"Risco",rows:advice.risks,icon:AlertTriangle,color:"border-amber-200 bg-amber-50/70 text-amber-950",empty:"Nenhum alerta nos dados comparáveis. Isso não confirma ausência de risco."},
  {name:"O que conferir",rows:advice.checks,icon:ClipboardCheck,color:"border-sky-200 bg-sky-50/65 text-sky-950",empty:"Confirme o prazo de entrega antes da decisão."},
 ]
 return <section aria-label="Apoio à decisão" className="overflow-hidden rounded-xl border border-sky-200 bg-white">
  <header className="flex flex-wrap items-start justify-between gap-2 border-b border-sky-100 bg-sky-50/70 px-3 py-3 sm:px-4">
   <div><h2 className="text-xs font-bold text-sky-800">Apoio à decisão</h2>
    <p className="mt-1 text-lg font-bold text-slate-900">{advice.title}</p>
    {focus&&<p className="mt-1 text-xs text-slate-600">{branch}{multiple?" · Item em destaque: "+focus.label:""} · Considera apenas o recebimento deste pedido, com o mesmo ritmo de vendas.</p>}
   </div>
   <span className={"rounded-full border px-2.5 py-1 text-xs font-semibold "+status[advice.tone]}>{advice.tone==="caution"?"Pontos de atenção":advice.tone==="positive"?"Cobertura na meta":"Conferência recomendada"}</span>
  </header>
  <div className="grid gap-3 p-3 sm:px-4">
   {!!fields.length&&<dl className="grid grid-cols-2 gap-2 lg:grid-cols-4">{fields.map(([name,value])=><div key={name} className="rounded-lg border border-slate-200 bg-slate-50/60 px-3 py-2">
    <dt className="text-xs font-semibold text-slate-600">{name}</dt><dd className="mt-1 text-lg font-bold tabular-nums text-slate-900">{value==="— → — dias"?"Indisponível":value}</dd>
   </div>)}</dl>}
   {focus&&percent!==null&&<div>
    <p className="mb-1 text-xs font-semibold text-slate-700">Cobertura após o recebimento</p>
    <div aria-hidden="true" className="h-2 overflow-hidden rounded-full bg-slate-200">
     <div className={"h-full rounded-full "+(percent<100?"bg-amber-500":advice.tone==="caution"?"bg-amber-500":"bg-emerald-600")} style={{width:percent+"%"}}/>
    </div>
    <div className="mt-1 flex justify-between gap-2 text-xs font-semibold tabular-nums text-slate-600"><span>{days(focus.projected)} dias projetados</span><span>Meta: {days(focus.target)} dias</span></div>
   </div>}
   <div className="grid gap-2 lg:grid-cols-3">{columns.map(({name,rows,icon:Icon,color,empty})=><section key={name} aria-label={name} className={"min-w-0 rounded-lg border px-3 py-2.5 "+color}>
    <h3 className="flex items-center gap-1.5 text-sm font-bold"><Icon size={16} aria-hidden="true"/>{name}</h3>
    {rows.length?<ul className="mt-1.5 space-y-1 break-words text-xs leading-relaxed">{rows.slice(0,2).map((row,i)=><li key={i}>{row}</li>)}</ul>:<p className="mt-1.5 text-xs leading-relaxed">{empty}</p>}
    {rows.length>2&&<details className="mt-2 text-xs"><summary className="cursor-pointer font-semibold underline">Ver mais ({rows.length-2})</summary><ul className="mt-1 space-y-1 break-words">{rows.slice(2).map((row,i)=><li key={i}>{row}</li>)}</ul></details>}
   </section>)}</div>
   <p className="border-t border-slate-200 pt-2 text-xs text-slate-600">Análise informativa. A decisão continua manual e não bloqueia por verba.</p>
  </div>
 </section>
}
