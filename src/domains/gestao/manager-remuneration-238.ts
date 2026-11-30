// Zacarini 2.3.8, Rem Parâmetros B7:G9, B13:D18, C23:D26, C34; Gerente Operações F17:G21.
export const managerRules = [
  {label:"Vendas",higher:true,weight:.25},
  {label:"Margem das vendas",higher:true,weight:.25},
  {label:"DDE",higher:false,weight:.15},
  {label:"Despesas controláveis",higher:false,weight:.15},
  {label:"Inadimplência",higher:false,weight:.10},
  {label:"Clientes ativos 90d",higher:true,weight:.10},
] as const
export type Reading = number | null
const valid=(v:Reading):v is number=>v!==null&&Number.isFinite(v)
export function managerSize(annual:Reading){
  if(!valid(annual)||annual<0)return null
  if(annual<18000000)return {name:"Pequena",fixed:8000,variable:5000}
  if(annual<=30000000)return {name:"Média",fixed:10000,variable:7000}
  return {name:"Grande",fixed:12000,variable:9000}
}
export function weightedMargin(sales:Reading[],margins:Reading[],override:Reading){
  if(valid(override))return override>0?override:null
  if(sales.length!==4||margins.length!==4||!sales.every(valid)||!margins.every(valid))return null
  const total=sales.reduce((a,b)=>a+b,0)
  return total>0?sales.reduce((a,b,i)=>a+b*margins[i],0)/total:null
}
export function attainment(meta:Reading,actual:Reading,higher:boolean):Reading{
  if(!valid(meta)||meta<=0||!valid(actual))return null
  const raw=higher?actual/meta:actual<=0?1.2:meta/actual
  return Math.round(raw*1e10)/1e10
}
export function multiplier(a:Reading):Reading{
  if(!valid(a))return null
  return a<.8?0:a<1?.5:a<1.2?1:1.5
}
export function evaluateManager(annual:Reading,targets:Reading[],actuals:Reading[]){
  const size=managerSize(annual)
  const rows=managerRules.map((r,i)=>{
    const meta=targets[i]??null,actual=actuals[i]??null,a=attainment(meta,actual,r.higher),factor=multiplier(a)
    return {...r,meta,actual,attainment:a,multiplier:factor,prize:size&&factor!==null?size.variable*r.weight*factor:null}
  })
  const partial=rows.reduce((a,r)=>a+(r.prize??0),0),complete=!!size&&rows.every(r=>r.prize!==null)
  return {size,rows,partial,complete,total:complete&&size?size.fixed+partial:null}
}
export const operationRules=[
  {label:"DDE da rede",higher:false,target:110,prize:2400,percent:false},
  {label:"Ruptura curva A nas lojas",higher:false,target:.05,prize:1200,percent:true},
  {label:"Variação estoque parado e vencido",higher:false,target:-.4,prize:900,percent:true},
  {label:"Acuracidade de inventário",higher:true,target:.98,prize:600,percent:true},
  {label:"Variação custo logístico / venda",higher:false,target:-.1,prize:900,percent:true},
] as const
export function evaluateOperations(actuals:Reading[],targets:Reading[]=operationRules.map(x=>x.target)){
  const rows=operationRules.map((r,i)=>{
    const actual=actuals[i]??null,target=targets[i]??null
    const passed=valid(actual)&&valid(target)?(r.higher?actual>=target:actual<=target):null
    return {...r,actual,target,passed,earned:passed===null?null:passed?r.prize:0}
  })
  const partial=rows.reduce((a,r)=>a+(r.earned??0),0),complete=rows.every(r=>r.earned!==null)
  return {rows,partial,complete,total:complete?18000+partial:null}
}
