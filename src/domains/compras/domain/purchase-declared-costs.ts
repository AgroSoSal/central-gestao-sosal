export const declaredCostLabels = { ipi:"IPI (R$)", icms:"ICMS (R$)", st:"ICMS-ST (R$)", outros:"Outros (R$)", frete:"Custo da transportadora (R$)" } as const
type CostField = keyof typeof declaredCostLabels
export type DeclaredCostInput = Record<CostField,string>
export type DeclaredCostCents = Partial<Record<CostField,number>>
export const DECLARED_COST_MAX_CENTS = 99999999999
export const emptyDeclaredCosts: DeclaredCostInput = {ipi:"",icms:"",st:"",outros:"",frete:""}
const fields = Object.keys(declaredCostLabels) as CostField[]
const obj=(v:unknown):Record<string,unknown>=>v&&typeof v==="object"&&!Array.isArray(v)?v as Record<string,unknown>:{}
const validCents=(v:unknown):v is number=>typeof v==="number"&&Number.isSafeInteger(v)&&v>=0&&v<=DECLARED_COST_MAX_CENTS

function parseCents(value:string){
 const raw=value.trim()
 if(!raw)return undefined
 let normalized:string
 if(/^\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?$/.test(raw))normalized=raw.replace(/\./g,"").replace(",",".")
 else if(/^\d+(?:[.,]\d{1,2})?$/.test(raw))normalized=raw.replace(",",".")
 else return null
 const [whole,fraction=""]=normalized.split(".")
 const cents=Number(whole)*100+Number(fraction.padEnd(2,"0"))
 return validCents(cents)?cents:null
}

export function parseDeclaredCosts(values:DeclaredCostInput):{ok:true;costs:DeclaredCostCents}|{ok:false;field:CostField}{
 const costs:DeclaredCostCents={}
 for(const field of fields){
  const value=parseCents(values[field])
  if(value===null)return {ok:false,field}
  if(value!==undefined)costs[field]=value
 }
 return {ok:true,costs}
}

export function readDeclaredCosts(header:unknown):DeclaredCostCents {
 const saved=obj(obj(header).custos_informados_centavos)
 const safe:DeclaredCostCents={}
 for(const key of fields){const n=saved[key];if(validCents(n))safe[key]=n}
 return safe
}

export function restoreDeclaredCosts(header:unknown):DeclaredCostInput{
 const saved=readDeclaredCosts(header)
 const result={...emptyDeclaredCosts}
 for(const key of fields){const v=saved[key];if(v!==undefined)result[key]=(v/100).toFixed(2).replace(".",",")}
 return result
}

const money=new Intl.NumberFormat("pt-BR",{style:"currency",currency:"BRL"})
export function declaredCostRows(header:unknown){
 const saved=readDeclaredCosts(header)
 return fields.flatMap(key=>saved[key]===undefined?[]:[{key,label:declaredCostLabels[key],value:money.format(saved[key]/100)}])
}
