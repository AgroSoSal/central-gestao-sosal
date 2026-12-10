import { describe, expect, it } from "vitest"
import { buyerPortalAllowsPath, isCorporatePurchaseEmail } from "./buyer-onboarding"

describe("primeiro acesso operacional de Compras", () => {
  it.each(["compras@agrososal.com.br", " COMPRAS@AGROSOSAL.COM.BR "])("reconhece e-mail corporativo %s", email =>
    expect(isCorporatePurchaseEmail(email)).toBe(true))
  it.each(["compras@agrososal.com.br.example.org", "compras@agrososal.com", "compras@gmail.com", "a b@agrososal.com.br", "@agrososal.com.br"])("não aceita endereço externo ou inválido %s", email =>
    expect(isCorporatePurchaseEmail(email)).toBe(false))
  it.each(["/compras/portal/comprador", "/compras/novo-pedido", "/compras/comprador/necessidades", "/compras/comprador/transferencias", "/compras/comprador/pedidos", "/compras/comprador/entregas"])("permite tela operacional %s", path =>
    expect(buyerPortalAllowsPath(path)).toBe(true))
  it.each(["/compras/comprador/pedidos/12", "/compras/portal/gerencial", "/compras/portal/administracao", "/compras/portal/operador", "/compras/otb", "/compras/dashboard", "/financeiro", "/estoque", "/metas-remuneracao", "/api/compras", "/compras/comprador/pedidos/gerenciar", "/compras/novo-pedido/administracao"])("não permite rota fora da lista %s", path =>
    expect(buyerPortalAllowsPath(path)).toBe(false))
})

describe("permissão operacional emitida pelo banco", () => {
  it("só libera com o cadastro homologado e a conta ativada", async () => {
    const { isPilotBuyer } = await import("./buyer-onboarding")
    expect(isPilotBuyer({compras_piloto_ativo:true,cadastro_compras_disponivel:true})).toBe(true)
    expect(isPilotBuyer({compras_piloto_ativo:true})).toBe(false)
    expect(isPilotBuyer({cadastro_compras_disponivel:true})).toBe(false)
    expect(isPilotBuyer({compras_piloto_ativo:"true",cadastro_compras_disponivel:true})).toBe(false)
    expect(isPilotBuyer(null)).toBe(false)
  })
})
