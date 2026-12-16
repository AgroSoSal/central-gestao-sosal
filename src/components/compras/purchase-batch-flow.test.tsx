import {cleanup,fireEvent,render,screen,within} from "@testing-library/react"
import {afterEach,describe,expect,it,vi} from "vitest"
import {AtendimentoFornecedor,type AttendanceProduct} from "./atendimento-fornecedor"

const {submit,replace}=vi.hoisted(()=>({submit:vi.fn(),replace:vi.fn()}))
vi.mock("next/navigation",()=>({useRouter:()=>({refresh:vi.fn(),replace})}))
vi.mock("@/app/compras/novo-pedido/internal-decision-action",()=>({testNewPurchaseOrder:vi.fn(),decideNewPurchaseOrder:vi.fn(),submitPurchaseBatch:submit}))
vi.mock("@/lib/supabase/client",()=>({createSupabaseBrowserClient:()=>null}))
vi.mock("./purchase-catalog-autocomplete",async original=>{
 const actual=await original<typeof import("./purchase-catalog-autocomplete")>()
 return {...actual,PurchaseCatalogAutocomplete:({addedCodes,onAdd}:{addedCodes:string[];onAdd:(p:AttendanceProduct)=>void})=>
   <div><button type="button" disabled={addedCodes.includes(product.produto_cod)} onClick={()=>onAdd(product)}>Adicionar produto 1</button>
   <button type="button" disabled={addedCodes.includes(productTwo.produto_cod)} onClick={()=>onAdd(productTwo)}>Adicionar produto 2</button></div>}
})

const product:AttendanceProduct={produto_cod:"1",descricao:"Produto de exemplo",marca:"Teste",fornecedor:null,grupo_subgrupo:"1.TESTE",linha:1,estoque_qtde:20,pedido_pendente_qtde:0,venda_qtde_90d:50,venda_valor_90d:null,cmv_90d:null,ultimo_custo:100,preco_venda_medio:null}
const productTwo={...product,produto_cod:"2",descricao:"Produto 2 exclusivo",ultimo_custo:50}
const props={products:[product],branch:"CG",baseDate:"2026-12-15",drafts:[],ddeMetas:[],ddeObservado:[],posicaoConectada:false,competencia:"2027-01-01",
 orderEntry:true,destinationBranches:[{code:"BDS",name:"Bandeirantes"},{code:"CG",name:"Campo Grande"}],
 initialQuantities:{"1":"10"},suppliers:[{codigo:"472",nome:"Fornecedor fictício"}]}
afterEach(()=>{cleanup();vi.clearAllMocks()})
describe("Novo Pedido com destino unificado",()=>{
 it("não repete quantidade e exige conferência antes de enviar um lote",async()=>{
  submit.mockResolvedValue({ok:true,orders:[{branch:"CG",id:20},{branch:"BDS",id:21}]})
  render(<AtendimentoFornecedor {...props}/>)
  const box=screen.getByRole("group",{name:"Filiais do pedido"})
  fireEvent.click(within(box).getByRole("button",{name:"Bandeirantes"}))
  expect(screen.queryByRole("complementary",{name:"Filiais do pedido em lote"})).not.toBeInTheDocument()
  const tabs=screen.getByRole("group",{name:"Pedidos por filial"})
  expect(screen.getByRole("spinbutton",{name:"Quantidade 1"})).toHaveValue(10)
  fireEvent.change(screen.getByRole("spinbutton",{name:"Quantidade 1"}),{target:{value:"6"}})
  fireEvent.click(within(tabs).getByRole("button",{name:"Bandeirantes"}))
  expect(screen.queryByRole("spinbutton",{name:"Quantidade 1"})).not.toBeInTheDocument()
  fireEvent.click(screen.getByRole("button",{name:"Adicionar produto 2"}))
  fireEvent.change(screen.getByRole("spinbutton",{name:"Quantidade 2"}),{target:{value:"8"}})
  fireEvent.click(within(tabs).getByRole("button",{name:"Campo Grande"}))
  expect(screen.queryByRole("spinbutton",{name:"Quantidade 2"})).not.toBeInTheDocument()
  expect(screen.getByRole("spinbutton",{name:"Quantidade 1"})).toHaveValue(6)
  fireEvent.change(screen.getByPlaceholderText("Código ou nome do fornecedor"),{target:{value:"472"}})
  fireEvent.change(screen.getByLabelText("Vendedor do fornecedor"),{target:{value:"Vendedor de teste"}})
  fireEvent.change(screen.getByLabelText("Condição de pagamento"),{target:{value:"30/60"}})
  expect(screen.getByText(/2 pedidos · R\$\s*1\.000,00/)).toBeVisible()
  fireEvent.click(screen.getByRole("button",{name:"Conferir e enviar 2 pedidos"}))
  expect(submit).not.toHaveBeenCalled()
  const summary=screen.getByRole("region",{name:"Resumo por filial"})
  expect(within(summary).getByText(/Produto 2 exclusivo/)).toBeVisible()
  fireEvent.click(screen.getByRole("button",{name:"Confirmar envio para revisão"}))
  expect(await screen.findByText("Protocolo interno #20")).toBeVisible()
  expect(screen.getByText("Protocolo interno #21")).toBeVisible()
  const [orders,buyer]=submit.mock.calls[0]
  expect(buyer).toBe(false)
  expect(new Set(orders.map((x:{request:string})=>x.request)).size).toBe(2)
  expect(orders).toMatchObject([{branch:"BDS",items:[{produto_codigo:"2",quantidade:8,rateio_filiais:null}]},{branch:"CG",items:[{produto_codigo:"1",quantidade:6,rateio_filiais:null}]}])
 })
 it("preserva o formulário após buscar outra filial e pede confirmação antes de apagar quantidades",()=>{
  render(<AtendimentoFornecedor {...props}/>)
  fireEvent.change(screen.getByLabelText("Vendedor do fornecedor"),{target:{value:"Vendedor de teste"}})
  fireEvent.change(screen.getByLabelText("Condição de pagamento"),{target:{value:"30/60"}})
  fireEvent.click(screen.getByRole("button",{name:"Bandeirantes"}))
  const tabs=screen.getByRole("group",{name:"Pedidos por filial"})
  fireEvent.click(within(tabs).getByRole("button",{name:"Bandeirantes"}))
  fireEvent.click(screen.getByRole("button",{name:"Adicionar produto 1"}))
  fireEvent.change(screen.getByRole("spinbutton",{name:"Quantidade 1"}),{target:{value:"4"}})
  fireEvent.click(within(tabs).getByRole("button",{name:"Campo Grande"}))
  const destinations=screen.getByRole("group",{name:"Filiais do pedido"})
  const conf=vi.spyOn(window,"confirm").mockReturnValueOnce(false).mockReturnValueOnce(true)
  fireEvent.click(within(destinations).getByRole("button",{name:"Campo Grande"}))
  expect(replace).not.toHaveBeenCalled()
  expect(screen.getByRole("spinbutton",{name:"Quantidade 1"})).toHaveValue(10)
  fireEvent.click(within(destinations).getByRole("button",{name:"Campo Grande"}))
  expect(replace).not.toHaveBeenCalled()
  expect(new URLSearchParams(window.location.search).get("filial")).toBe("BDS")
  expect(screen.getByRole("button",{name:"Salvar rascunho"})).toBeEnabled()
  const order=screen.getByRole("region",{name:"Grade do pedido"})
  expect(within(order).getByText("Produto de exemplo")).toBeInTheDocument()
  expect(within(order).getByLabelText("Quantidade 1")).toHaveValue(4)
  expect(within(order).getByLabelText("Custo negociado 1")).toHaveValue(100)
  expect(screen.getByRole("button",{name:"Salvar rascunho"})).toBeEnabled()
  conf.mockRestore()
 })

})

it("permite cliques seguidos e troca a consulta de filial sem aguardar uma navegação",()=>{
 const routes=[...props.destinationBranches,{code:"REDE",name:"Rede consolidada"},{code:"RIO",name:"Rio Verde"}]
 render(<AtendimentoFornecedor {...props} products={[]} initialQuantities={{}} destinationBranches={routes}/>)
 const dest=screen.getByRole("group",{name:"Filiais do pedido"})
 fireEvent.click(within(dest).getByRole("button",{name:"Rede com rateio"}))
 expect(within(dest).getByRole("button",{name:"Rede com rateio"})).toHaveAttribute("aria-pressed","true")
 fireEvent.click(within(dest).getByRole("button",{name:"Rio Verde"}))
 expect(within(dest).getByRole("button",{name:"Rio Verde"})).toHaveAttribute("aria-pressed","true")
 expect(screen.queryByText(/Consulta não atualizada/)).not.toBeInTheDocument()
 expect(replace).not.toHaveBeenCalled()
 expect(new URLSearchParams(window.location.search).get("filial")).toBe("RIO")
 expect(screen.getByLabelText("Vendedor do fornecedor")).toBeEnabled()
})

it("troca imediatamente o endereço oficial e não reutiliza o endereço da filial anterior",()=>{
 render(<AtendimentoFornecedor {...props} products={[]} initialQuantities={{}} destinationBranches={[...props.destinationBranches,{code:"REDE",name:"Rede consolidada"}]} deliveryAddresses={{CG:"Endereço de Campo Grande",BDS:"Endereço de Bandeirantes"}}/>)
 const dest=screen.getByRole("group",{name:"Filiais do pedido"})
 fireEvent.click(within(dest).getByRole("button",{name:"Rede com rateio"}))
 fireEvent.click(within(dest).getByRole("button",{name:"Bandeirantes"}))
 fireEvent.click(screen.getByRole("tab",{name:"Transporte / entrega"}))
 expect(screen.getByText("Endereço de Bandeirantes")).toBeVisible()
 expect(screen.queryByText("Endereço de Campo Grande")).not.toBeInTheDocument()
 expect(replace).not.toHaveBeenCalled()
})
