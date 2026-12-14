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
    initialQuantities={withResult ? {"101":"3"} : {}} orderEntry suppliers={[{codigo:"472",nome:"Distribuidora Lopes"}]}
  />)
}

describe("seções do Novo Pedido", () => {
  it("exibe os campos comerciais, fiscais e uma única busca desde a abertura", () => {
    const { container } = renderOrder()
    expect(container.querySelector("details")).toBeNull()
    for (const name of ["Transportadora", "Observações do pedido", "Informações fiscais para conferência"]) {
      expect(screen.getByLabelText(name)).toBeVisible()
    }
    expect(screen.getByRole("heading", { name: "Adicionar produto" })).toBeVisible()
    expect(screen.getByRole("searchbox", { name: "Buscar produto para adicionar" })).toBeVisible()
    expect(screen.queryByLabelText("Buscar no catálogo")).not.toBeInTheDocument()
    expect(screen.queryByRole("heading", { name: "Consulta completa do catálogo" })).not.toBeInTheDocument()
    expect(screen.queryByRole("region", { name: "Simulação automática da OTB" })).not.toBeInTheDocument()
  })

  it("exibe impostos e frete opcionais sem somar ao total",()=>{
    renderOrder()
    for(const field of ["IPI (R$)","ICMS (R$)","ICMS-ST (R$)","Outros (R$)","Custo da transportadora (R$)"]){
      const input=screen.getByLabelText(field)
      expect(input).toBeVisible()
      expect(input).not.toBeRequired()
      fireEvent.change(input,{target:{value:"1.234,56"}})
      expect(input).toHaveValue("1.234,56")
    }
    expect(screen.getByText(/não alteram o total negociado/i)).toBeVisible()
  })
  it("deriva parcelas e intervalo da condição, sem pedir o primeiro prazo duas vezes",()=>{
    renderOrder()
    const terms=screen.getByLabelText("Condição de pagamento")
    const installments=screen.getByLabelText("Nº de parcelas")
    const interval=screen.getByLabelText("Intervalo entre parcelas (dias)")
    expect(screen.queryByLabelText("Primeira parcela após entrega (dias)")).not.toBeInTheDocument()
    fireEvent.change(terms,{target:{value:"30/60/90"}})
    expect(installments).toHaveValue(3)
    expect(interval).toHaveValue("30")
    expect(interval).toHaveAttribute("readonly")
    fireEvent.change(terms,{target:{value:"30/45/90"}})
    expect(interval).toHaveValue("Variável")
    fireEvent.change(terms,{target:{value:"30"}})
    expect(interval).toHaveValue("Sem intervalo")
    expect(installments).toHaveAttribute("readonly")
    fireEvent.change(terms,{target:{value:"ent/30"}})
    expect(installments).toHaveValue(2)
    fireEvent.change(terms,{target:{value:"4x"}})
    expect(installments).toHaveValue(4)
    expect(interval).toHaveValue("")
    expect(screen.getByText(/informe os prazos de cada parcela/i)).toBeVisible()
    fireEvent.change(terms,{target:{value:"30/"}})
    expect(installments).toHaveValue(null)
    fireEvent.change(terms,{target:{value:""}})
    expect(installments).toHaveValue(null)
    expect(installments).toHaveAttribute("readonly")
    expect(interval).toHaveValue("")
  })
  it("mantém o catálogo geral como busca principal após selecionar outro fornecedor",()=>{
    renderOrder(true)
    fireEvent.change(screen.getByLabelText("Fornecedor confirmado"),{target:{value:"472"}})
    expect(screen.getByRole("searchbox",{name:"Buscar produto para adicionar"})).toBeVisible()
    expect(screen.queryByLabelText("Buscar no catálogo")).not.toBeInTheDocument()
    expect(screen.queryByText(/consultando produtos de distribuidora lopes/i)).not.toBeInTheDocument()
    expect(screen.getByRole("button",{name:/ver análise do fornecedor/i})).toHaveAttribute("aria-expanded","false")
    expect(screen.queryByRole("heading",{name:"Resultados do catálogo"})).not.toBeInTheDocument()
  })
  it("mantém itens trazidos da carteira de necessidades", () => {
    renderOrder(true)
    expect(screen.getByRole("spinbutton",{name:"Quantidade 101"})).toHaveValue(3)
    expect(screen.queryByLabelText("Buscar no catálogo")).not.toBeInTheDocument()
    expect(screen.getByRole("searchbox",{name:"Buscar produto para adicionar"})).toBeVisible()
  })
})
