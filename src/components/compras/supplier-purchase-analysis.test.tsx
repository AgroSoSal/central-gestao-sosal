import { afterEach, describe, expect, it, vi } from "vitest"
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react"
import { SupplierPurchaseAnalysis, type SupplierAnalysisRow } from "./supplier-purchase-analysis"

afterEach(cleanup)

function row(code: string, description: string, options: Partial<Omit<SupplierAnalysisRow, "product">> = {}, group = "1.NUTRIÇÃO", brand = "Só Sal"): SupplierAnalysisRow {
  return {
    product: {
      produto_cod: code, descricao: description, marca: brand, fornecedor: "Fornecedor de teste", grupo_subgrupo: group, linha: 1,
      estoque_qtde: null, pedido_pendente_qtde: null, venda_qtde_90d: null, venda_valor_90d: null, cmv_90d: null, ultimo_custo: null, preco_venda_medio: null,
    },
    curve: null, marginPercent: null, suggestedQuantity: null, stock: null, pending: null, sold90: null, coverageDays: null, ...options,
  }
}

describe("análise de estoque do fornecedor", () => {
  it("filtra sugestões indisponíveis separadamente de zero, e limpa filtros", () => {
    const rows = [row("01", "Nutrição Bovina", { suggestedQuantity: 0 }), row("02", "Sem base"), row("03", "Com sugestão", { suggestedQuantity: 15 })]
    render(<SupplierPurchaseAnalysis rows={rows} supplierName="Teste" complete={false} addedCodes={[]} onAdd={vi.fn()} />)
    expect(screen.getByRole("status")).toHaveTextContent("Lista parcial")
    const suggestion = screen.getByRole("combobox", { name: "Sugestão" })
    fireEvent.change(suggestion, { target: { value: "unknown" } })
    expect(screen.getByText("Sem base")).toBeInTheDocument()
    expect(screen.queryByText("Nutrição Bovina")).not.toBeInTheDocument()
    fireEvent.change(suggestion, { target: { value: "no" } })
    expect(screen.getByText("Nutrição Bovina")).toBeInTheDocument()
    expect(screen.queryByText("Sem base")).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole("button", { name: "Limpar filtros" }))
    expect(screen.getByRole("rowheader", { name: "Com sugestão" })).toBeInTheDocument()
    const unavailableRow = screen.getByRole("row", { name: /Sem base/ })
    expect(within(unavailableRow).getAllByText("—")).toHaveLength(7)
  })

  it("combina texto sem acentos, marca, grupo, curva e intervalo de margem", () => {
    render(<SupplierPurchaseAnalysis rows={[
      row("01", "Nutrição A", { curve: "A", marginPercent: 10 }),
      row("02", "Nutrição B", { curve: "B", marginPercent: 25 }),
      row("03", "Nutrição C", { curve: "A", marginPercent: 25 }, "2.SAÚDE", "Outra marca"),
    ]} supplierName="Teste" complete addedCodes={[]} onAdd={vi.fn()} />)
    const filter = (name: string, input: string) => fireEvent.change(screen.getByLabelText(name), { target: { value: input } })
    filter("Produto ou código", "nutricao")
    filter("Marca", "Só Sal")
    filter("Grupo / subgrupo", "1.NUTRIÇÃO")
    filter("Curva ABC da lista", "A")
    filter("Margem mín. (%)", "8")
    filter("Margem máx. (%)", "12")
    expect(screen.getByText("Nutrição A")).toBeInTheDocument()
    expect(screen.queryByText("Nutrição B")).not.toBeInTheDocument()
    expect(screen.queryByText("Nutrição C")).not.toBeInTheDocument()
    filter("Margem mín. (%)", "20")
    expect(screen.getByRole("alert")).toHaveTextContent("não pode ser maior")
  })

  it("só adiciona o produto original por ação explícita, respeitando elegibilidade, duplicados e limite", () => {
    const rows = [row("01", "Liberado"), row("02", "Não liberado", {}, "9.SERVIÇO"), row("03", "Já no pedido")]
    const onAdd = vi.fn()
    const { rerender } = render(<SupplierPurchaseAnalysis rows={rows} supplierName="Teste" complete addedCodes={["03"]} onAdd={onAdd} />)
    expect(onAdd).not.toHaveBeenCalled()
    expect(screen.getByRole("button", { name: "Não elegível: 02" })).toBeDisabled()
    expect(screen.getByRole("button", { name: "Adicionado: 03" })).toBeDisabled()
    fireEvent.click(screen.getByRole("button", { name: "Adicionar: 01" }))
    expect(onAdd).toHaveBeenCalledExactlyOnceWith(rows[0].product)
    rerender(<SupplierPurchaseAnalysis rows={rows} supplierName="Teste" complete addedCodes={Array.from({ length: 40 }, (_, index) => String(index + 100))} onAdd={onAdd} />)
    expect(screen.getByRole("button", { name: "Limite de 40: 01" })).toBeDisabled()
  })

  it("ordena e pagina mantendo valores indisponíveis no fim", () => {
    const rows = Array.from({ length: 21 }, (_, index) => row(String(index), `Produto ${index}`, { stock: index || null }))
    render(<SupplierPurchaseAnalysis rows={rows} supplierName="Teste" complete addedCodes={[]} onAdd={vi.fn()} />)
    fireEvent.click(screen.getByRole("button", { name: "Estoque" }))
    expect(screen.getByRole("columnheader", { name: "Estoque" })).toHaveAttribute("aria-sort", "ascending")
    expect(screen.queryByText("Produto 0")).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole("button", { name: "Próxima" }))
    expect(screen.getByText("Produto 0")).toBeInTheDocument()
    expect(screen.queryByText("Produto 1")).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole("button", { name: "Estoque" }))
    expect(screen.getAllByRole("rowheader")[0]).toHaveTextContent("Produto 20")
    expect(screen.getByRole("columnheader", { name: "Estoque" })).toHaveAttribute("aria-sort", "descending")
  })
})
