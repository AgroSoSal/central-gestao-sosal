import {cleanup,render,screen,within} from "@testing-library/react"
import {afterEach,expect,it,vi} from "vitest"
import {PurchasePortalNumber} from "./purchase-portal-number"
const {rpc}=vi.hoisted(()=>({rpc:vi.fn()}))
vi.mock("@/lib/supabase/client",()=>({createSupabaseBrowserClient:()=>({rpc})}))
afterEach(()=>{cleanup();vi.clearAllMocks()})
it("dá destaque ao 9701 e diferencia o protocolo 23",async()=>{
 rpc.mockReturnValue({abortSignal:()=>Promise.resolve({data:[{cotacao_id:23,numero:9701}],error:null})})
 render(<PurchasePortalNumber id={23}/>)
 const region=screen.getByLabelText("Identificação do pedido")
 expect(await within(region).findByText("Pedido nº 9701")).toBeVisible()
 expect(within(region).getByText("Protocolo interno #23")).toBeVisible()
})
it("não chama o protocolo de número do pedido quando a busca falha",async()=>{
 rpc.mockReturnValue({abortSignal:()=>Promise.resolve({data:null,error:{code:"42501"}})})
 render(<PurchasePortalNumber id={23}/>)
 expect(await screen.findByText("Número do pedido indisponível")).toBeVisible()
 expect(screen.getByText("Protocolo interno #23")).toBeVisible()
 expect(screen.queryByText("Pedido nº 23")).not.toBeInTheDocument()
})
