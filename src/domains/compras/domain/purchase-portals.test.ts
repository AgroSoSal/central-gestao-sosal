import { describe,expect,it } from "vitest"
import { isBuyerPreviewPath,isPurchasePortal,purchasePortals } from "./purchase-portals"

describe("áreas de trabalho de compras",()=>{
 it("mantém exatamente as seis funções do comprador",()=>{
  expect(purchasePortals.comprador.links.map(([,href])=>href)).toEqual([
   "/compras/portal/comprador","/compras/comprador/necessidades","/compras/comprador/transferencias","/compras/novo-pedido","/compras/comprador/pedidos","/compras/comprador/entregas",
  ])
 })
 it("usa navegação compacta apenas na prévia comprador",()=>{
  expect(isBuyerPreviewPath("/compras/portal/comprador")).toBe(true)
  expect(isBuyerPreviewPath("/compras/comprador/transferencias")).toBe(true)
  expect(isBuyerPreviewPath("/compras/comprador/pedidos/42")).toBe(true)
  for(const path of ["/compras/portal/gerencial","/compras/portal/operador","/compras/otb","/compras/gerenciar","/compras/portal/comprador-outro"])expect(isBuyerPreviewPath(path)).toBe(false)
 })
 it("não transforma a escolha de ambiente em permissões",()=>{
  expect(isPurchasePortal("comprador")).toBe(true)
  expect(isPurchasePortal("master")).toBe(false)
  expect(isPurchasePortal("__proto__")).toBe(false)
 })
})
