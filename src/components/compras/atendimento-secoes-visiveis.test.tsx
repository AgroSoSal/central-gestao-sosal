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
  it("mantém itens e ações na mesma bancada enquanto alterna os campos do pedido", () => {
    renderOrder(true)
    expect(screen.getByRole("tab", { name: "Dados do pedido" })).toHaveAttribute("aria-selected","true")
    expect(screen.getByLabelText("Fornecedor confirmado")).toBeVisible()
    expect(screen.getByLabelText("Transportadora")).not.toBeVisible()
    expect(screen.getByRole("searchbox",{name:"Buscar produto para adicionar"})).toBeVisible()
    const quantity=screen.getByRole("spinbutton",{name:"Quantidade 101"})
    fireEvent.change(quantity,{target:{value:"7"}})
    const go=(name:string)=>fireEvent.click(screen.getByRole("tab",{name}))
    go("Transporte / entrega")
    expect(screen.getByLabelText("Transportadora")).toBeVisible()
    fireEvent.change(screen.getByLabelText("Transportadora"),{target:{value:"Teste de frete"}})
    go("Observações / impostos")
    expect(screen.getByLabelText("Observações do pedido")).toBeVisible()
    expect(screen.getByLabelText("Informações fiscais para conferência")).toBeVisible()
    go("Conferência")
    expect(screen.getByRole("heading",{name:"Conferência do pedido"})).toBeVisible()
    go("Transporte / entrega")
    expect(screen.getByLabelText("Transportadora")).toHaveValue("Teste de frete")
    expect(quantity).toHaveValue(7)
    expect(screen.getByRole("button",{name:"Enviar para revisão do Master"})).toBeVisible()
    expect(screen.queryByLabelText("Buscar no catálogo")).not.toBeInTheDocument()
    expect(screen.queryByRole("region",{name:"Simulação automática da OTB"})).not.toBeInTheDocument()
  })

  it("preserva os impostos e frete opcionais sem somar ao total",()=>{
    renderOrder()
    fireEvent.click(screen.getByRole("tab",{name:"Transporte / entrega"}))
    expect(screen.getByLabelText("Custo da transportadora (R$)")).toBeVisible()
    expect(screen.getByLabelText("Custo da transportadora (R$)")).not.toBeRequired()
    fireEvent.click(screen.getByRole("tab",{name:"Observações / impostos"}))
    for(const field of ["IPI (R$)","ICMS (R$)","ICMS-ST (R$)","Outros (R$)"]){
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
    expect(screen.getByRole("tab",{name:"Análise do fornecedor"})).toHaveAttribute("aria-selected","false")
    expect(screen.queryByRole("heading",{name:"Resultados do catálogo"})).not.toBeInTheDocument()
  })
  it("mantém itens trazidos da carteira de necessidades", () => {
    renderOrder(true)
    expect(screen.getByRole("spinbutton",{name:"Quantidade 101"})).toHaveValue(3)
    expect(screen.queryByLabelText("Buscar no catálogo")).not.toBeInTheDocument()
    expect(screen.getByRole("searchbox",{name:"Buscar produto para adicionar"})).toBeVisible()
  })
})
