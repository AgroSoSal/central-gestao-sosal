import { BRANCH_REQUESTS_PATH } from "./branch-requests"
import { purchasePortals } from "./purchase-portals"

export function buyerPortalAllowsPath(path: string): boolean {
  return path === BRANCH_REQUESTS_PATH || purchasePortals.comprador.links.some(([,href]) => href === path)
}

export function isCorporatePurchaseEmail(value: string): boolean {
  const email = value.trim().toLowerCase()
  return email.length <= 254 && /^[^@\s]+@agrososal\.com\.br$/.test(email)
}

type OperationalAccess = { compras_piloto_ativo?: unknown; cadastro_compras_disponivel?: unknown }
/** Only pass the authenticated response from erp_acesso_estado. */
export function isPilotBuyer(state: OperationalAccess | null | undefined): boolean {
  return state?.cadastro_compras_disponivel === true && state.compras_piloto_ativo === true
}
