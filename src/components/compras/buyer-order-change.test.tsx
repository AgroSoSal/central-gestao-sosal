import {cleanup,fireEvent,render,screen} from "@testing-library/react"
import {afterEach,expect,it,vi} from "vitest"
import {BuyerOrderChange} from "./buyer-order-change"
const {rpc}=vi.hoisted(()=>({rpc:vi.fn()}))
vi.mock("@/lib/supabase/client",()=>({createSupabaseBrowserClient:()=>({rpc})}))
vi.mock("next/navigation",()=>({useRouter:()=>({refresh:vi.fn()})}))
afterEach(()=>{cleanup();vi.clearAllMocks()})
vi.mock("./purchase-catalog-autocomplete",()=>({PurchaseCatalogAutocomplete:({onAdd}:{onAdd:(item:{produto_cod:string;descricao:string;ultimo_custo:number})=>void})=><button type="button" onClick={()=>onAdd({produto_cod:"6",descricao:"Item novo",ultimo_custo:20})}>Adicionar Item novo</button>}))
const order={codigo_fornecedor:"472",fornecedor:"Fornecedor teste",vendedor_fornecedor:"Vendedor inicial",pagamento:"30",frete:"CIF",entrega:"2026-12-23",finalidade:"Estoque",protocolo:24,numero:9702,filial:"CG",estado:"EM_REVISAO",revisao_editavel:18,registrado_em:"2026-12-16",observacoes:null,total:10,itens:[{codigo:"5",descricao:"Item",marca:null,quantidade:1,preco:10,desconto:0}]}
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
 fireEvent.change(screen.getByLabelText("Vendedor do fornecedor"),{target:{value:"Vendedor novo"}})
 fireEvent.change(screen.getByLabelText("Modalidade de frete"),{target:{value:"FOB"}})
 fireEvent.change(screen.getByLabelText("Transportadora"),{target:{value:"Transportadora teste"}})
 fireEvent.click(screen.getByRole("button",{name:"Adicionar Item novo"}))
 fireEvent.click(screen.getByRole("button",{name:"Salvar alterações"}))
 expect(rpc).toHaveBeenCalledWith("compras_comprador_alterar_pendente",{p_id:24,p_revisao:18,p_acao:"EDITAR",p_itens:[{codigo:"5",quantidade:2,preco:10,desconto:0},{codigo:"6",quantidade:1,preco:20,desconto:0}],p_observacao:"",p_cabecalho:expect.objectContaining({vendedor_fornecedor:"Vendedor novo",frete:"FOB",transportadora:"Transportadora teste"})})
 await vi.waitFor(()=>expect(onChanged).toHaveBeenCalledWith(expect.stringContaining("mesmo número")))
})
