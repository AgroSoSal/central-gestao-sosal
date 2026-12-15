import {cleanup,fireEvent,render,screen,within} from "@testing-library/react"
import {afterEach,describe,expect,it,vi} from "vitest"
import {AtendimentoFornecedor,type AttendanceProduct} from "./atendimento-fornecedor"

const {submit}=vi.hoisted(()=>({submit:vi.fn()}))
vi.mock("next/navigation",()=>({useRouter:()=>({refresh:vi.fn()})}))
vi.mock("@/app/compras/novo-pedido/internal-decision-action",()=>({testNewPurchaseOrder:vi.fn(),decideNewPurchaseOrder:vi.fn(),submitPurchaseBatch:submit}))
vi.mock("@/lib/supabase/client",()=>({createSupabaseBrowserClient:()=>null}))
const product:AttendanceProduct={produto_cod:"1",descricao:"Produto de exemplo",marca:"Teste",fornecedor:null,grupo_subgrupo:"1.TESTE",linha:1,estoque_qtde:20,pedido_pendente_qtde:0,venda_qtde_90d:50,venda_valor_90d:null,cmv_90d:null,ultimo_custo:100,preco_venda_medio:null}
const props={products:[product],branch:"CG",baseDate:"2026-12-15",drafts:[],ddeMetas:[],ddeObservado:[],posicaoConectada:false,competencia:"2027-01-01",
 orderEntry:true,batchBranches:[{code:"BDS",name:"Bandeirantes"},{code:"CG",name:"Campo Grande"}],
 initialQuantities:{"1":"10"},suppliers:[{codigo:"472",nome:"Fornecedor fictício"}]}
afterEach(()=>{cleanup();vi.clearAllMocks()})
describe("Novo Pedido com filiais à direita",()=>{
 it("não repete quantidade e exige conferência antes de enviar um lote",async()=>{
  submit.mockResolvedValue({ok:true,orders:[{branch:"CG",id:20},{branch:"BDS",id:21}]})
  render(<AtendimentoFornecedor {...props}/>)
  const box=screen.getByRole("complementary",{name:"Filiais do pedido em lote"})
  fireEvent.click(within(box).getByRole("checkbox",{name:"Bandeirantes"}))
  fireEvent.click(within(box).getByRole("checkbox",{name:"Campo Grande"}))
  fireEvent.click(screen.getByRole("button",{name:"Editar filiais de 1"}))
  const bds=screen.getByRole("spinbutton",{name:"Bandeirantes · 1"}),cg=screen.getByRole("spinbutton",{name:"Campo Grande · 1"})
  expect(bds).toHaveValue(null)
  expect(cg).toHaveValue(null)
  fireEvent.change(bds,{target:{value:"4"}});fireEvent.change(cg,{target:{value:"6"}})
  fireEvent.change(screen.getByPlaceholderText("Código ou nome do fornecedor"),{target:{value:"472"}})
  fireEvent.change(screen.getByLabelText("Condição de pagamento"),{target:{value:"30/60"}})
  expect(screen.getByText(/2 pedidos · R\$\s*1\.000,00/)).toBeVisible()
  fireEvent.click(screen.getByRole("button",{name:"Conferir e enviar 2 pedidos"}))
  expect(submit).not.toHaveBeenCalled()
  fireEvent.click(screen.getByRole("button",{name:"Confirmar envio para revisão"}))
  expect(await screen.findByText("Pedido web #20")).toBeVisible()
  expect(screen.getByText("Pedido web #21")).toBeVisible()
  const [orders,buyer]=submit.mock.calls[0]
  expect(buyer).toBe(false)
  expect(new Set(orders.map((x:{request:string})=>x.request)).size).toBe(2)
  expect(orders).toMatchObject([{branch:"BDS",items:[{produto_codigo:"1",quantidade:4,rateio_filiais:null}]},{branch:"CG",items:[{produto_codigo:"1",quantidade:6,rateio_filiais:null}]}])
 })
})
