import {cleanup,fireEvent,render,screen} from "@testing-library/react"
import {afterEach,expect,it,vi} from "vitest"
import {ReviewItemConsultation} from "./review-item-consultation"
const {rpc}=vi.hoisted(()=>({rpc:vi.fn()}))
vi.mock("@/lib/supabase/client",()=>({createSupabaseBrowserClient:()=>({rpc})}))
afterEach(()=>{cleanup();vi.clearAllMocks()})
it("abre a consulta na própria revisão e busca apenas o item da filial do pedido", async()=>{
 rpc.mockImplementation((name:string)=>({abortSignal:()=>Promise.resolve({error:null,data:name==="compras_indicadores_item"
  ?{codigo:"20204019",filial:"CG",estoque:4,curvas:{CG:"A"},dde:0.5,giro:729,margens:[]}
  :name==="compras_ultimas_compras_rede"?[{produto_codigo:"20204019",data_compra:"2026-12-12",custo_unitario:44}]
  :[{ultima_data:"2026-12-12",ultimo_custo:44,vendas_30d:220}]})}))
 render(<ReviewItemConsultation code="20204019" description="BERTAC LIQUIDO 1 L" branch="CG" target={69}/>)
 expect(rpc).not.toHaveBeenCalled()
 fireEvent.click(screen.getByRole("button",{name:/BERTAC/}))
 expect(screen.getByRole("dialog",{name:"Consulta do item"})).toBeVisible()
 expect(await screen.findByText("4 un.")).toBeVisible()
 expect(await screen.findByText("220")).toBeVisible()
 expect(await screen.findByText(/44,00 · 12\/12\/2026/)).toBeVisible()
 expect(rpc).toHaveBeenCalledWith("compras_indicadores_item",{p_filial:"CG",p_codigo:"20204019"})
 fireEvent.keyDown(document.activeElement!,{key:"Escape"})
 expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
})
