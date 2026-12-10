import { describe, expect, it } from "vitest"
import { hasPurchasePermission, purchaseRolePermissions, type PurchaseGrant } from "./purchase-permissions"

const buyer: PurchaseGrant = { role: "comprador", branches: ["CG"], active: true }

describe("permissões de Compras", () => {
  it("define somente Comprador e Master e permite ao Master administrar a operação", () => {
    expect(Object.keys(purchaseRolePermissions).sort()).toEqual(["comprador", "master"])
    const master: PurchaseGrant = { ...buyer, role: "master" }
    for (const action of purchaseRolePermissions.master) {
      expect(hasPurchasePermission([master], action, "CG")).toBe(true)
    }
  })
  it("permite o cadastro e envio na filial atribuída", () => {
    for (const action of ["consultar_operacao", "salvar_rascunho", "enviar_pedido", "atualizar_entrega"] as const) {
      expect(hasPurchasePermission([buyer], action, "CG")).toBe(true)
    }
  })
  it("separa filiais, aprovação, SISCOM, financeiro e administração", () => {
    expect(hasPurchasePermission([buyer], "enviar_pedido", "RIO")).toBe(false)
    for (const action of ["decidir_pedido", "vincular_pedido_aprovado", "consultar_financeiro", "gerir_verbas", "gerir_acessos"] as const) {
      expect(hasPurchasePermission([buyer], action, "CG")).toBe(false)
    }
  })
  it("nega quando o vínculo falta ou está inativo", () => {
    expect(hasPurchasePermission([], "salvar_rascunho", "CG")).toBe(false)
    expect(hasPurchasePermission([{ ...buyer, active: false }], "enviar_pedido", "CG")).toBe(false)
  })
})
