import {beforeEach,describe,expect,it,vi} from "vitest"
import {decideNewPurchaseOrder,testNewPurchaseOrder} from "./internal-decision-action"
const {makeClient,canManage}=vi.hoisted(()=>({makeClient:vi.fn(),canManage:vi.fn()}))
vi.mock("@/lib/supabase/server",()=>({createSupabaseServerClient:makeClient}))
vi.mock("@/domains/compras/server/purchase-financial-access",()=>({hasPurchaseFinancialAccess:canManage}))
const user={id:"eab32a9d-edd0-41d9-92c9-3b2d34e80c35"}
const valid={request:"b9e95f5c-c4cd-4a2b-b7b4-c59d94a4600f",branch:"CG",items:[{
 produto_codigo:"200188",quantidade:6,custo_unitario:1286.25,desconto_percentual:0,descricao:null,marca:null,
 fornecedor:"FORNECEDOR TESTE",comprador:"TESTE",frete:"CIF",condicao_pagamento:"30",prazo_entrega_dias:7,
 chegada_prevista:"2026-12-16",rateio_filiais:null,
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
 it.each(["Misto","Despesa"] as const)("registra um pedido de %s apenas para revisão",async(finalidade)=>{
  const rpc=session().mockResolvedValueOnce({data:[],error:null}).mockResolvedValueOnce({
   data:{estado:"EM_ANALISE",motivos:[],cotacao_id:43,pedido_id:null},error:null,
  })
  const service={...valid.items[0],produto_codigo:"106399",descricao:"Manutenção industrial",quantidade:1,
   cabecalho_web:{data_pedido:"2026-12-09",finalidade,fornecedor_codigo:"472",transportadora:"",endereco_entrega:"",
    informacoes_fiscais:"",parcelas:"1",primeira:"30",intervalo:"",condicao_digitada:"30",data_entrega_digitada:""}}
  const input={...valid,items:finalidade==="Misto"?[service,valid.items[0]]:[service]}
  vi.stubEnv("SOSAL_INTERNAL_ORDER_HMAC","a".repeat(64))
  try{
   expect(await decideNewPurchaseOrder(input)).toMatchObject({ok:true,status:"EM_ANALISE",pedido_id:null})
   expect(rpc.mock.calls.map(([name])=>name)).toEqual(["fn_listar_decisoes_compra","fn_gestao_pedido_decisao_interna_registrar"])
   const envelope=JSON.parse(rpc.mock.calls[1][1].p_envelope)
   expect(envelope.commercial.itens).toEqual(input.items)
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
