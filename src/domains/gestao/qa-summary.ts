import { z } from "zod"

const count = z.number().int().nonnegative()
const timestamp = z.string().datetime({ offset: true })
export const qaSchema = z.object({
  dia: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  executado_em: timestamp,
  alertas: count,
  cargas: z.array(z.object({
    tabela: z.string(), registros: count, registrados: count.nullable(),
    diferenca: z.number().int().nullable(), atualizado_em: timestamp.nullable(),
    situacao: z.enum(["ok", "sem_controle", "divergencia", "revisar_recencia"])
  })),
  chaves_candidatas: z.array(z.object({ tabela: z.string(), grupos: count, excedentes: count })),
  recencia_rpa: z.array(z.object({ fonte: z.string(), ultimo: timestamp.nullable() })),
  historico: z.array(z.object({ dia: z.string(), executado_em: timestamp, alertas: count }))
})
export type QaSnapshot = z.infer<typeof qaSchema>
export function parseQaSnapshot(input: unknown) {
  return qaSchema.safeParse(input)
}
export function summarizeQa(snapshot: QaSnapshot) {
  return {
    records: snapshot.cargas.reduce((n, c) => n + c.registros, 0),
    reconciled: snapshot.cargas.filter(c => c.situacao === "ok").length,
    extraRows: snapshot.chaves_candidatas.reduce((n, c) => n + c.excedentes, 0),
    alerts: snapshot.alertas
  }
}
