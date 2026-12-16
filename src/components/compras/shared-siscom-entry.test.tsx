import {cleanup,fireEvent,render,screen} from "@testing-library/react"
import {afterEach,expect,it,vi} from "vitest"
import {SharedSiscomEntry} from "./shared-siscom-entry"
const {rpc,refresh}=vi.hoisted(()=>({rpc:vi.fn(),refresh:vi.fn()}))
vi.mock("@/lib/supabase/client",()=>({createSupabaseBrowserClient:()=>({rpc})}))
vi.mock("next/navigation",()=>({useRouter:()=>({refresh})}))
afterEach(()=>{cleanup();vi.clearAllMocks()})
it("permite declarar não digitado sem presumir que a conferência aconteceu",async()=>{
 rpc.mockImplementation(()=>({abortSignal:async()=>({data:8,error:null})}))
 render(<SharedSiscomEntry id={24} entered={null} version={null}/>)
 expect(screen.getByRole("button",{name:"Marcar digitado"})).toBeVisible()
 fireEvent.click(screen.getByRole("button",{name:"Marcar não digitado"}))
 expect(rpc).not.toHaveBeenCalled()
 fireEvent.click(screen.getByRole("button",{name:"Confirmar"}))
 expect(await screen.findByRole("status")).toHaveTextContent("Marcação salva")
 expect(rpc).toHaveBeenCalledWith("compras_siscom_digitacao_registrar",{p_id:24,p_digitado:false,p_esperado:null})
 expect(refresh).toHaveBeenCalledOnce()
})
it("não apresenta sucesso se a marcação já mudou",async()=>{
 rpc.mockImplementation(()=>({abortSignal:async()=>({data:null,error:{code:"40001"}})}))
 render(<SharedSiscomEntry id={24} entered={true} version={9}/>)
 fireEvent.click(screen.getByRole("button",{name:"Marcar não digitado"}))
 fireEvent.click(screen.getByRole("button",{name:"Confirmar"}))
 expect(await screen.findByRole("status")).toHaveTextContent("O pedido mudou")
 expect(refresh).not.toHaveBeenCalled()
})

it("registra o número informado sem converter nem mudar o ID do pedido",async()=>{
 rpc.mockImplementation(()=>({abortSignal:async()=>({data:10,error:null})}))
 render(<SharedSiscomEntry id={24} entered={true} version={9} allowNumber/>)
 fireEvent.click(screen.getByRole("button",{name:"Informar número do SISCOM"}))
 const input=screen.getByRole("textbox",{name:"Número gerado no SISCOM"})
 fireEvent.change(input,{target:{value:"R-001234"}})
 expect(screen.getByRole("button",{name:"Salvar número"})).toBeDisabled()
 fireEvent.change(input,{target:{value:"001234"}})
 fireEvent.click(screen.getByRole("button",{name:"Salvar número"}))
 expect(await screen.findByRole("status")).toHaveTextContent("Número do SISCOM salvo")
 expect(rpc).toHaveBeenCalledWith("compras_siscom_digitacao_registrar",{p_id:24,p_digitado:true,p_esperado:9,p_numero:"001234"})
})
it("mantém o número atual ao abrir a correção",()=>{
 render(<SharedSiscomEntry id={24} entered={true} version={9} number="001234" allowNumber/>)
 fireEvent.click(screen.getByRole("button",{name:"Corrigir número do SISCOM"}))
 expect(screen.getByRole("textbox",{name:"Número gerado no SISCOM"})).toHaveValue("001234")
})
