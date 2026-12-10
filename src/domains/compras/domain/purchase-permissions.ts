export const purchaseRolePermissions = {
  consulta: ["consultar_operacao"],
  comprador: ["consultar_operacao", "salvar_rascunho", "enviar_pedido", "atualizar_entrega"],
  operador_siscom: ["consultar_operacao", "vincular_pedido_aprovado"],
  gestor_compras: ["consultar_operacao", "salvar_rascunho", "enviar_pedido", "atualizar_entrega", "decidir_pedido"],
  financeiro_compras: ["consultar_financeiro", "gerir_verbas"],
  administrador_acessos: ["gerir_acessos"],
} as const

export type PurchaseRole = keyof typeof purchaseRolePermissions
export type PurchasePermission = (typeof purchaseRolePermissions)[PurchaseRole][number]
export type PurchaseBranch = "BDS" | "CG" | "RIO" | "CX" | "PG" | "AN"

export interface PurchaseGrant {
  role: PurchaseRole
  branches: readonly PurchaseBranch[]
  active: boolean
}

/** Evaluate grants loaded for the current authenticated user from a trusted source. */
export function hasPurchasePermission(
  grants: readonly PurchaseGrant[],
  permission: PurchasePermission,
  branch: PurchaseBranch,
): boolean {
  return grants.some(grant => {
    if (!grant.active || !grant.branches.includes(branch)) return false
    const permissions: readonly PurchasePermission[] = purchaseRolePermissions[grant.role] ?? []
    return permissions.includes(permission)
  })
}
