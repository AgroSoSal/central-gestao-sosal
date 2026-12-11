export const BRANCH_REQUESTS_PATH = "/compras/solicitacoes-filiais"
export const isManagerRequestPath = (path: string) => path === BRANCH_REQUESTS_PATH
export const requestBranches = {
 AN: "Anastácio", BDS: "Bandeirantes", CG: "Campo Grande",
 CX: "Coxim", PG: "Pedro Gomes", RIO: "Rio Verde",
} as const
export const requestStatuses = { NOVA: "Nova", EM_ANALISE: "Em análise", ATENDIDA: "Atendida" } as const
export function parseBranchRequest(input: Record<string, unknown>) {
 const code = typeof input.code === "string" ? input.code.trim() : ""
 const raw = typeof input.quantity === "string" ? input.quantity.trim().replace(",", ".") : ""
 const reason = typeof input.reason === "string" ? input.reason.trim() : ""
 const quantity = Number(raw)
 if (!code || code.length > 80 || !/^\d{1,7}(?:\.\d{1,3})?$/.test(raw) ||
     quantity <= 0 || quantity > 1000000 || !reason || reason.length > 500) return null
 return { code, quantity, reason }
}
