import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"
import { AtendimentoFornecedor, type AttendanceProduct } from "./atendimento-fornecedor"

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }))
afterEach(cleanup)

const product: AttendanceProduct = {
  produto_cod: "101", descricao: "Produto de teste", fornecedor: "Teste", marca: null,
  grupo_subgrupo: "1.01", linha: 1, estoque_qtde: null, pedido_pendente_qtde: null,
  venda_qtde_90d: null, venda_valor_90d: null, cmv_90d: null, ultimo_custo: null, preco_venda_medio: null,
}

function renderOrder(withResult = false) {
  return render(<AtendimentoFornecedor
    products={withResult ? [product] : []} branch="CG" baseDate="2026-12-09" drafts={[]}
    ddeMetas={[]} ddeObservado={[]} posicaoConectada={false} competencia="2027-01-01"
    orderEntry catalogSearch={<label>Buscar no catálogo<input /></label>}
  />)
}

describe("seções do Novo Pedido", () => {
  it("exibe os campos comerciais, fiscais e as duas buscas desde a abertura", () => {
    const { container } = renderOrder()
    expect(container.querySelector("details")).toBeNull()
    for (const name of ["Transportadora", "Observações do pedido", "Informações fiscais para conferência", "Buscar no catálogo"]) {
      expect(screen.getByLabelText(name)).toBeVisible()
    }
    expect(screen.getByRole("heading", { name: "Adicionar produto" })).toBeVisible()
    expect(screen.queryByRole("region", { name: "Simulação automática da OTB" })).not.toBeInTheDocument()
  })

  it("mantém a consulta visível depois de adicionar um item", () => {
    renderOrder(true)
    fireEvent.click(screen.getByRole("button", { name: "Adicionar Produto de teste" }))
    expect(screen.getByLabelText("Buscar no catálogo")).toBeVisible()
    expect(screen.getByRole("button", { name: "Adicionado" })).toBeDisabled()
  })
})
