import {describe,it,expect} from "vitest"
import {deliveryStatus,deliverySummary,readDeliverySource,orderItems,bulkPayload,isLocalRupture,type DeliveryItem} from "./delivery-followup"
const base="2026-12-08"
const item=(code:string,changes:Partial<DeliveryItem>={}):DeliveryItem=>({loja:"SO SAL",pedido:"1",produto_codigo:code,descricao:"Produto",fornecedor_nome:"Fornecedor",fornecedor_codigo:"1",data_pedido:"2026-11-01",quantidade:20,quantidade_recebida:10,quantidade_pendente:10,valor_total:200,valor_pendente:100,situacao_recebimento:"Parcial",categoria:"mercadoria",grupo:"2. SAUDE",filial_nf:"BDS",condicao_pagamento:"30/60",previsao_entrega:null,proximo_contato:null,status_entrega:null,atualizado_em:null,estoque_local:0,giro90_local:90,...changes})
describe("follow-up de compras",()=>{
 it("classifica previsão sem misturar vencida e hoje",()=>{
  expect(deliveryStatus(item("A"),base)).toBe("sem_previsao")
  expect(deliveryStatus(item("A",{previsao_entrega:"2026-12-07"}),base)).toBe("atrasada")
  expect(deliveryStatus(item("A",{previsao_entrega:base}),base)).toBe("proximos7")
  expect(deliveryStatus(item("A",{previsao_entrega:"2026-12-15"}),base)).toBe("proximos7")
  expect(deliveryStatus(item("A",{previsao_entrega:"2026-12-16"}),base)).toBe("futura")
 })
 it("conta itens, pedidos distintos, recebimentos e valores conhecidos",()=>{
  const rows=[item("A"),item("B",{previsao_entrega:"2026-12-07",valor_pendente:null}),item("C",{loja:"COXIM",categoria:"despesa",quantidade_recebida:0,previsao_entrega:"2026-12-15"})]
  expect(deliverySummary(rows,base)).toMatchObject({items:3,orders:2,late:1,soon:1,missing:1,partial:2,rupture:2,value:200,missingValue:1})
 })
 it("não transforma saldo ausente, despesa ou giro zero em ruptura",()=>{
  expect(isLocalRupture(item("A",{estoque_local:null}))).toBe(false)
  expect(isLocalRupture(item("A",{giro90_local:null}))).toBe(false)
  expect(isLocalRupture(item("A",{giro90_local:0}))).toBe(false)
  expect(isLocalRupture(item("A",{categoria:"despesa"}))).toBe(false)
 })
 it("lote mantém a filial e inclui itens ocultos pelos filtros com versão",()=>{
  const a=item("A"),b=item("B",{categoria:"despesa",atualizado_em:"2026-12-08T12:00:00Z"})
  const rows=orderItems([a,b,item("C",{loja:"COXIM"}),item("D",{pedido:"2"})],a)
  expect(bulkPayload(rows)).toEqual([{codigo:"A",versao:null},{codigo:"B",versao:b.atualizado_em}])
 })
 it("rejeita lista truncada, duplicidade e saldo sem pendência",()=>{
  const a=item("A")
  expect(readDeliverySource({base,total:1,rows:[a]})).not.toBeNull()
  expect(readDeliverySource({base,total:2,rows:[a]})).toBeNull()
  expect(readDeliverySource({base,total:2,rows:[a,a]})).toBeNull()
  expect(readDeliverySource({base,total:1,rows:[{...a,quantidade_pendente:0}]})).toBeNull()
 })
})
