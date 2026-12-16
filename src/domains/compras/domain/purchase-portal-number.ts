export function purchasePortalNumbers(data: unknown): Map<number, number> {
  const numbers = new Map<number, number>()
  if (!Array.isArray(data)) return numbers
  for (const row of data) {
    if (typeof row !== "object" || row === null) continue
    const id = Number(row.cotacao_id)
    const number = Number(row.numero)
    if (Number.isSafeInteger(id) && id > 0 && Number.isSafeInteger(number) && number > 0) numbers.set(id, number)
  }
  return numbers
}

export function buyerOrderRetryMayHaveSaved(code: string | undefined, message: string): boolean {
  if (/requisi[cç][aã]o reutilizada/i.test(message)) return true
  return code !== "22023" && code !== "22P02" && code !== "42501"
}
