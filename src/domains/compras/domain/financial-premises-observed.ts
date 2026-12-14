import {dashboardReference,type DashboardReferenceRow} from "./dashboard-zacarini-237"
import {PURCHASE_BUYER_SHARE} from "./purchase-budget-policy"
type Premise={code:string;label:string;reference:number|null;observed:number|null;effective:number|null;unit:"percent"|"money"|"days";source:string;coverage:number|null;policy:"politica"|"conservadora"|"referencia"|"pendente"}
export type FinancialPremises={base:string;start:string|null;end:string|null;rows:Premise[];references:DashboardReferenceRow[];warnings:string[];profile:"referencia"|"conservador";authorizesPurchases:false}
const numeric=(v:unknown):number|null=>typeof v==="number"||typeof v==="string"&&v.trim()!==""?Number.isFinite(Number(v))&&Number(v)>=0?Number(v):null:null
const object=(v:unknown):Record<string,unknown>|null=>v&&typeof v==="object"&&!Array.isArray(v)?v as Record<string,unknown>:null
const monthAt=(base:string,delta:number)=>{const [y,m]=base.split("-").map(Number);return new Date(Date.UTC(y,m-1+delta,1)).toISOString().slice(0,10)}
/** Cenário conservador somente indicativo. As referências originais permanecem
 * intactas; jamais aumenta caixa com uma estimativa histórica ou presume ausência=zero.
 * Prazo observado: carteira aberta, valor pendente ponderado, apenas condições explícitas.
 * Folha, impostos não abrangidos e curva de recebimento exigem fontes específicas. */
export function resolveFinancialPremises(base:string,refs:readonly DashboardReferenceRow[],raw:unknown,error:unknown,profile:FinancialPremises["profile"]="conservador"):FinancialPremises{
 const source=!error?object(raw):null
 const start=monthAt(base,-3),end=monthAt(base,0)
 const valid=source?.data_base===base&&source.inicio===start&&source.fim_exclusivo===end
 const h=valid&&Array.isArray(source?.historico)?source.historico.map(object):[]
 const p=valid&&Array.isArray(source?.prazos)?source.prazos.map(object):[]
 const rows:Premise[]=[],warnings:string[]=[]
 const overrides=new Map<string,{value:number;source:string}>()
 const ref=(key:string)=>dashboardReference(refs,key,null).valor
 const add=(code:string,label:string,unit:Premise["unit"],observed:number|null,sourceName:string,coverage:number|null,mode:"max"|"min"|"observe"|"policy"|"reference"="reference",policyValue?:number)=>{
  const reference=ref(code)
  let effective=reference,policy:Premise["policy"]=reference===null?"pendente":"referencia"
  if(mode==="policy"&&policyValue!==undefined&&reference!==null){effective=policyValue;policy="politica"}
  if(profile==="conservador"&&reference!==null&&observed!==null&&mode==="max"){effective=Math.max(reference,observed);policy="conservadora"}
  if(profile==="conservador"&&reference!==null&&observed!==null&&mode==="min"){effective=Math.min(reference,Math.floor(observed));policy="conservadora"}
  if(mode==="observe")policy="pendente"
  if(effective!==null&&effective!==reference)overrides.set(code,{value:effective,source:sourceName})
  rows.push({code,label,reference,observed,effective,unit,source:profile==="referencia"&&(mode==="min"||mode==="max")?"Usa a premissa 2.3.14; o observado é exibido separadamente.":sourceName,coverage,policy})
 }
 const validHistory=h.length===3&&h.every((r,i)=>r&&r.mes===monthAt(start,i)&&Number(r.filiais)===6&&Number(r.linhas)===4&&numeric(r.faturamento)!==null&&Number(r.faturamento)>0&&["despesas","tributos","pessoal"].every(k=>numeric(r[k])!==null))
 const sum=(key:string)=>h.reduce((s,r)=>s+Number(r?.[key]),0)
 const sales=validHistory?sum("faturamento"):null
 const expense=sales&&sales>0?sum("despesas")/sales:null
 const tax=sales&&sales>0?sum("tributos")/sales:null
 add("minimo_caixa","Caixa mínimo de segurança","money",null,"Política: referência 2.3.14, não homologada.",null,"policy",1000000)
 add("otb_comprador_pct","Participação do comprador","percent",null,"Política Só Sal: 90% comprador / 10% diretoria.",null,"policy",PURCHASE_BUYER_SHARE)
 add("fator_vendas_previstas","Cenário de vendas","percent",null,"Premissa de cenário Zacarini, não é realizado.",null)
 add("despesas_pct","Despesas operacionais / faturamento","percent",expense,"3 meses fechados: caixa, despesas operacionais sem pessoal / saídas brutas linhas 1–4. Usa o maior entre histórico e referência.",validHistory?1:null,"max")
 add("impostos_pct","Tributos registrados / faturamento","percent",tax,"3 meses fechados: caixa, tributos registrados. Não garante cobertura fiscal integral; usa o maior entre histórico e referência.",validHistory?1:null,"max")
 add("folha_mensal","Folha mensal (referência) × gastos de pessoal observados","money",validHistory?sum("pessoal")/3:null,"Pessoal inclui 13º, férias, rescisões e distribuição de lucros; não substitui folha recorrente.",validHistory?1:null,"observe")
 add("encargos_mensais","Encargos mensais","money",null,"Mantém referência até separar folha, encargos e eventos extraordinários.",null,"observe")
 add("decimo_terceiro_2026","13º de 2026","money",null,"Referência histórica 2026; 2027 requer orçamento específico.",null,"observe")
 add("vendas_a_vista","Vendas à vista","percent",null,"Recebidos não trazem emissão para todos os títulos; não inferir à vista pelo portador.",null,"observe")
 add("recuperacao_vencidos_semana","Recuperação de vencidos por semana","percent",null,"Requer coorte da carteira vencida e histórico de baixas; mantém referência.",null,"observe")
 for(let i=1;i<=4;i++)add("curva_recebimento_faixa_"+i,"Recebimento a prazo · faixa "+i,"percent",null,"Curva de recebimento 2.3.14. Requer vínculo emissão–baixa.",null,"observe")
 for(let i=1;i<=4;i++){
  const matches=p.filter(r=>Number(r?.linha)===i),r=matches.length===1?matches[0]:null
  const total=numeric(r?.valor),covered=numeric(r?.com_prazo),days=numeric(r?.pmp)
  const ratio=total!==null&&total>0&&covered!==null&&covered<=total?covered/total:null
  const usable=days!==null&&days<=365&&ratio!==null&&ratio>=.9&&r?.data_carteira===base
  add("prazo_pagamento_linha_"+i,"PMP "+["Nutrição","Saúde","Outros","Pastagem"][i-1],"days",days,"Carteira aberta atual, valor pendente ponderado por condição explícita; usa menor prazo quando cobertura ≥90% e data atual.",ratio,usable?"min":"observe")
  if(!usable)warnings.push("Prazo da linha "+i+": amostra insuficiente ou defasada; referência mantida.")
 }
 add("prazo_materia_prima","Prazo matéria-prima","days",null,"Referência específica; não substituir pelo prazo global de Nutrição.",null,"observe")
 if(!validHistory)warnings.push("Histórico dos três meses incompleto; despesas e tributos mantêm referência.")
 if(profile==="referencia")warnings.push("No motor da planilha, as observações não substituem as premissas de caixa e prazo da versão 2.3.14.")
 else warnings.push("Histórico de desembolsos é amostra observada, não comprovação de cobertura integral. Sem redução de despesas/tributos nem alongamento de prazo a partir da amostra.")
 warnings.push("Recebimentos, pessoal/encargos, recuperação de vencidos e orçamento extraordinário ainda requerem fontes específicas. Não há autorização automática.")
 const references=refs.map(r=>{const o=r.versao==="2.3.14"&&r.competencia===null?overrides.get(r.codigo):undefined;return o?{...r,valor:o.value,situacao:"referencia" as const,origem_calculo:o.source}:r})
 return {profile,base,start:valid?start:null,end:valid?end:null,rows,references,warnings,authorizesPurchases:false}
}
