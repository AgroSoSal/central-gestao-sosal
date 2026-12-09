import {cleanup,fireEvent,render,screen} from "@testing-library/react"
import {afterEach,describe,expect,it,vi} from "vitest"
import {AtendimentoFornecedor} from "./atendimento-fornecedor"

vi.mock("next/navigation",()=>({useRouter:()=>({refresh:vi.fn()})}))
afterEach(cleanup)

const props={products:[],branch:"CG",baseDate:"2026-12-27",drafts:[],ddeMetas:[],ddeObservado:[],posicaoConectada:false,competencia:"2026-12-01",orderEntry:true}
describe("Data prevista no novo pedido",()=>{
 it("preenche na abertura e recalcula com o prazo, inclusive na virada do ano",()=>{
  render(<AtendimentoFornecedor {...props}/>)
  const prazo=screen.getByLabelText("Prazo de entrega (dias)")
  const data=screen.getByLabelText("Data prevista de entrega")
  expect(data).toHaveValue("2027-01-03")
  fireEvent.change(prazo,{target:{value:"1"}})
  expect(data).toHaveValue("2026-12-28")
  fireEvent.change(prazo,{target:{value:"0"}})
  expect(data).toHaveValue("2026-12-27")
  for(const value of ["","-1","366","1.5"]){
   fireEvent.change(prazo,{target:{value}})
   expect(data).toHaveValue("")
  }
 })
 it("aceita exceção manual e volta à data calculada ao alterar o prazo",()=>{
  render(<AtendimentoFornecedor {...props}/>)
  const prazo=screen.getByLabelText("Prazo de entrega (dias)")
  const data=screen.getByLabelText("Data prevista de entrega")
  fireEvent.change(data,{target:{value:"2027-01-10"}})
  expect(data).toHaveValue("2027-01-10")
  fireEvent.change(prazo,{target:{value:"3"}})
  expect(data).toHaveValue("2026-12-30")
 })
})
