import {beforeEach,describe,expect,it,vi} from "vitest"
import {decideNewPurchaseOrder,submitPurchaseBatch,testNewPurchaseOrder} from "./internal-decision-action"
const {makeClient,canManage}=vi.hoisted(()=>({makeClient:vi.fn(),canManage:vi.fn()}))
vi.mock("@/lib/supabase/server",()=>({createSupabaseServerClient:makeClient}))
vi.mock("@/domains/compras/server/purchase-financial-access",()=>({hasPurchaseFinancialAccess:canManage}))
const user={id:"eab32a9d-edd0-41d9-92c9-3b2d34e80c35"}
const sellerHeader={vendedor_fornecedor:"Vendedor de teste",data_pedido:"2026-12-09",finalidade:"Estoque",fornecedor_codigo:"472",transportadora:"",endereco_entrega:"",informacoes_fiscais:"",parcelas:"1",primeira:"30",intervalo:"",condicao_digitada:"30",data_entrega_digitada:""}
const valid={request:"b9e95f5c-c4cd-4a2b-b7b4-c59d94a4600f",branch:"CG",items:[{
 produto_codigo:"200188",quantidade:6,custo_unitario:1286.25,desconto_percentual:0,descricao:null,marca:null,
 fornecedor:"FORNECEDOR TESTE",comprador:"TESTE",frete:"CIF",condicao_pagamento:"30",prazo_entrega_dias:7,
 chegada_prevista:"2026-12-16",rateio_filiais:null,cabecalho_web:sellerHeader,
}],notes:null}
function session(active=true){
 const rpc=vi.fn().mockResolvedValue({data:[],error:null})
 makeClient.mockResolvedValue({auth:{getUser:async()=>({data:{user:active?user:null},error:null})},rpc})
 return rpc
}
describe("ação de decisão interna do Novo pedido",()=>{
 beforeEach(()=>{vi.clearAllMocks();canManage.mockResolvedValue(true)})
 it("teste aprovado e reprovado usam o motor sem RPC de gravação",async()=>{
  const rpc=session()
  const within=await testNewPurchaseOrder("dentro"),outside=await testNewPurchaseOrder("fora")
  expect(within).toMatchObject({ok:true,test:true,status:"APROVADO_INTERNO",pedido_id:null})
  expect(outside).toMatchObject({ok:true,test:true,status:"REPROVADO",reasons:["VERBA_INSUFICIENTE"],pedido_id:null})
  expect(rpc).not.toHaveBeenCalled()
 })
 it("não permite executar cenários de teste para comprador comum",async()=>{
  session();canManage.mockResolvedValue(false)
  expect(await testNewPurchaseOrder("dentro")).toMatchObject({ok:false})
 })
 it("sem usuário não calcula nem registra",async()=>{
  const rpc=session(false)
  expect(await decideNewPurchaseOrder(valid)).toMatchObject({ok:false,retry:false})
  expect(rpc).not.toHaveBeenCalled()
 })
 it("envia direto para revisão sem consultar OTB, inclusive se a primeira competência tiver saldo",async()=>{
  const rpc=session().mockResolvedValueOnce({data:[],error:null}).mockResolvedValueOnce({
   data:{estado:"EM_ANALISE",motivos:[],cotacao_id:42,pedido_id:null},error:null,
  })
  vi.stubEnv("SOSAL_INTERNAL_ORDER_HMAC","a".repeat(64))
  try{
   expect(await decideNewPurchaseOrder({...valid,status:"APROVADO_INTERNO"})).toMatchObject({ok:true,status:"EM_ANALISE",cotacao_id:42,pedido_id:null})
   expect(rpc.mock.calls.map(([name])=>name)).toEqual(["fn_listar_decisoes_compra","fn_gestao_pedido_decisao_interna_registrar"])
   const envelope=JSON.parse(rpc.mock.calls[1][1].p_envelope)
   expect(envelope).toMatchObject({request:valid.request,decision:{status:"EM_ANALISE",reasons:[],total:null},classification:[]})
  }finally{vi.unstubAllEnvs()}
 })
 it.each(["Misto","Despesa","Despesas","Equalização de custo","VPC - Verba de publicidade","Acerto de campanha"] as const)("preserva a finalidade %s no envio para revisão",async(finalidade)=>{
  const rpc=session().mockResolvedValueOnce({data:[],error:null}).mockResolvedValueOnce({
   data:{estado:"EM_ANALISE",motivos:[],cotacao_id:43,pedido_id:null},error:null,
  })
  const service={...valid.items[0],produto_codigo:"106399",descricao:"Manutenção industrial",quantidade:1,
   cabecalho_web:{vendedor_fornecedor:"Vendedor de teste",data_pedido:"2026-12-09",finalidade,...(["Misto","Despesa","Despesas"].includes(finalidade)?{centro_custo:"CENTRO DE CUSTO MARKETING"}:{}),fornecedor_codigo:"472",transportadora:"",endereco_entrega:"",
    informacoes_fiscais:"",parcelas:"1",primeira:"30",intervalo:"",condicao_digitada:"30",data_entrega_digitada:""}}
  const input={...valid,items:finalidade==="Misto"?[service,{...valid.items[0],cabecalho_web:undefined}]:[service]}
  vi.stubEnv("SOSAL_INTERNAL_ORDER_HMAC","a".repeat(64))
  try{
   expect(await decideNewPurchaseOrder(input)).toMatchObject({ok:true,status:"EM_ANALISE",pedido_id:null})
   expect(rpc.mock.calls.map(([name])=>name)).toEqual(["fn_listar_decisoes_compra","fn_gestao_pedido_decisao_interna_registrar"])
   const envelope=JSON.parse(rpc.mock.calls[1][1].p_envelope)
   expect(envelope.commercial.itens).toEqual(JSON.parse(JSON.stringify(input.items)))
   expect(envelope.classification).toEqual([])
  }finally{vi.unstubAllEnvs()}
 })
 it("sem chave provisionada não usa um caminho inseguro de gravação",async()=>{
  const rpc=session()
  vi.stubEnv("SOSAL_INTERNAL_ORDER_HMAC","")
  try{expect(await decideNewPurchaseOrder(valid)).toMatchObject({ok:false,retry:true})
   expect(rpc.mock.calls.map(([name])=>name)).toEqual(["fn_listar_decisoes_compra"])
  }finally{vi.unstubAllEnvs()}
 })
})

describe("envio multifilial",()=>{
 const header={vendedor_fornecedor:"Vendedor de teste",data_pedido:"2026-12-09",finalidade:"Estoque",fornecedor_codigo:"472",transportadora:"",endereco_entrega:"",
  informacoes_fiscais:"",parcelas:"1",primeira:"30",intervalo:"",condicao_digitada:"30",data_entrega_digitada:""}
 const orders=[
  {...valid,branch:"BDS",items:[{...valid.items[0],quantidade:4,cabecalho_web:header}]},
  {...valid,request:"b9e95f5c-c4cd-4a2b-b7b4-c59d94a4600e",items:[{...valid.items[0],quantidade:6,cabecalho_web:header}]},
 ]
 const ids=[{branch:"BDS",id:100},{branch:"CG",id:101}]
 beforeEach(()=>vi.clearAllMocks())
 it("Master envia todos os envelopes assinados numa única chamada e apenas em análise",async()=>{
  const rpc=session().mockResolvedValueOnce({data:[],error:null}).mockResolvedValueOnce({data:ids,error:null})
  vi.stubEnv("SOSAL_INTERNAL_ORDER_HMAC","a".repeat(64))
  try{
   expect(await submitPurchaseBatch(orders,false)).toEqual({ok:true,orders:ids})
   expect(rpc.mock.calls.map(([name])=>name)).toEqual(["fn_listar_decisoes_compra","fn_gestao_pedido_decisao_interna_registrar"])
   const signed=rpc.mock.calls[1][1].p_lote
   expect(signed.map((x:{p_envelope:string})=>JSON.parse(x.p_envelope).decision.status)).toEqual(["EM_ANALISE","EM_ANALISE"])
   expect(signed.every((x:{p_assinatura:string})=>/^[0-9a-f]{64}$/.test(x.p_assinatura))).toBe(true)
  }finally{vi.unstubAllEnvs()}
 })
 it("Comprador usa uma única transação e preserva a quantidade por filial",async()=>{
  const rpc=session().mockResolvedValueOnce({data:ids,error:null})
  expect(await submitPurchaseBatch(orders,true)).toEqual({ok:true,orders:ids})
  expect(rpc).toHaveBeenCalledTimes(1)
  expect(rpc.mock.calls[0]).toMatchObject(["compras_comprador_gravar",{p_lote:[
    {p_filial:"BDS",p_itens:[{quantidade:4}]},{p_filial:"CG",p_itens:[{quantidade:6}]},
  ]}])
 })
 it("não duplica frete no lote e não aceita um retorno parcial",async()=>{
  const rpc=session().mockResolvedValueOnce({data:[ids[0]],error:null})
  const a=orders.map(o=>({...o,items:o.items.map(i=>({...i,cabecalho_web:{...header,custos_informados_centavos:{frete:500}}}))}))
  expect(await submitPurchaseBatch(a,true)).toMatchObject({ok:false,retry:false})
  expect(rpc).not.toHaveBeenCalled()
  expect(await submitPurchaseBatch(orders,true)).toMatchObject({ok:false,retry:true})
 })
})

it("exige vendedor ao enviar, sem consultar banco com pedido incompleto",async()=>{
 const rpc=session()
 const item={...valid.items[0],cabecalho_web:{...sellerHeader,vendedor_fornecedor:"  "}}
 expect(await decideNewPurchaseOrder({...valid,items:[item]})).toMatchObject({ok:false,message:"Informe o vendedor do fornecedor."})
 expect(rpc).not.toHaveBeenCalled()
})
