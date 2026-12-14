"use client"

import { useState, type FormEvent } from "react"
import { useRouter } from "next/navigation"
import { ShieldCheck } from "lucide-react"
import { createSupabaseBrowserClient } from "@/lib/supabase/client"

export type MasterEnrollmentRow = {
  id: string
  email: string
  nome: string
  estado: "pendente" | "liberado" | "cancelado" | "revogado"
  pronto: boolean
  expira_em: string | null
}
type Invite = { email: string; codigo: string | null; expira_em: string | null }
type Decision = "liberar" | "cancelar" | "revogar"

const field = "w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
const primary = "rounded-lg bg-[#0e1e4f] px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
const secondary = "rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-800 disabled:opacity-50"
const labels = { pendente: "Aguardando ativação", liberado: "Master ativo", cancelado: "Cadastro cancelado", revogado: "Master revogado" }
const decisions = { liberar: "Liberar como Master", cancelar: "Cancelar cadastro", revogar: "Revogar perfil Master" }

export function MasterEnrollment({ rows }: { rows: MasterEnrollmentRow[] }) {
  const router = useRouter()
  const [name, setName] = useState("")
  const [email, setEmail] = useState("")
  const [invite, setInvite] = useState<Invite | null>(null)
  const [decision, setDecision] = useState<{ row: MasterEnrollmentRow; action: Decision } | null>(null)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState("")
  const [error, setError] = useState("")

  async function prepare(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy || decision) return
    setInvite(null); setError(""); setMessage("")
    if (!/^[^@\s]+@agrososal\.com\.br$/i.test(email.trim())) {
      setError("Informe um e-mail corporativo @agrososal.com.br.")
      return
    }
    setBusy(true)
    try {
      const client = createSupabaseBrowserClient()
      if (!client) throw new Error()
      const { data, error } = await client.rpc("erp_master_preparar", { p_email: email.trim(), p_nome: name.trim() })
      if (error || !data) {
        setError(error?.code === "23505"
          ? "Já há um cadastro Master aberto ou um convite em andamento para esse e-mail."
          : "Não foi possível preparar o cadastro. Confira o e-mail e se a conta está vinculada a Compras ou já é Master.")
        return
      }
      const result = data as Invite
      setInvite(result.codigo ? result : null)
      setMessage(result.codigo
        ? "Convite gerado. O acesso Master ainda não foi liberado."
        : "Conta existente localizada. Confirme a identidade e libere o perfil quando ela estiver ativa.")
      setName(""); setEmail(""); router.refresh()
    } catch { setError("Falha de comunicação. Atualize a lista antes de tentar novamente.") }
    finally { setBusy(false) }
  }

  async function confirmDecision() {
    if (!decision || busy) return
    setBusy(true); setMessage(""); setError("")
    try {
      const client = createSupabaseBrowserClient()
      if (!client) throw new Error()
      const { error } = await client.rpc("erp_master_decidir", { p_id: decision.row.id, p_acao: decision.action })
      if (error) {
        setError("Não foi possível concluir a ação. Verifique o estado da conta e se o e-mail já foi confirmado.")
        router.refresh()
        return
      }
      setMessage(decision.action === "liberar" ? "Acesso Master liberado." : decision.action === "revogar" ? "Perfil Master revogado. A conta voltou ao perfil anterior." : "Cadastro Master cancelado.")
      if (invite?.email === decision.row.email) setInvite(null)
      setDecision(null); router.refresh()
    } catch { setError("Falha de comunicação. Atualize a lista antes de tentar novamente.") }
    finally { setBusy(false) }
  }

  async function copyInvite() {
    if (!invite?.codigo) return
    try {
      await navigator.clipboard.writeText(
        "Olá! Para ativar sua conta na Central de Gestão Só Sal, abra " + window.location.origin +
        " e clique em Ativar minha conta. E-mail: " + invite.email + " | Código: " + invite.codigo +
        " | Válido por 7 dias. Crie sua senha, confirme seu e-mail e conclua a ativação na Central. Não compartilhe o código."
      )
      setMessage("Instruções copiadas. Compartilhe em particular com o destinatário.")
    } catch { setError("Não foi possível copiar. Use o código exibido abaixo.") }
  }

  return <section aria-labelledby="master-enrollment-title" className="space-y-4 rounded-xl border bg-white p-5 text-slate-900">
    <div className="flex items-center gap-2"><ShieldCheck aria-hidden="true" size={21} /><h2 id="master-enrollment-title" className="text-xl font-bold">Cadastrar Master</h2></div>
    <p className="text-sm text-slate-700">O Master tem acesso a todos os módulos e pode decidir pedidos em revisão. Só a conta administrativa titular pode conceder ou revogar esse perfil por aqui.</p>
    <p className="text-sm text-slate-700">Primeiro, prepare o cadastro. Depois que a conta estiver ativa e o e-mail confirmado, confira a identidade e clique em <strong>Liberar como Master</strong>.</p>
    <form onSubmit={prepare} className="grid gap-3 md:grid-cols-2">
      <label className="grid gap-1 text-sm font-semibold">Nome completo<input className={field} autoComplete="name" value={name} onChange={e => setName(e.target.value)} required minLength={2} maxLength={120} /></label>
      <label className="grid gap-1 text-sm font-semibold">E-mail corporativo<input className={field} type="email" value={email} onChange={e => setEmail(e.target.value)} required maxLength={254} placeholder="nome@agrososal.com.br" /></label>
      <div className="flex flex-wrap gap-2 md:col-span-2"><button className={primary} disabled={busy || !!decision}>Preparar cadastro Master</button><button type="button" className={secondary} disabled={busy} onClick={() => router.refresh()}>Atualizar lista</button></div>
    </form>
    {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800">{error}</p>}
    {message && <p role="status" className="rounded-lg bg-blue-50 p-3 text-sm text-blue-950">{message}</p>}
    {invite?.codigo && <div className="space-y-2 rounded-lg border bg-slate-50 p-4">
      <p className="text-sm font-semibold">Código de ativação · {invite.email}</p>
      <code className="block select-all break-all text-sm">{invite.codigo}</code>
      <p className="text-xs text-slate-700">Uso único, válido por 7 dias. O código não será exibido novamente. Não envie senha.</p>
      <button type="button" className={secondary} onClick={copyInvite}>Copiar instruções de ativação</button>
    </div>}
    {decision && <div className="space-y-2 rounded-lg border border-amber-300 bg-amber-50 p-4" aria-label="Confirmar alteração de acesso">
      <p className="text-sm"><strong>{decisions[decision.action]}:</strong> {decision.row.nome} · {decision.row.email}</p>
      <p className="text-sm">{decision.action === "liberar"
        ? "Esta conta poderá ver todo o sistema e decidir pedidos. Confirme que o e-mail pertence à pessoa autorizada."
        : decision.action === "revogar" ? "Retira a permissão Master e restaura o perfil anterior." : "Cancela a solicitação; se o convite emitido por aqui não foi ativado, ele também será cancelado."}</p>
      <div className="flex gap-2"><button type="button" className={primary} onClick={confirmDecision} disabled={busy}>Confirmar</button><button type="button" className={secondary} onClick={() => setDecision(null)} disabled={busy}>Voltar</button></div>
    </div>}
    {rows.length === 0 ? <p className="text-sm text-slate-600">Nenhum cadastro Master iniciado por esta tela.</p> : <ul className="space-y-2">
      {rows.map(row => <li key={row.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border p-3">
        <div className="min-w-0 text-sm"><p className="font-semibold">{row.nome}</p><p className="break-all text-slate-600">{row.email}</p><p>{row.pronto ? "Conta ativa · pronta para liberação" : labels[row.estado]}</p></div>
        <div className="flex flex-wrap gap-2">
          {row.estado === "pendente" && <><button type="button" className={primary} disabled={!row.pronto || busy} onClick={() => setDecision({ row, action: "liberar" })}>Liberar como Master</button><button type="button" className={secondary} disabled={busy} onClick={() => setDecision({ row, action: "cancelar" })}>Cancelar cadastro</button></>}
          {row.estado === "liberado" && <button type="button" className={secondary} disabled={busy} onClick={() => setDecision({ row, action: "revogar" })}>Revogar perfil Master</button>}
        </div>
      </li>)}
    </ul>}
  </section>
}
