import {act,cleanup,fireEvent,render,screen,within} from "@testing-library/react"
import {afterEach,expect,it,vi} from "vitest"
import {AtendimentoFornecedor,type AttendanceProduct} from "./atendimento-fornecedor"

const {rpc}=vi.hoisted(()=>({rpc:vi.fn()}))
vi.mock("next/navigation",()=>({useRouter:()=>({refresh:vi.fn(),replace:vi.fn()})}))
vi.mock("@/lib/supabase/client",()=>({createSupabaseBrowserClient:()=>({rpc})}))
afterEach(()=>{cleanup();vi.clearAllMocks()})

it("alerta o comprador mesmo quando o preço foi digitado antes de chegar a referência",async()=>{
 let resolve:(value:unknown)=>void=()=>{}
 const delayed=new Promise(r=>{resolve=r})
 rpc.mockImplementation((name:string)=>({abortSignal:()=>name==="compras_ultimas_compras_rede"?delayed:Promise.resolve({error:null,data:[]})}))
 const product:AttendanceProduct={produto_cod:"20203186",descricao:"Cidental 250 ml (fixture)",marca:"Bimeda",fornecedor:null,grupo_subgrupo:"1.TESTE",linha:1,estoque_qtde:20,pedido_pendente_qtde:0,venda_qtde_90d:50,venda_valor_90d:null,cmv_90d:null,ultimo_custo:15.73,preco_venda_medio:null}
 render(<AtendimentoFornecedor products={[product]} branch="CG" baseDate="2026-12-16" competencia="2026-12-01" drafts={[]} ddeMetas={[]} ddeObservado={[]} posicaoConectada={false} orderEntry initialQuantities={{"20203186":"5000"}} destinationBranches={[{code:"CG",name:"Campo Grande"}]}/>)
 expect(screen.queryByLabelText("Unidade de medida 20203186")).not.toBeInTheDocument()
 expect(screen.getAllByText("Sem unidade cadastrada").length).toBeGreaterThan(0)
 const input=screen.getByRole("spinbutton",{name:"Custo negociado 20203186"})
 fireEvent.change(input,{target:{value:"10"}})
 fireEvent.blur(input)
 expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
 await act(()=>resolve({error:null,data:[{produto_codigo:"20203186",data_compra:"2026-12-15",custo_unitario:"15.7300"}]}))
 const dialog=await screen.findByRole("dialog",{name:"Confira a variação de preço"})
 expect(within(dialog).getByText("36,43% abaixo")).toBeVisible()
 fireEvent.click(within(dialog).getByRole("button",{name:"Manter valor informado"}))
 expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
})
