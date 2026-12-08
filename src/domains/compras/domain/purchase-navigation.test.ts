import { describe,expect,it } from "vitest"
import { purchaseGroups } from "./purchase-navigation"

describe("navegação de compras",()=>{
 it("classifica cada rota em apenas um grupo",()=>{
  const paths=purchaseGroups.reduce<string[]>((all,group)=>[...all,...group.links.map(([,path])=>String(path))],[])
  expect(new Set(paths).size).toBe(paths.length)
 })
 it("mantém as rotas que gravam na operação, sem confundir filtros com inputs",()=>{
  const operational=purchaseGroups[0].links.map(([,path])=>String(path))
  const consultation=purchaseGroups[1].links.map(([,path])=>String(path))
  for(const path of ["/compras/novo-pedido","/compras/despesas","/compras/gerenciar","/compras/follow-up","/compras/pedidos-web/gerenciar","/compras/liquidacao-acoes","/compras/producao-propria","/compras/entradas-manuais","/compras/otb/premissas"]) {
   expect(operational).toContain(path)
   expect(consultation).not.toContain(path)
  }
  for(const path of ["/compras","/compras/pedidos-web","/compras/dashboard","/compras/atendimento","/compras/otb","/compras/previsao","/compras/recebimentos","/compras/plano-estoque"])expect(consultation).toContain(path)
 })
})
