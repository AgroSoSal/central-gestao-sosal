import {cleanup,fireEvent,render,screen} from "@testing-library/react"
import {afterEach,describe,expect,it,vi} from "vitest"
import {AtendimentoFornecedor} from "./atendimento-fornecedor"

const {fakeTest,submit}=vi.hoisted(()=>({fakeTest:vi.fn(),submit:vi.fn()}))
vi.mock("next/navigation",()=>({useRouter:()=>({refresh:vi.fn()})}))
vi.mock("@/app/compras/novo-pedido/internal-decision-action",()=>({testNewPurchaseOrder:fakeTest,decideNewPurchaseOrder:submit}))
const props={products:[],branch:"CG",baseDate:"2026-12-09",drafts:[],ddeMetas:[],ddeObservado:[],posicaoConectada:false,competencia:"2027-01-01",orderEntry:true}
describe("Novo pedido: casos de teste",()=>{
 afterEach(cleanup)
 it("a gestão consegue provar reprovação na mesma tela sem registrar pedido",async()=>{
  fakeTest.mockResolvedValueOnce({ok:true,status:"REPROVADO",reasons:["VERBA_INSUFICIENTE"],test:true})
  render(<AtendimentoFornecedor {...props} allowDecisionTest/>)
  fireEvent.click(screen.getByRole("tab",{name:"Conferência"}))
  fireEvent.click(screen.getByRole("button",{name:"Testar reprovação"}))
  expect(await screen.findByText(/Reprovado.*supera.*Nenhum pedido gravado/)).toBeInTheDocument()
  expect(fakeTest).toHaveBeenCalledWith("fora")
  expect(submit).not.toHaveBeenCalled()
 })
 it("o comprador não recebe os botões de teste da gestão",()=>{
  render(<AtendimentoFornecedor {...props}/>)
  expect(screen.queryByRole("button",{name:"Testar aprovação"})).not.toBeInTheDocument()
  expect(screen.getByRole("button",{name:"Enviar para revisão do Master"})).toBeDisabled()
 })
})
