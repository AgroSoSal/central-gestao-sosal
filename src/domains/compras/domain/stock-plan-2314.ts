import {ddePlanejado,PROGRESSO_DDE_ZACARINI_237} from "./purchase-attendance-validation"
import type {OtbStockPosition} from "./otb-position-source"
import type {OtbAbcProjection} from "./otb-abc-projection-237"
import {matchOtbOrders238,type OtbOrderSource238} from "./otb-order-source-238"
import {zacarini2314Parameters} from "./zacarini-2314-reference"
/** Plano de Estoque H/K:P, linhas 86:140 e 150; nomes de OTB B preservados.
 * Competências fixas da planilha, sem deslocar metas manuais para outros meses. */
export const stockPlanMonths2314=["2026-11-01","2026-12-01","2027-01-01","2027-02-01","2027-03-01","2027-04-01"] as const
const entries=[["3.OUTROS / ACESS RIOS PARA VE CULOS / BATERIAS",80,297,273,249,225,201,176],["3.OUTROS / ACESS RIOS PARA VE CULOS / PNEUS",60,60,60,60,60,60,60],["3.OUTROS / ACESSÓRIOS PARA VEÍCULOS / BATERIAS",80,109,106,103,100,96,93],["3.OUTROS / ACESSÓRIOS PARA VEÍCULOS / LAVA JATO",80,80,80,80,80,80,80],["3.OUTROS / ACESSÓRIOS PARA VEÍCULOS / PNEUS",60,60,60,60,60,60,60],["3.OUTROS / APARELHO E ACESSORIOS VETERIN ",60,60,60,60,60,60,60],["3.OUTROS / APARELHO E ACESSORIOS VETERINÁ",60,259,230,202,174,145,117],["3.OUTROS / ARAMES E ACESSORIOS",50,50,50,50,50,50,50],["3.OUTROS / AVES",80,80,80,80,80,80,80],["3.OUTROS / CA A PESCA",80,80,80,80,80,80,80],["3.OUTROS / CAL ADOS",60,60,60,60,60,60,60],["3.OUTROS / CALÇADOS",60,60,60,60,60,60,60],["3.OUTROS / CAÇA PESCA",80,80,80,80,80,80,80],["3.OUTROS / CERCA ELETRICA",60,319,282,245,208,171,134],["3.OUTROS / CHAP U",80,80,80,80,80,80,80],["3.OUTROS / CHAPÉU",80,80,80,80,80,80,80],["3.OUTROS / CORDAS",80,80,80,80,80,80,80],["3.OUTROS / DIVERSOS",80,80,80,80,80,80,80],["3.OUTROS / DOMISSANITARIOS / ADUBOS JARDINAGEM",80,80,80,80,80,80,80],["3.OUTROS / DOMISSANITARIOS / DEFENSIVOS",80,108,105,102,99,95,92],["3.OUTROS / DOMISSANITARIOS / DIVERSOS",80,182,170,159,148,136,125],["3.OUTROS / DOMISSANITARIOS / INSETICIDA",80,132,127,121,115,109,103],["3.OUTROS / ELETRONICOS",80,80,80,80,80,80,80],["3.OUTROS / EMBALAGENS",45,45,45,45,45,45,45],["3.OUTROS / EPI",80,271,250,228,207,186,165],["3.OUTROS / EQUINOS",80,54,57,59,62,65,68],["3.OUTROS / FERRAGENS",60,292,246,199,153,106,60],["3.OUTROS / FERRAMENTAS",60,60,60,60,60,60,60],["3.OUTROS / GRUPO GERAL ESTOQUE",30,30,30,30,30,30,30],["3.OUTROS / HIDRAULICO IRRIGA  O E JARDINA",80,80,80,80,80,80,80],["3.OUTROS / HIDRAULICO IRRIGAÇÃO E JARDINA",80,80,80,80,80,80,80],["3.OUTROS / LINHA INSUMOS / ACESSORIOS AGRICOLAS",80,301,276,252,227,203,178],["3.OUTROS / LONAS",60,60,60,60,60,60,60],["3.OUTROS / MADEIRA",80,143,136,129,122,115,108],["3.OUTROS / MAQUINAS E EQUIPAMENTOS",60,60,60,60,60,60,60],["3.OUTROS / MATERIAIS DE CONSTRUCAO",80,311,285,259,234,208,182],["3.OUTROS / OLEO E FILTROS",80,175,164,154,143,133,122],["3.OUTROS / OUTROS",60,224,197,169,142,115,87],["3.OUTROS / PECAS ORDENHADEIRA E RESFRIADO",80,192,179,167,155,142,130],["3.OUTROS / PET",60,227,203,180,156,132,108],["3.OUTROS / PEÇAS MOTO SERRA E ROÇADEIRA",80,80,80,80,80,80,80],["3.OUTROS / PULVERIZADOR",80,80,80,80,80,80,80],["3.OUTROS / RACAO GERAL",40,87,75,63,52,40,40],["3.OUTROS / RECIPIENTES",70,155,143,131,119,106,94],["3.OUTROS / RODA D AGUA",80,80,80,80,80,80,80],["3.OUTROS / SELARIA",60,243,213,182,152,121,91],["3.OUTROS / SEMENTE HORTALI A",80,80,80,80,80,80,80],["3.OUTROS / SEMENTE HORTALIÇA",80,242,224,206,188,170,152],["3.OUTROS / STIHL / STIHL M QUINAS",70,70,70,70,70,70,70],["3.OUTROS / STIHL / STIHL MÁQUINAS",90,292,269,247,224,202,180],["3.OUTROS / STIHL / STIHL OLEOS E LUBRIFICANTES",80,65,67,69,70,72,74],["3.OUTROS / STIHL / STIHL PE AS E ACESSORIOS",60,60,60,60,60,60,60],["3.OUTROS / STIHL / STIHL PEÇAS E ACESSORIOS",60,280,249,217,186,154,123],["3.OUTROS / ULTILIDADES DOMESTICAS",80,80,80,80,80,80,80],["3.OUTROS / VENENO",80,243,225,207,189,171,152],["1.LINHA NUTRIÇÃO / MATERIA PRIMA",50,70,63,57,50,50,50]] as const
export const stockPlanOverrides2314=entries.map(([name,target,...agreed],i)=>({name:name.trim(),target,agreed,cellRow:i===55?150:86+i}))
const overrides=new Map(stockPlanOverrides2314.map(r=>[r.name,r]))
export function stockPlanTarget2314(name:string,line:number,openingDays:number|null,month:string,knownNoTurnover=false){
 const index=stockPlanMonths2314.findIndex(m=>m===month)
 if(index<0||!Number.isInteger(line)||line<1||line>4)return null
 const explicit=overrides.get(name.trim())
 const mp=line===1&&name.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toUpperCase().includes("MATERIA PRIMA")
 const target=explicit?.target??(mp?zacarini2314Parameters.mpFinalDde:zacarini2314Parameters.ddeByLine[line-1])
 return {target,days:explicit?.agreed[index]??(knownNoTurnover?target:openingDays!==null&&Number.isFinite(openingDays)&&openingDays>=0?ddePlanejado(openingDays,target,PROGRESSO_DDE_ZACARINI_237[index]):null),source:explicit?"combinado":"sugerido",cell:explicit?"Plano de Estoque!"+String.fromCharCode(75+index)+explicit.cellRow:null}
}
/** Simulação atual, não a foto de início de novembro do Excel. A base de
 * posição e ABC é factual; falta de correspondência permanece indisponível. */
export function buildStockPlan2314(stock:OtbStockPosition,abc:OtbAbcProjection,orders:OtbOrderSource238){
 if(stock.status!=="conectado"||abc.state!=="conectado"||orders.state!=="conectado")return {state:"indisponivel" as const,reason:"Estoque, ABC ou carteira de pedidos indisponíveis.",rows:[]}
 const positions=stock.subgroups.filter(r=>r.line>=1&&r.line<=4)
 // A posição agregada completa e a ABC são as mesmas fontes do merge OTB.
 const stocked=new Set(positions.map(r=>r.line+"|"+r.subgroup))
 for(const a of abc.groups)if(!stocked.has(a.line+"|"+a.name))positions.push({line:a.line,subgroup:a.name,stockCost:0,cmv90d:0,skuCount:a.skuCount,observedDde:null})
 const names=positions.map(r=>r.subgroup)
 const matched=matchOtbOrders238(orders,names)
 const abcByName=new Map(abc.groups.map(r=>[r.line+"|"+r.name,r]))
 const rows=positions.map(r=>{
  const a=abcByName.get(r.line+"|"+r.subgroup)
  // O custo retornado é uma estimativa parcial quando há custos de produção faltantes.
  const partialProductionCosts=a?.pendingProductionCosts??0
  const projectedCost=a?.projectedCmv90??null
  const daily=projectedCost===null?null:projectedCost/90
  // Exibe a parcela identificada mesmo se há itens sem classificação na rede.
  // A ausência de vínculo não equivale a saldo oficial zero; total é parcial.
  const partialOrders=orders.unmappedItems>0||matched.unmatched.length>0
  const pending=matched.matched.get(r.subgroup)?.pending??0
  const total=r.stockCost<0?null:r.stockCost+pending
  const observed=total!==null&&daily!==null&&daily>0?total/daily:null
  // OTB!P188:U188 usa a meta final se o DDE está em branco (sem giro comprovado).
  // Dados ausentes não são a mesma coisa que demanda explicitamente zero.
  const knownNoTurnover=!!a&&a.pendingProductionCosts===0&&a.projectedSales90===0&&projectedCost===0
  const plan=stockPlanMonths2314.map(m=>stockPlanTarget2314(r.subgroup,r.line,observed,m,knownNoTurnover)!)
  const target=plan[0].target
  const excess=total!==null&&daily!==null?Math.max(0,total-target*daily):null
  return {name:r.subgroup,line:r.line,stock:r.stockCost,pending,total,daily,observed,target,excess,plan,partialOrders,partialProductionCosts,knownNoTurnover,stockTarget:daily===null||plan[5].days===null?null:plan[5].days*daily,source:plan[0].source}
 })
 return {state:"referencia" as const,rows,unmatchedOrders:matched.unmatched.length,unmappedItems:orders.unmappedItems,missingAbc:rows.filter(r=>r.daily===null).length,partialProductionCosts:rows.reduce((s,r)=>s+r.partialProductionCosts,0),unmatchedOverrides:stockPlanOverrides2314.filter(r=>!names.includes(r.name)).map(r=>r.name)}
}

/** Mesmo resolvedor usado na OTB e Atendimento. Nomes exatos prevalecem:
 * a versão da planilha contém pares distintos com/sem acentos. */
export function resolveStockPlan2314(result:ReturnType<typeof buildStockPlan2314>,name:string,line:number,month:string){
 const row=result.rows.find(r=>r.name===name&&r.line===line)
 return stockPlanTarget2314(name,line,row?.observed??null,month,row?.knownNoTurnover??false)
}
