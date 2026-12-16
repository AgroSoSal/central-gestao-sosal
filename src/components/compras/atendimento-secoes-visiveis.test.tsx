import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"
import { AtendimentoFornecedor, type AttendanceProduct } from "./atendimento-fornecedor"

const {rpc}=vi.hoisted(()=>({rpc:vi.fn()}))
vi.mock("@/lib/supabase/client",()=>({createSupabaseBrowserClient:()=>({rpc})}))
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }))
afterEach(()=>{cleanup();rpc.mockReset()})

const product: AttendanceProduct = {
  produto_cod: "101", descricao: "Produto de teste", fornecedor: "Teste", marca: null,
  grupo_subgrupo: "1.01", linha: 1, estoque_qtde: null, pedido_pendente_qtde: null,
  venda_qtde_90d: null, venda_valor_90d: null, cmv_90d: null, ultimo_custo: null, preco_venda_medio: null,
}

function renderOrder(withResult = false, deliveryAddresses?:Record<string,string>) {
  return render(<AtendimentoFornecedor
    products={withResult ? [product] : []} branch="CG" baseDate="2026-12-09" drafts={[]}
    ddeMetas={[]} ddeObservado={[]} posicaoConectada={false} competencia="2027-01-01"
    initialQuantities={withResult ? {"101":"3"} : {}} orderEntry destinationBranches={[{code:"CG",name:"Campo Grande"}]} deliveryAddresses={deliveryAddresses} suppliers={[{codigo:"472",nome:"Distribuidora Lopes"}]}
  />)
}

describe("seções do Novo Pedido", () => {
  it("mantém itens e ações na mesma bancada enquanto alterna os campos do pedido", () => {
    renderOrder(true)
    expect(screen.getByRole("tab", { name: "Dados do pedido" })).toHaveAttribute("aria-selected","true")
    expect(screen.getByLabelText("Fornecedor confirmado")).toBeVisible()
    expect(screen.getByLabelText("Transportadora")).not.toBeVisible()
    expect(screen.getByRole("searchbox",{name:"Buscar produto ou serviço"})).toBeVisible()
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

  it("mostra o endereço oficial completo sem simular um campo editável",()=>{
    renderOrder(false,{CG:"Av. Coronel Antonino, 1429 · Campo Grande/MS · CEP 79022-000"})
    fireEvent.click(screen.getByRole("tab",{name:"Transporte / entrega"}))
    const card=screen.getByRole("region",{name:"Endereço de entrega da filial"})
    expect(card).toHaveTextContent("Av. Coronel Antonino, 1429 · Campo Grande/MS · CEP 79022-000")
    expect(card).toHaveTextContent(/preenchido automaticamente/i)
  })
  it("recupera o endereço sem recarregar a tela nem perder o pedido",async()=>{
    const request=vi.fn().mockResolvedValueOnce({data:null,error:{message:"temporário"}})
      .mockResolvedValueOnce({data:[{filial:"CG",endereco:"Endereço oficial CG"},{filial:"BDS",endereco:"Outra filial"}],error:null})
    rpc.mockImplementation((name:string)=>name==="compras_enderecos_entrega"?{abortSignal:request}:Promise.resolve({data:[],error:null}))
    renderOrder(true,{})
    const quantity=screen.getByRole("spinbutton",{name:"Quantidade 101"})
    fireEvent.change(quantity,{target:{value:"7"}})
    fireEvent.click(screen.getByRole("tab",{name:"Transporte / entrega"}))
    expect(await screen.findByText("Não foi possível consultar o endereço de entrega.")).toBeVisible()
    fireEvent.click(screen.getByRole("button",{name:"Consultar endereço novamente"}))
    expect(await screen.findByText("Endereço oficial CG")).toBeVisible()
    expect(screen.queryByText("Outra filial")).not.toBeInTheDocument()
    expect(quantity).toHaveValue(7)
  })
  it("mostra as pendências exatas e não habilita o envio com preço zero",()=>{
    renderOrder(true,{CG:"Av. Teste, 999 · Campo Grande/MS"})
    expect(screen.getByRole("button",{name:"Enviar para revisão do Master"})).toBeDisabled()
    expect(screen.getByRole("button",{name:"Selecione o fornecedor"})).toBeVisible()
    fireEvent.change(screen.getByLabelText("Fornecedor confirmado"),{target:{value:"472"}})
    fireEvent.change(screen.getByLabelText("Condição de pagamento"),{target:{value:"30/60"}})
    const price=screen.getByRole("spinbutton",{name:/Custo negociado 101/i})
    fireEvent.change(price,{target:{value:"0"}})
    expect(screen.getByRole("button",{name:"Enviar para revisão do Master"})).toBeDisabled()
    fireEvent.change(price,{target:{value:"10"}})
    expect(screen.getByRole("button",{name:"Enviar para revisão do Master"})).toBeDisabled()
    fireEvent.change(screen.getByLabelText("Vendedor do fornecedor"),{target:{value:"Vendedor de teste"}})
    expect(screen.getByRole("button",{name:"Enviar para revisão do Master"})).toBeEnabled()
  })
  it("inicia o frete em CIF e deixa escolher FOB",()=>{
    renderOrder()
    fireEvent.click(screen.getByRole("tab",{name:"Transporte / entrega"}))
    const modal=screen.getByLabelText("Modalidade de frete")
    expect(modal).toHaveValue("CIF")
    expect(screen.queryByRole("option",{name:"A negociar"})).not.toBeInTheDocument()
    fireEvent.change(modal,{target:{value:"FOB"}})
    expect(modal).toHaveValue("FOB")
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
    expect(screen.getByRole("searchbox",{name:"Buscar produto ou serviço"})).toBeVisible()
    expect(screen.queryByLabelText("Buscar no catálogo")).not.toBeInTheDocument()
    expect(screen.queryByText(/consultando produtos de distribuidora lopes/i)).not.toBeInTheDocument()
    expect(screen.getByRole("tab",{name:"Análise do fornecedor"})).toHaveAttribute("aria-selected","false")
    expect(screen.queryByRole("heading",{name:"Resultados do catálogo"})).not.toBeInTheDocument()
  })
  it("mantém itens trazidos da carteira de necessidades", () => {
    renderOrder(true)
    expect(screen.getByRole("spinbutton",{name:"Quantidade 101"})).toHaveValue(3)
    expect(screen.queryByLabelText("Buscar no catálogo")).not.toBeInTheDocument()
    expect(screen.getByRole("searchbox",{name:"Buscar produto ou serviço"})).toBeVisible()
  })
})
