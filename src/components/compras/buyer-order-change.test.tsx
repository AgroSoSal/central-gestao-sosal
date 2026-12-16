import {cleanup,fireEvent,render,screen} from "@testing-library/react"
import {afterEach,expect,it,vi} from "vitest"
import {BuyerOrderChange} from "./buyer-order-change"
const {rpc}=vi.hoisted(()=>({rpc:vi.fn()}))
vi.mock("@/lib/supabase/client",()=>({createSupabaseBrowserClient:()=>({rpc})}))
vi.mock("next/navigation",()=>({useRouter:()=>({refresh:vi.fn()})}))
afterEach(()=>{cleanup();vi.clearAllMocks()})
const order={protocolo:24,numero:9702,filial:"CG",estado:"EM_REVISAO",revisao_editavel:18,registrado_em:"2026-12-16",observacoes:null,total:10,itens:[{codigo:"5",descricao:"Item",marca:null,quantidade:1,preco:10,desconto:0}]}
it("exige confirmação para retirar e corrige concorrência sem mudar a ficha",async()=>{
 rpc.mockImplementation(()=>({abortSignal:async()=>({data:null,error:{code:"40001"}})}))
 const onChanged=vi.fn()
 render(<BuyerOrderChange order={order} onChanged={onChanged}/>)
 fireEvent.click(screen.getByRole("button",{name:"Cancelar pedido"}))
 expect(rpc).not.toHaveBeenCalled()
 fireEvent.click(screen.getByRole("button",{name:"Confirmar cancelamento"}))
 expect(await screen.findByRole("alert")).toHaveTextContent("já foi decidido")
 expect(rpc).toHaveBeenCalledWith("compras_comprador_alterar_pendente",{p_id:24,p_revisao:18,p_acao:"CANCELAR",p_itens:null,p_observacao:null})
 expect(onChanged).not.toHaveBeenCalled()
})
it("envia alterações ao número existente e preserva a referência de revisão",async()=>{
 rpc.mockImplementation(()=>({abortSignal:async()=>({data:19,error:null})}))
 const onChanged=vi.fn()
 render(<BuyerOrderChange order={order} onChanged={onChanged}/>)
 fireEvent.click(screen.getByRole("button",{name:"Editar pedido"}))
 fireEvent.change(screen.getByLabelText("Quantidade"),{target:{value:"2"}})
 fireEvent.click(screen.getByRole("button",{name:"Salvar alterações"}))
 expect(rpc).toHaveBeenCalledWith("compras_comprador_alterar_pendente",{p_id:24,p_revisao:18,p_acao:"EDITAR",p_itens:[{index:0,quantidade:2,preco:10,desconto:0}],p_observacao:""})
 await vi.waitFor(()=>expect(onChanged).toHaveBeenCalledWith(expect.stringContaining("mesmo número")))
})
