import {afterEach,beforeEach,describe,expect,it,vi} from "vitest"
import {act,cleanup,fireEvent,render,screen} from "@testing-library/react"
import {PurchaseCatalogAutocomplete} from "./purchase-catalog-autocomplete"

const rpc=vi.hoisted(()=>vi.fn())
vi.mock("@/lib/supabase/client",()=>({createSupabaseBrowserClient:()=>({rpc})}))
const product=(produto_cod:string,descricao:string,grupo_subgrupo:string|null)=>({produto_cod,descricao,grupo_subgrupo})
beforeEach(()=>{vi.useFakeTimers();rpc.mockReset()})
afterEach(()=>{cleanup();vi.useRealTimers()})
async function waitForDebounce(){await act(async()=>{await vi.advanceTimersByTimeAsync(300)})}

describe("lista automática do catálogo de compras",()=>{
 it("abre o catálogo no Novo Pedido, mantém a lista visível e filtra desde a primeira letra",async()=>{
  const row=product("100","Sal mineral","1.NUTRIÇÃO")
  const other=product("200","Vacina","2.SAÚDE")
  const add=vi.fn()
  rpc.mockImplementation((name:string,args:{p_busca?:string})=>({abortSignal:vi.fn().mockResolvedValue({
    data:name==="compras_catalogo_estoque_rede"?[{produto_cod:"100",estoque_rede:23}]:args.p_busca==="s"?[row]:[row,other],error:null,
  })}))
  const {rerender}=render(<PurchaseCatalogAutocomplete compact branch="CG" buyerMode addedCodes={[]} onAdd={add}/>)
  expect(screen.getByRole("status")).toHaveTextContent("Consultando o catálogo")
  await waitForDebounce()
  expect(rpc).toHaveBeenCalledWith("compras_comprador_catalogo",{p_busca:"",p_filial:"CG",p_limite:15})
  expect(screen.getByText("Vacina")).toBeVisible()
  const field=screen.getByRole("searchbox")
  fireEvent.change(field,{target:{value:"s"}})
  fireEvent.keyDown(field,{key:"Escape"})
  fireEvent.blur(field)
  await waitForDebounce()
  expect(rpc).toHaveBeenCalledWith("compras_comprador_catalogo",{p_busca:"s",p_filial:"CG",p_limite:15})
  expect(screen.queryByText("Vacina")).not.toBeInTheDocument()
  expect(screen.getByText("Estoque da rede:").parentElement).toHaveTextContent("23")
  fireEvent.click(screen.getByRole("button",{name:"Adicionar Sal mineral"}))
  expect(add).toHaveBeenCalledWith(row)
  expect(field).toHaveValue("s")
  rerender(<PurchaseCatalogAutocomplete compact branch="CG" buyerMode addedCodes={["100"]} onAdd={add}/>)
  expect(screen.getByRole("button",{name:"Adicionar Sal mineral"})).toBeDisabled()
  fireEvent.change(field,{target:{value:""}})
  await waitForDebounce()
  expect(screen.getByText("Vacina")).toBeVisible()
 })
 it("debounce com duas letras; marca elegibilidade sem autorizar compra",async()=>{
  const add=vi.fn(),approved=product("100","Sal mineral","1.NUTRIÇÃO")
  rpc.mockReturnValue({abortSignal:vi.fn().mockResolvedValue({data:[approved,product("200","Frete","5.DESPESAS"),product("300","Sem grupo",null)],error:null})})
  render(<PurchaseCatalogAutocomplete branch="CG" addedCodes={[]} onAdd={add}/>)
  const search=screen.getByRole("searchbox")
  fireEvent.change(search,{target:{value:"s"}})
  await waitForDebounce()
  expect(rpc).not.toHaveBeenCalled()
  fireEvent.change(search,{target:{value:"sa"}})
  expect(screen.getByRole("status")).toHaveTextContent("Buscando no catálogo")
  await waitForDebounce()
  expect(rpc).toHaveBeenCalledWith("fn_compras_atendimento_catalogo",{p_busca:"sa",p_filial:"CG",p_limite:15})
  expect(screen.getByText("Elegível para adicionar").parentElement).toHaveTextContent("Sal mineral")
  expect(screen.getAllByText("Não elegível")).toHaveLength(2)
  expect(screen.getByRole("button",{name:"Adicionar Frete"})).toBeDisabled()
  fireEvent.click(screen.getByRole("button",{name:"Adicionar Frete"}))
  expect(add).not.toHaveBeenCalled()
  fireEvent.click(screen.getByRole("button",{name:"Adicionar Sal mineral"}))
  expect(add).toHaveBeenCalledWith(approved)
 })
 it("usa o catálogo geral autorizado do comprador e inclui mercadoria de qualquer fornecedor",async()=>{
  const add=vi.fn()
  const row={...product("730","Sal pronto","1.NUTRIÇÃO"),fornecedor:"Outro fornecedor"}
  rpc.mockReturnValue({abortSignal:vi.fn().mockResolvedValue({data:[row],error:null})})
  render(<PurchaseCatalogAutocomplete branch="BDS" buyerMode addedCodes={[]} onAdd={add}/>)
  fireEvent.change(screen.getByRole("searchbox"),{target:{value:"730"}})
  await waitForDebounce()
  expect(rpc).toHaveBeenCalledWith("compras_comprador_catalogo",{p_busca:"730",p_filial:"BDS",p_limite:15})
  fireEvent.click(screen.getByRole("button",{name:"Adicionar Sal pronto"}))
  expect(add).toHaveBeenCalledWith(row)
 })
 it("exibe apenas o estoque consolidado, sem substituir o saldo local do item",async()=>{
  const add=vi.fn()
  const rows=[
   {...product("100","Saldo fracionado","1.NUTRIÇÃO"),estoque_qtde:47,pedido_pendente_qtde:999},
   {...product("200","Saldo zerado","1.NUTRIÇÃO"),estoque_qtde:0},
   {...product("300","Saldo desconhecido","1.NUTRIÇÃO"),estoque_qtde:48},
  ]
  rpc.mockReturnValueOnce({abortSignal:vi.fn().mockResolvedValue({data:rows,error:null})})
     .mockReturnValueOnce({abortSignal:vi.fn().mockResolvedValue({data:[
      {produto_cod:"100",estoque_rede:"1234.125"},{produto_cod:"200",estoque_rede:0},
     ],error:null})})
  render(<PurchaseCatalogAutocomplete branch="CG" buyerMode addedCodes={[]} onAdd={add}/>)
  fireEvent.change(screen.getByRole("searchbox"),{target:{value:"saldo"}})
  await waitForDebounce()
  expect(rpc).toHaveBeenCalledWith("compras_catalogo_estoque_rede",{p_codigos:["100","200","300"]})
  expect(screen.getByText("Saldo fracionado").closest("li")).toHaveTextContent("Estoque da rede: 1.234,125")
  expect(screen.getByText("Saldo zerado").closest("li")).toHaveTextContent("Estoque da rede: 0")
  expect(screen.getByText("Saldo desconhecido").closest("li")).toHaveTextContent("Estoque da rede: não informado")
  fireEvent.click(screen.getByRole("button",{name:"Adicionar Saldo fracionado"}))
  expect(add).toHaveBeenCalledWith(rows[0])
 })
 it("ignora saldo de uma busca anterior mesmo se chegar após a troca de filial",async()=>{
  let finish:(value:unknown)=>void=()=>{}
  rpc.mockReturnValueOnce({abortSignal:vi.fn().mockResolvedValue({data:[product("100","Resultado antigo","2.SAÚDE")],error:null})})
     .mockReturnValueOnce({abortSignal:vi.fn(()=>new Promise(resolve=>{finish=resolve}))})
     .mockReturnValueOnce({abortSignal:vi.fn().mockResolvedValue({data:[product("100","Resultado novo","2.SAÚDE")],error:null})})
     .mockReturnValueOnce({abortSignal:vi.fn().mockResolvedValue({data:[{produto_cod:"100",estoque_rede:7}],error:null})})
  const {rerender}=render(<PurchaseCatalogAutocomplete branch="CG" addedCodes={["100"]} onAdd={vi.fn()}/>)
  fireEvent.change(screen.getByRole("searchbox"),{target:{value:"aa"}})
  await waitForDebounce()
  rerender(<PurchaseCatalogAutocomplete branch="BDS" addedCodes={["100"]} onAdd={vi.fn()}/>)
  await waitForDebounce()
  await act(async()=>{finish({data:[{produto_cod:"100",estoque_rede:42}],error:null})})
  expect(screen.queryByText("Resultado antigo")).not.toBeInTheDocument()
  expect(screen.getByText("Resultado novo").closest("li")).toHaveTextContent("Estoque da rede: 7")
  expect(screen.getByRole("button",{name:"Adicionar Resultado novo"})).toBeDisabled()
 })
 it("não sinaliza elegibilidade quando a consulta erra",async()=>{
  rpc.mockReturnValue({abortSignal:vi.fn().mockResolvedValue({error:{code:"57014"},data:[product("100","Resposta incompleta","1.NUTRIÇÃO")]})})
  render(<PurchaseCatalogAutocomplete branch="CG" addedCodes={[]} onAdd={vi.fn()}/>)
  fireEvent.change(screen.getByRole("searchbox"),{target:{value:"sa"}})
  await waitForDebounce()
  expect(screen.getByRole("status")).toHaveTextContent("Não foi possível consultar")
  expect(screen.queryByText("Resposta incompleta")).not.toBeInTheDocument()
 })
 it("encerra a espera quando o catálogo não responde em oito segundos",async()=>{
  const abortSignal=vi.fn((_signal:AbortSignal)=>new Promise(()=>{}))
  rpc.mockReturnValue({abortSignal})
  render(<PurchaseCatalogAutocomplete branch="CG" addedCodes={[]} onAdd={vi.fn()}/>)
  fireEvent.change(screen.getByRole("searchbox"),{target:{value:"sa"}})
  await waitForDebounce()
  await act(async()=>{await vi.advanceTimersByTimeAsync(8001)})
  expect(abortSignal.mock.calls[0][0].aborted).toBe(true)
  expect(screen.getByRole("status")).toHaveTextContent("Não foi possível consultar")
 })
})
