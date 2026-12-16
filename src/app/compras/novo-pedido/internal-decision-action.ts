"use server"

import {createHmac} from "node:crypto"
import {CASSILANDIA_PURCHASE_BRANCH} from "@/domains/compras/domain/purchase-order-destination"
import {z} from "zod"
import {readSupplierSalesperson,supplierSalesperson} from "@/domains/compras/domain/purchase-supplier-salesperson"
import {purchaseNeedsCostCenter,readPurchaseCostCenter} from "@/domains/compras/domain/purchase-cost-centers"
import {readPurchaseUnit} from "@/domains/compras/domain/purchase-network-reference"
import {STORED_PURCHASE_ORDER_PURPOSES} from "@/domains/compras/domain/purchase-order-purpose"
import {DECLARED_COST_MAX_CENTS} from "@/domains/compras/domain/purchase-declared-costs"
const costCents=z.number().int().min(0).max(DECLARED_COST_MAX_CENTS).optional()
import {createSupabaseServerClient} from "@/lib/supabase/server"
import {hasPurchaseFinancialAccess} from "@/domains/compras/server/purchase-financial-access"
import {otbBuyingWindow} from "@/domains/compras/server/load-otb-snapshot"
import {evaluateInternalOrder,type DecisionSources,type InternalReason,type InternalStatus} from "@/domains/compras/domain/internal-order-decision"

const date=z.string().regex(/^20\d{2}-\d{2}-\d{2}$/)
const item=z.object({
 produto_codigo:z.string().trim().min(1).max(40),
 unidade_medida:z.string().refine(v=>!!v&&readPurchaseUnit(v)===v).optional(),
 quantidade:z.number().int().min(1).max(100_000_000),
 custo_unitario:z.number().positive().max(1e9),
 desconto_percentual:z.number().min(0).lt(100),
 descricao:z.string().max(180).nullable(),marca:z.string().max(100).nullable(),
 fornecedor:z.string().min(1).max(150),comprador:z.string().max(120),
 frete:z.enum(["CIF","FOB"]),condicao_pagamento:z.string().trim().min(1).max(120),
 prazo_entrega_dias:z.number().int().min(0).max(365),chegada_prevista:date,
 rateio_filiais:z.array(z.number().int().min(0).max(100_000_000)).length(6).nullable(),
 cabecalho_web:z.object({data_pedido:date,finalidade:z.enum(STORED_PURCHASE_ORDER_PURPOSES),fornecedor_codigo:z.string().max(100),
  venda_casada:z.boolean().optional(),
  vendedor_fornecedor:supplierSalesperson.optional(),
  centro_custo:z.string().refine(v=>readPurchaseCostCenter(v)===v&&v!=="").optional(),
  transportadora:z.string().max(500),endereco_entrega:z.string().max(500),informacoes_fiscais:z.string().max(2000),
  custos_informados_centavos:z.strictObject({ipi:costCents,icms:costCents,st:costCents,outros:costCents,frete:costCents}).optional(),
  parcelas:z.string().max(16),primeira:z.string().max(16),intervalo:z.string().max(16),
  condicao_digitada:z.string().max(120),data_entrega_digitada:z.union([date,z.literal("")])}).optional(),
})
const costCenterMissing=(items:z.infer<typeof item>[])=>items.some(({cabecalho_web:h})=>h&&purchaseNeedsCostCenter(h.finalidade)&&!h.centro_custo)
const payload=z.object({request:z.uuid(),branch:z.enum(["REDE","BDS","CG","RIO","CX","PG","AN",CASSILANDIA_PURCHASE_BRANCH]),
 items:z.array(item).min(1).max(40),notes:z.string().max(2000).nullable()})

type ActionResult={ok:false;retry:boolean;message:string}|{ok:true;status:InternalStatus;reasons:InternalReason[];test:boolean;cotacao_id:number|null;pedido_id:number|null}

export async function decideNewPurchaseOrder(input:unknown):Promise<ActionResult>{
 const parsed=payload.safeParse(input)
 if(!parsed.success)return {ok:false,retry:false,message:"Revise fornecedor, quantidades, custos e condições do pedido."}
 const {request,branch,items,notes}=parsed.data
 if(!readSupplierSalesperson(items[0].cabecalho_web?.vendedor_fornecedor))return {ok:false,retry:false,message:"Informe o vendedor do fornecedor."}
 if(costCenterMissing(items))return {ok:false,retry:false,message:"Selecione o centro de custo do pedido de despesa."}
 if(new Set(items.map(i=>i.produto_codigo)).size!==items.length||new Set(items.map(i=>i.fornecedor)).size!==1||
    (branch==="REDE"&&items.some(i=>!i.rateio_filiais||i.rateio_filiais.reduce((a,b)=>a+b,0)!==i.quantidade)))
  return {ok:false,retry:false,message:"Confira fornecedor único, itens duplicados e rateio integral da rede."}
 const supabase=await createSupabaseServerClient()
 if(!supabase)return {ok:false,retry:true,message:"Conexão indisponível. Nada foi enviado."}
 const {data:{user},error}=await supabase.auth.getUser()
 if(error||!user)return {ok:false,retry:false,message:"Entre novamente pra registrar o pedido."}
 const gate=await supabase.rpc("fn_listar_decisoes_compra",{p_chaves:[]})
 if(gate.error)return {ok:false,retry:gate.error.code!=="42501",message:"Não foi possível confirmar o perfil Master ativo."}
 const now=new Date(),{todayISO:base,purchaseStart:month}=otbBuyingWindow(now)
 const key=process.env.SOSAL_INTERNAL_ORDER_HMAC
 if(!key||!/^[0-9a-f]{64}$/.test(key))return {ok:false,retry:true,message:"O envio para revisão está indisponível. Salve como rascunho para não perder o pedido."}
 const commercial={filial:branch,itens:items,observacao:notes}
 // A criação registra o pedido em revisão; verba e caixa só entram na deliberação posterior.
 const decision={status:"EM_ANALISE",reasons:[],total:null}
 const envelope=JSON.stringify({v:1,user:user.id,request,base,month,commercial,classification:[],decision,issued:Date.now()})
 const signature=createHmac("sha256",key).update(envelope,"utf8").digest("hex")
 const saved=await supabase.rpc("fn_gestao_pedido_decisao_interna_registrar",{p_envelope:envelope,p_assinatura:signature})
 if(saved.error||!saved.data)return {ok:false,retry:saved.error?.code!=="22023",message:saved.error?.code==="22023"
  ?"O banco não aceitou os dados do pedido. Confira classificação, valores e campos comerciais."
  :"Não foi possível confirmar o registro. Repita sem alterar os dados para evitar duplicidade."}
 return {ok:true,test:false,status:saved.data.estado,reasons:saved.data.motivos,cotacao_id:saved.data.cotacao_id,pedido_id:saved.data.pedido_id}
}

export async function testNewPurchaseOrder(input:unknown):Promise<ActionResult>{
 const test=z.enum(["dentro","fora"]).safeParse(input)
 if(!test.success)return {ok:false,retry:false,message:"Cenário de teste inválido."}
 const supabase=await createSupabaseServerClient()
 if(!supabase)return {ok:false,retry:true,message:"Conexão indisponível."}
 const {data:{user},error}=await supabase.auth.getUser()
 if(error||!user||!await hasPurchaseFinancialAccess(supabase,user))return {ok:false,retry:false,message:"Modo de teste restrito à gestão de Compras."}
 const now=new Date(),{todayISO:base,purchaseStart:month}=otbBuyingWindow(now)
  const fixture:DecisionSources={
   budget:{month,cashCap:10000,lines:[1,2,3,4].map(line=>({line,budget:10000,committed:0,available:test.data==="fora"&&line===2?0:10000})),coverageComplete:true,protectedAboveCashCap:false,warnings:[],authorizesPurchases:false},
   cash:{firstDueMonth:base,endDate:new Date(now.getTime()+100*86400000).toISOString().slice(0,10),limits:[{data:base,limite:10000}],authorizesPurchases:false},
   costs:[{code:"200188",group:"2.SAÚDE / TESTE",cmv90:90000,pending:false}],
  }
  const result=evaluateInternalOrder({base,month,branch:"CG",items:[{produto_codigo:"200188",quantidade:6,custo_unitario:1286.25,desconto_percentual:0,condicao_pagamento:"30",chegada_prevista:base}]},fixture)
  return {...result,ok:true,test:true,cotacao_id:null,pedido_id:null}
}

const batchPayload=z.array(payload.refine(order=>order.branch!=="REDE"&&order.items.every(i=>i.rateio_filiais===null))).min(2).max(7)
const batchIds=z.array(z.object({branch:z.enum(["BDS","CG","RIO","CX","PG","AN",CASSILANDIA_PURCHASE_BRANCH]),id:z.number().int().positive()}))
type BatchActionResult={ok:true;orders:z.infer<typeof batchIds>}|{ok:false;retry:boolean;message:string}

export async function submitPurchaseBatch(input:unknown,buyerMode:boolean):Promise<BatchActionResult>{
 const invalid={ok:false,retry:false,message:"Confira as filiais, o fornecedor e os itens do lote."} as const
 const parsed=batchPayload.safeParse(input)
 if(!parsed.success)return invalid
 const rows=parsed.data
 if(rows.some(r=>!readSupplierSalesperson(r.items[0].cabecalho_web?.vendedor_fornecedor)))return {ok:false,retry:false,message:"Informe o vendedor do fornecedor."}
 if(rows.some(r=>costCenterMissing(r.items)))return {ok:false,retry:false,message:"Selecione o centro de custo dos pedidos de despesa."}
 const first=rows[0].items[0]
 const supplierCode=first.cabecalho_web?.fornecedor_codigo.trim()
 if(!supplierCode||new Set(rows.map(r=>r.request)).size!==rows.length||new Set(rows.map(r=>r.branch)).size!==rows.length||
    rows.some(r=>new Set(r.items.map(i=>i.produto_codigo)).size!==r.items.length||
      r.items.some((i,pos)=>i.fornecedor!==first.fornecedor||i.frete!==first.frete||i.chegada_prevista!==first.chegada_prevista||
        i.condicao_pagamento!==first.condicao_pagamento||(!pos&&(!i.cabecalho_web||i.cabecalho_web.fornecedor_codigo.trim()!==supplierCode))||
        (i.cabecalho_web&&(i.cabecalho_web.endereco_entrega.trim()||Object.values(i.cabecalho_web.custos_informados_centavos??{}).some(c=>c!==0))))))return invalid
 const retry={ok:false,retry:true,message:"Não foi possível confirmar o lote. Tente novamente sem alterar os dados para evitar duplicidade."} as const
 try{
  const supabase=await createSupabaseServerClient()
  if(!supabase)return retry
  const {data:{user},error}=await supabase.auth.getUser()
  if(error||!user)return {ok:false,retry:false,message:"Entre novamente pra enviar os pedidos."}
  let result
  if(buyerMode){
   result=await supabase.rpc("compras_comprador_gravar",{p_lote:rows.map(r=>({
    p_requisicao:r.request,p_filial:r.branch,p_fornecedor:supplierCode,p_nome_fornecedor:first.fornecedor,
    p_frete:first.frete,p_condicao:first.condicao_pagamento,p_entrega:first.chegada_prevista,p_observacao:r.notes,
    p_itens:r.items.map(i=>({codigo:i.produto_codigo,unidade_medida:i.unidade_medida,quantidade:i.quantidade,custo:i.custo_unitario,desconto:i.desconto_percentual,cabecalho_web:i.cabecalho_web})),
   }))})
  }else{
   const gate=await supabase.rpc("fn_listar_decisoes_compra",{p_chaves:[]})
   if(gate.error)return gate.error.code==="42501"?invalid:retry
   const key=process.env.SOSAL_INTERNAL_ORDER_HMAC
   if(!key||!/^[0-9a-f]{64}$/.test(key))return retry
   const {todayISO:base,purchaseStart:month}=otbBuyingWindow(new Date())
   result=await supabase.rpc("fn_gestao_pedido_decisao_interna_registrar",{p_lote:rows.map(r=>{
    const p_envelope=JSON.stringify({v:1,user:user.id,request:r.request,base,month,
     commercial:{filial:r.branch,itens:r.items,observacao:r.notes},classification:[],
     decision:{status:"EM_ANALISE",reasons:[],total:null},issued:Date.now()})
    return {p_envelope,p_assinatura:createHmac("sha256",key).update(p_envelope,"utf8").digest("hex")}
   })})
  }
  if(result.error)return ["22023","42501","22P02"].includes(result.error.code)?{ok:false,retry:false,message:"Nenhum pedido foi criado. Confira se o fornecedor e as filiais estão autorizados e se os itens são válidos."}:retry
  const ids=batchIds.safeParse(result.data)
  if(!ids.success||ids.data.length!==rows.length||new Set(ids.data.map(o=>o.id)).size!==rows.length||
     new Set(ids.data.map(o=>o.branch)).size!==rows.length||ids.data.some(o=>!rows.some(r=>r.branch===o.branch)))return retry
  return {ok:true,orders:ids.data}
 }catch{return retry}
}
