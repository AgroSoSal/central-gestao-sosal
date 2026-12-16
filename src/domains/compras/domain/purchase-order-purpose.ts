export const PURCHASE_ORDER_PURPOSES = [
  "Estoque",
  "Equalização de custo",
  "VPC - Verba de publicidade",
  "Despesas",
  "Acerto de campanha",
] as const

// Legacy values and the inferred mixed order label remain readable and valid.
export const STORED_PURCHASE_ORDER_PURPOSES = [...PURCHASE_ORDER_PURPOSES, "Despesa", "Misto"] as const
export type PurchaseOrderPurpose = typeof PURCHASE_ORDER_PURPOSES[number]

export function restorePurchaseOrderPurpose(value: unknown): PurchaseOrderPurpose | "" {
  const purpose = value === "Despesa" ? "Despesas" : value
  return PURCHASE_ORDER_PURPOSES.find(choice => choice === purpose) ?? ""
}

export function resolvePurchaseOrderPurpose(selected: PurchaseOrderPurpose | "", expenses: boolean, merchandise: boolean) {
  return selected || (expenses ? (merchandise ? "Misto" : "Despesas") : "Estoque")
}
