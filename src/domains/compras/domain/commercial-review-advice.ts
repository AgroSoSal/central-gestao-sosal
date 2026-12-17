import {purchaseNeedsCostCenter} from "./purchase-cost-centers"
import {networkPriceDeviation} from "./purchase-network-reference"

export type ReviewAdviceItem={
 code:string;label:string;stock:number|null;quantity:number|null;dde:number|null;projected:number|null;
 target:number|null;pending:number|null;price:number|null;lastPrice:number|null;service:boolean
}
type AdviceFocus=Pick<ReviewAdviceItem,"code"|"label"|"stock"|"quantity"|"dde"|"projected"|"target">&{afterStock:number|null}
export type ReviewAdvice={
 title:string;tone:"positive"|"caution"|"neutral";focus:AdviceFocus|null;
 benefits:string[];risks:string[];checks:string[]
}
type Input={items:readonly ReviewAdviceItem[];scope:string;purpose?:string;costCenter?:string;delivery?:string}
const fmt=new Intl.NumberFormat("pt-BR",{maximumFractionDigits:2})
const nonnegative=(x:number|null):x is number=>x!==null&&Number.isFinite(x)&&x>=0
const validTarget=(x:number|null):x is number=>nonnegative(x)&&x>0
const rounded=(value:number)=>Math.round(value*100)/100

export function buildCommercialReviewAdvice({items,scope,purpose,costCenter,delivery}:Input):ReviewAdvice{
 const benefits:string[]=[],risks:string[]=[],checks:string[]=[]
 const prefix=(row:ReviewAdviceItem)=>items.length>1?row.label+": ":""
 const base={benefits,risks,checks}
 if(!delivery||!/^\d{4}-\d{2}-\d{2}$/.test(delivery))checks.push("Previsão de entrega não informada.")
 for(const i of items){
  const shift=networkPriceDeviation(i.price,i.lastPrice)
  if(i.lastPrice===null)checks.push(prefix(i)+"Não há referência disponível da última compra da rede.")
  if(shift!==null){
   const change=prefix(i)+fmt.format(Math.abs(shift))+"% "+(shift>0?"acima":"abaixo")+" da última compra da rede (preço unitário, antes do desconto)."
   if(shift>0)risks.push(change)
   else benefits.push(change)
  }
 }
 if(purpose==="Despesa"||purpose==="Despesas"){
  if(costCenter?.trim())checks.unshift("Centro de custo informado: "+costCenter.trim()+". Confira a classificação e o valor do pedido.")
  else risks.unshift("Centro de custo não informado no pedido.")
  return {...base,focus:null,tone:risks.length?"caution":"neutral",title:"Despesa: confira finalidade e centro de custo"}
 }
 if(purchaseNeedsCostCenter(purpose)&&!costCenter?.trim())risks.unshift("Centro de custo não informado para o pedido misto.")
 if(scope==="REDE"){
  checks.unshift("Veja o rateio: a cobertura consolidada não mostra quanto tempo cada filial consegue ficar abastecida.")
  return {...base,focus:null,tone:risks.length?"caution":"neutral",title:"Confira a cobertura de cada filial do rateio"}
 }
 const stockItems=items.filter(i=>!i.service)
 let low=0,above=0,attained=0,incomplete=0
 let main:ReviewAdviceItem|undefined
 let mainPriority=-1
 for(const i of stockItems){
  const p=prefix(i)
  const after=nonnegative(i.stock)&&nonnegative(i.quantity)?i.stock+i.quantity:null
  let priority=0
  if(!nonnegative(i.projected)||!nonnegative(i.dde)||!validTarget(i.target)){
   incomplete++;priority=3
   checks.push(p+(!nonnegative(i.projected)||!nonnegative(i.dde)?"Estoque ou giro indisponível para estimar a cobertura.":"Sem meta de cobertura válida para comparação."))
  }else if(rounded(i.projected)<rounded(i.target)){
   low++;priority=5
   risks.unshift(p+"Cobertura após receber: "+fmt.format(i.projected)+" dias. Meta: "+fmt.format(i.target)+" dias.")
  }else if(rounded(i.projected)>rounded(i.target)){
   above++;priority=4
   risks.unshift(p+"A cobertura projetada supera a meta ("+fmt.format(i.projected)+" vs. "+fmt.format(i.target)+" dias). Confira o risco de excesso.")
  }else if(i.dde<i.target){
   attained++;priority=2
   benefits.unshift(p+"A cobertura projetada atinge a meta de "+fmt.format(i.target)+" dias.")
  }
  if(after!==null&&i.stock!==null&&after>i.stock)
   benefits.push(p+"O estoque físico passa de "+fmt.format(i.stock)+" para "+fmt.format(after)+" un. se o pedido chegar completo.")
  if(i.pending===null)checks.push(p+"Saldo de pedidos pendentes indisponível. Confira se já há outra entrega prevista.")
  else if(nonnegative(i.pending)&&i.pending>0)checks.push(p+fmt.format(i.pending)+" un. pendentes de outros pedidos. Confira quando chegam.")
  if(priority>mainPriority){main=i;mainPriority=priority}
 }
 if(stockItems.length<items.length)checks.push("Serviços e materiais de despesa não entram na avaliação de cobertura.")
 const title=stockItems.length===0?"Pedido sem avaliação de estoque":
  low&&above?"Há itens abaixo e acima da meta de cobertura":
  low?stockItems.length===1?"Ajuda a repor, mas a cobertura continua baixa":"Há itens que continuam abaixo da meta":
  above?"A cobertura projetada fica acima da meta":
  incomplete?incomplete===stockItems.length?"Não foi possível avaliar a cobertura":"A cobertura só pôde ser avaliada em parte do pedido":
  attained?risks.length?"A cobertura atinge a meta; confira os alertas":"A reposição atinge a meta de cobertura":"Confira os dados antes de decidir"
 const focus=main?{...main,afterStock:nonnegative(main.stock)&&nonnegative(main.quantity)?main.stock+main.quantity:null}:null
 return {...base,title,focus,tone:risks.length?"caution":attained>0&&!incomplete&&checks.length===0?"positive":"neutral"}
}
