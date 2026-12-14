import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"
import { MasterEnrollment } from "./master-enrollment"

const { rpc, refresh } = vi.hoisted(() => ({ rpc: vi.fn(), refresh: vi.fn() }))
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }))
vi.mock("@/lib/supabase/client", () => ({ createSupabaseBrowserClient: () => ({ rpc }) }))
afterEach(() => { cleanup(); vi.clearAllMocks() })

const row = { id: "test", nome: "Diretoria Teste", email: "direcao@agrososal.com.br", estado: "pendente" as const, pronto: true, expira_em: null }

describe("cadastro de Master", () => {
  it("pede confirmação mostrando a conta antes de conceder", async () => {
    rpc.mockResolvedValue({ error: null })
    render(<MasterEnrollment rows={[row]} />)
    fireEvent.click(screen.getByRole("button", { name: "Liberar como Master" }))
    expect(screen.getByLabelText("Confirmar alteração de acesso")).toHaveTextContent(row.email)
    expect(rpc).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole("button", { name: "Confirmar" }))
    await waitFor(() => expect(rpc).toHaveBeenCalledWith("erp_master_decidir", { p_id: row.id, p_acao: "liberar" }))
    expect(await screen.findByText("Acesso Master liberado.")).toBeVisible()
  })
  it("não habilita a liberação de conta não ativada", () => {
    render(<MasterEnrollment rows={[{ ...row, pronto: false }]} />)
    expect(screen.getByRole("button", { name: "Liberar como Master" })).toBeDisabled()
  })
  it("preparar o cadastro mostra convite sem conceder acesso", async () => {
    rpc.mockResolvedValue({ data: { email: row.email, codigo: "codigo-ficticio", expira_em: null }, error: null })
    render(<MasterEnrollment rows={[]} />)
    fireEvent.change(screen.getByLabelText("Nome completo"), { target: { value: row.nome } })
    fireEvent.change(screen.getByLabelText("E-mail corporativo"), { target: { value: row.email } })
    fireEvent.click(screen.getByRole("button", { name: "Preparar cadastro Master" }))
    expect(await screen.findByText("codigo-ficticio")).toBeVisible()
    expect(rpc.mock.calls).toEqual([["erp_master_preparar", { p_email: row.email, p_nome: row.nome }]])
  })
})
