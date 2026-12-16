import {describe,expect,it} from "vitest"
import {isMobilePurchaseMainLink} from "./purchase-mobile-navigation"
import {PURCHASE_ENTRY,PURCHASE_REVIEW_QUEUE} from "./purchase-portals"
describe("atalhos de Compras no celular",()=>{
 it("mantém entrada, novo pedido e pedidos visíveis para comprador",()=>{
  expect([PURCHASE_ENTRY,"/compras/novo-pedido","/compras/comprador/pedidos"].every(p=>isMobilePurchaseMainLink(p,false))).toBe(true)
  expect(isMobilePurchaseMainLink(PURCHASE_REVIEW_QUEUE,false)).toBe(false)
 })
 it("destaca revisão para Master sem eliminar os demais comandos",()=>{
  expect(isMobilePurchaseMainLink(PURCHASE_REVIEW_QUEUE,true)).toBe(true)
  expect(isMobilePurchaseMainLink("/compras/comprador/pedidos",true)).toBe(false)
  expect(isMobilePurchaseMainLink("/compras/comprador/necessidades",true)).toBe(false)
 })
})
