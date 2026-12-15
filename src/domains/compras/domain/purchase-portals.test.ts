import { describe,expect,it } from "vitest"
import { getPurchaseCommandLinks,isBuyerPreviewPath,isPurchasePortal,purchasePortals,PURCHASE_ENTRY,PURCHASE_ADMIN } from "./purchase-portals"

describe("áreas de trabalho de compras",()=>{
 it("coloca Sugestões da gerência logo depois de Necessidade de compras",()=>{
  expect(purchasePortals.comprador.links.map(([,href])=>href)).toEqual([
   "/compras/portal/comprador","/compras/comprador/necessidades","/compras/solicitacoes-filiais","/compras/revisar-vendas-casadas","/compras/comprador/transferencias","/compras/novo-pedido","/compras/comprador/pedidos","/compras/comprador/entregas",
  ])
 })
 it("mantém a navegação do comprador em todos os comandos, sem abrir subrotas de sugestões",()=>{
  for(const [,href] of purchasePortals.comprador.links){
   expect(isBuyerPreviewPath(href)).toBe(true)
   expect(isBuyerPreviewPath(href+"/")).toBe(!["/compras/solicitacoes-filiais","/compras/revisar-vendas-casadas"].includes(href))
  }
  expect(isBuyerPreviewPath("/compras/novo-pedido-antigo")).toBe(false)
  expect(isBuyerPreviewPath("/compras/solicitacoes-filiais/admin")).toBe(false)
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

describe("entrada oficial de compras",()=>{
 it("direciona a operação ao comprador e mantém administração separada",()=>{
  expect(PURCHASE_ENTRY).toBe("/compras/portal/comprador")
  expect(PURCHASE_ADMIN).toBe("/compras/portal/administracao")
  expect(purchasePortals.comprador.links.some(([,href])=>String(href)===PURCHASE_ADMIN)).toBe(false)
  expect(isBuyerPreviewPath(PURCHASE_ADMIN)).toBe(false)
  expect(purchasePortals.gerencial.links.some(([,href])=>String(href)==="/compras/consulta-siscom")).toBe(true)
 })
})

describe("atalho de revisão de pedidos",()=>{
 const queue="/compras/pedidos-web/gerenciar"
 it("mostra a fila entre Pedidos web e Follow-up para Master e Diretoria",()=>{
  const links=getPurchaseCommandLinks({reviewAccess:true,purchaseOnly:false})
  const pos=links.findIndex(([,href])=>href===queue)
  expect(links[pos-1]?.[0]).toBe("Pedidos web")
  expect(links[pos]?.[0]).toBe("Revisão de pedidos")
  expect(links[pos+1]?.[0]).toBe("Follow-up de compras")
 })
 it("preserva a barra do Comprador sem expor a fila",()=>{
  expect(getPurchaseCommandLinks({reviewAccess:false,purchaseOnly:true})).toEqual(purchasePortals.comprador.links)
  expect(getPurchaseCommandLinks({reviewAccess:true,purchaseOnly:true})).toEqual(purchasePortals.comprador.links)
  expect(getPurchaseCommandLinks({reviewAccess:false,purchaseOnly:false})).toEqual(purchasePortals.comprador.links)
  expect(isBuyerPreviewPath(queue)).toBe(false)
 })
})
