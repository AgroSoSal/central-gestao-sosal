import {describe,expect,it} from "vitest"
import {buyerOrderRetryMayHaveSaved,purchasePortalNumbers} from "./purchase-portal-number"

describe("numeração de pedido e reenvio",()=>{
 it("mantém protocolo e número da filial distintos",()=>{
  expect(purchasePortalNumbers([{cotacao_id:24,numero:13714},{cotacao_id:25,numero:null}]).get(24)).toBe(13714)
  expect(purchasePortalNumbers([{cotacao_id:25,numero:null}]).has(25)).toBe(false)
  expect(purchasePortalNumbers(null).size).toBe(0)
 })
 it("mantém a mesma chave em timeout, perda de resposta e pedido já registrado",()=>{
  for(const code of [undefined,"57014","55P03","40P01"])expect(buyerOrderRetryMayHaveSaved(code,"Conexão indisponível")).toBe(true)
  expect(buyerOrderRetryMayHaveSaved("22023","Requisição reutilizada com alterações")).toBe(true)
  expect(buyerOrderRetryMayHaveSaved("22023","Confira o fornecedor")).toBe(false)
 })
})
