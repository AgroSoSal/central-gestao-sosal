import { render, screen, cleanup } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"
import NovoPedidoPage from "./page"
import DespesasPage from "../despesas/page"
import AtendimentoPage from "../atendimento/page"

vi.mock("@/components/compras/purchase-workspace", () => ({
  PurchaseWorkspace: ({ mode }: { mode: string }) => <span>{mode}</span>,
}))
vi.mock("next/navigation", () => ({
  redirect: (href: string) => { throw new Error(href) },
}))
afterEach(cleanup)

describe("separação entre pedido, consulta e despesas", () => {
  it("renderiza a entrada de mercadorias em uma rota própria", () => {
    render(<NovoPedidoPage searchParams={Promise.resolve({ filial: "CG" })} />)
    expect(screen.getByText("order")).toBeInTheDocument()
  })
  it("mantém despesas na rota de operação específica", () => {
    render(<DespesasPage searchParams={Promise.resolve({ filial: "CG" })} />)
    expect(screen.getByText("expenses")).toBeInTheDocument()
  })
  it("redireciona os links antigos do novo pedido preservando a filial e a busca", async () => {
    await expect(AtendimentoPage({ searchParams: Promise.resolve({ novo: "1", filial: "CG", busca: "A&B" }) }))
      .rejects.toThrow("/compras/novo-pedido?filial=CG&busca=A%26B")
  })
  it("mantém Atendimento como consulta quando o link não pede criação", async () => {
    render(await AtendimentoPage({ searchParams: Promise.resolve({ filial: "CG" }) }))
    expect(screen.getByText("consultation")).toBeInTheDocument()
  })
})
