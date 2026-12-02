import { redirect } from "next/navigation"

// Detalhes bancários não pertencem ao módulo operacional. A consulta interna permanece no histórico do repositório e no Supabase.
export default function Page() {
  redirect("/compras/otb")
}
