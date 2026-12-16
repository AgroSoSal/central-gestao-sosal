import {cleanup,fireEvent,render,screen} from "@testing-library/react"
import {afterEach,expect,it,vi} from "vitest"
import {PurchasePriceWarningDialog,useNetworkPurchaseReferences} from "./purchase-network-prices"
const {rpc}=vi.hoisted(()=>({rpc:vi.fn()}))
vi.mock("@/lib/supabase/client",()=>({createSupabaseBrowserClient:()=>({rpc})}))
afterEach(()=>{cleanup();vi.clearAllMocks()})
it("mostra as duas direções e deixa o comprador voltar ou manter",()=>{
 const close=vi.fn()
 const warning={description:"Teste",price:110,last:100,deviation:10,unit:"KG",date:"2026-12-14"}
 render(<PurchasePriceWarningDialog rows={[{...warning,code:"100",signature:"a"},{...warning,code:"101",price:90,deviation:-10,signature:"b"}]} onClose={close}/>)
 expect(screen.getByRole("dialog",{name:"Confira a variação de preço"})).toBeVisible()
 expect(screen.getByText("10% acima")).toBeVisible()
 expect(screen.getByText("10% abaixo")).toBeVisible()
 fireEvent.click(screen.getByRole("button",{name:"Revisar preço"}))
 expect(close).toHaveBeenLastCalledWith(false)
 fireEvent.click(screen.getByRole("button",{name:"Manter valor informado"}))
 expect(close).toHaveBeenLastCalledWith(true)
})
it("busca referência da rede para os itens sem confundir uma ausência com falha",async()=>{
 const Probe=()=>{const s=useNetworkPurchaseReferences("CG","102488\u001f404");return <div>{s.loading?"Aguarde":s.failed?"Falha":s.references?.["404"]===null?"Sem histórico":"Outro"}</div>}
 rpc.mockImplementation(()=>({abortSignal:async()=>({error:null,data:[{produto_codigo:"102488",data_compra:"2025-09-29",custo_unitario:9.6508},{produto_codigo:"404",data_compra:null,custo_unitario:null}]})}))
 render(<Probe/>)
 expect(await screen.findByText("Sem histórico")).toBeVisible()
 expect(rpc).toHaveBeenCalledWith("compras_ultimas_compras_rede",{p_filial:"CG",p_codigos:["102488","404"]})
})
