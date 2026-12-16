import {cleanup,fireEvent,render,screen,waitFor,within} from "@testing-library/react"
import {afterEach,expect,it,vi} from "vitest"
import {WebOrderPreview} from "./web-order-preview"
const {rpc,savePng}=vi.hoisted(()=>({rpc:vi.fn(),savePng:vi.fn()}))
vi.mock("@/domains/compras/client/purchase-order-png",()=>({downloadPurchaseOrderPng:savePng}))
vi.mock("@/lib/supabase/client",()=>({createSupabaseBrowserClient:()=>({rpc})}))
afterEach(()=>{cleanup();vi.clearAllMocks()})
it("abre todos os dados do pedido 9701 no olhinho sem sair da lista",async()=>{
 rpc.mockReturnValue({abortSignal:()=>Promise.resolve({error:null,data:{protocolo:23,numero:9701,filial:"CG",estado:"AUTORIZADO_SISCOM",png_liberado:true,fornecedor:"Fornecedor teste",pagamento:"30/60",endereco:"Rua Exemplo, 99",total:500,itens:[{codigo:"100",descricao:"Serviço de teste",quantidade:2,preco:250,desconto:0}]}})})
 render(<div><h1>Pedidos web</h1><WebOrderPreview id={23} number={9701}/></div>)
 expect(rpc).not.toHaveBeenCalled()
 fireEvent.click(screen.getByRole("button",{name:"Ver pedido 9701"}))
 const dialog=screen.getByRole("dialog",{name:"Pedido completo"})
 expect(await within(dialog).findByText("Pedido nº 9701")).toBeVisible()
 expect(within(dialog).getByText("Rua Exemplo, 99")).toBeVisible()
 expect(within(dialog).getByText("100 · Serviço de teste")).toBeVisible()
 fireEvent.click(within(dialog).getByRole("button",{name:"Exportar PNG"}))
 await waitFor(()=>expect(savePng).toHaveBeenCalledWith(expect.objectContaining({numero:9701,protocolo:23,estado:"AUTORIZADO_SISCOM"})))

 expect(rpc).toHaveBeenCalledWith("compras_pedido_web_ficha",{p_id:23})
 fireEvent.click(within(dialog).getByRole("button",{name:"Fechar pedido"}))
 expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
 expect(screen.getByText("Pedidos web")).toBeVisible()
})

it("não gera PNG se a aprovação mudou depois de abrir",async()=>{
 const data={protocolo:19,numero:787,filial:"PG",estado:"AUTORIZADO_SISCOM",png_liberado:true,itens:[]}
 savePng.mockClear()
 rpc.mockReturnValueOnce({abortSignal:()=>Promise.resolve({data,error:null})})
    .mockReturnValueOnce({abortSignal:()=>Promise.resolve({data:{...data,estado:"REPROVADO",png_liberado:false},error:null})})
 render(<WebOrderPreview id={19} number={787}/>)
 fireEvent.click(screen.getByRole("button",{name:"Ver pedido 787"}))
 fireEvent.click(await screen.findByRole("button",{name:"Exportar PNG"}))
 expect(await screen.findByRole("alert")).toHaveTextContent(/não está autorizado/i)
 expect(screen.queryByRole("button",{name:"Exportar PNG"})).not.toBeInTheDocument()
 expect(savePng).not.toHaveBeenCalled()
})
