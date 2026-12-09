type CoverageItem={label:string;status:string;current:boolean}

export function describePurchaseCoverage(raw:unknown,error:unknown,base:string,branch:string):CoverageItem[]{
 const row=raw&&typeof raw==="object"&&!Array.isArray(raw)&&!error?raw as Record<string,unknown>:null
 const data=row?.base===base&&row?.filial===branch?row:null
 const expected=branch==="REDE"?6:1
 const stores=(key:string,label:string)=>{
  const count=data?.[key]
  if(typeof count!=="number"||!Number.isInteger(count)||count<0||count>expected)return {label,status:"Não confirmado",current:false}
  return {label,status:`${count} de ${expected} ${expected===1?"filial":"filiais"} na data-base`,current:count===expected}
 }
 const date=data?.pedidos_base
 const status=typeof date==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(date)?"Última atualização: "+date.split("-").reverse().join("/"):"Não confirmado"
 return [stores("estoque_filiais","Estoque físico"),stores("abc_filiais","Giro de vendas"),{label:"Carteira de pedidos",status,current:date===base}]
}
