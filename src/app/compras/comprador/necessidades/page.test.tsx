import {renderToStaticMarkup} from "react-dom/server"
import type {ReactElement} from "react"
import {beforeEach,describe,expect,it,vi} from "vitest"
import Page from "./page"

const {load,operational,rpc}=vi.hoisted(()=>({load:vi.fn(),operational:vi.fn(),rpc:vi.fn()}))
vi.mock("next/server",()=>({connection:async()=>{}}))
vi.mock("next/navigation",()=>({useRouter:()=>({push:vi.fn(),refresh:vi.fn()})}))
vi.mock("@/lib/supabase/server",()=>({createSupabaseServerClient:async()=>({
 auth:{getUser:async()=>({data:{user:{id:"master"}},error:null})},
 rpc,
})}))
vi.mock("@/domains/compras/server/load-purchase-needs",()=>({loadPurchaseNeeds:load,loadOperationalNeeds:operational,needDates:()=>({base:"2026-12-09",month:"2026-12-01"})}))

async function view(params:Record<string,string>={}){
 const page=Page({searchParams:Promise.resolve(params)})
 const child=page.props.children as ReactElement<Record<string,unknown>>
 const resolve=child.type as (props:Record<string,unknown>)=>Promise<ReactElement>
 return renderToStaticMarkup(await resolve(child.props))
}
describe("Necessidade de compras",()=>{
 beforeEach(()=>{rpc.mockReset();load.mockReset();operational.mockReset()})

 it("consulta a rede sem clique e detalha a indisponibilidade sem fingir que o estoque é zero",async()=>{
  rpc.mockResolvedValue({data:{master:true},error:null})
  load.mockResolvedValue({state:"unavailable",reason:"A base não passou na conferência.",partial:{branches:["CG"],total:1,rows:[{code:"49",name:"Produto exemplo",branch:"CG",sold90:7}]},coverage:[
   {label:"Estoque físico",status:"4 de 6 filiais na data-base",current:false},
   {label:"Giro de vendas",status:"6 de 6 filiais na data-base",current:true},
  ]})
  const html=await view()
  expect(load).toHaveBeenCalledWith(expect.anything(),"REDE","2026-12-09","2026-12-01")
  expect(html).toContain("Reposição não calculada")
  expect(html).toContain("4 de 6 filiais na data-base")
  expect(html).toContain("Atualizar consulta")
  expect(html).toContain("Ver gráficos de Compras")
  expect(html).toContain("Aguardando uma base válida")
  expect(html).toContain("Rupturas físicas confirmadas")
  expect(html).toContain("Produto exemplo")
  expect(html).toContain("Campo Grande")
 })
})

describe("Painel revisado por perfil",()=>{
 beforeEach(()=>{rpc.mockReset();load.mockReset();operational.mockReset()})
 const sample={state:"ready",rows:[{product:{produto_cod:"0001",descricao:"Produto de teste",fornecedor:"Fornecedor de teste"},priority:"ruptura",quantity:12,stock:0,incoming:1,internal:0,dde:0,target:30,reason:"Sem estoque físico e necessidade adicional.",estimate:null,cost:null,abc:"A"}],source:{estoque_atualizado:"2026-12-09T10:00:00Z",pedidos_atualizado:"2026-12-09T10:00:00Z"},excluded:0,material:0,warnings:[]}
 it("deixa motivo, filial e próxima ação visíveis também no Master",async()=>{
  rpc.mockResolvedValue({data:{master:true},error:null});load.mockResolvedValue(sample)
  const html=await view({filial:"CG"})
  expect(html).toContain("Sem estoque físico e necessidade adicional.")
  expect(html).toContain("Revisar reposição")
  expect(html).toContain("Campo Grande")
  expect(html).toContain("Consultar OTB no Painel Gerencial")
 })
 it("usa a fonte operacional e não mostra o atalho de OTB para comprador",async()=>{
  rpc.mockResolvedValueOnce({data:{compras_piloto_ativo:true},error:null}).mockResolvedValueOnce({data:["CG"],error:null})
  operational.mockResolvedValue(sample)
  const html=await view({filial:"RIO"})
  expect(operational).toHaveBeenCalledTimes(1)
  expect(operational).toHaveBeenCalledWith(expect.anything(),"CG","2026-12-09","2026-12-01")
  expect(html).toContain("Produto de teste")
  expect(html).toContain("Itens com sugestão de compra")
  expect(html).not.toContain("Consultar OTB no Painel Gerencial")
  expect(html).not.toContain('value="RIO"')
 })
 it("bloqueia perfis que não pertencem a Compras",async()=>{
  rpc.mockResolvedValueOnce({data:{master:false,compras_piloto_ativo:false},error:null})
  expect(await view()).toContain("Acesso de Compras não autorizado.")
  expect(operational).not.toHaveBeenCalled()
  expect(load).not.toHaveBeenCalled()
 })
})
