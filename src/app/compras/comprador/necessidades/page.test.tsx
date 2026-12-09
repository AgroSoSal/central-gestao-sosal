import {renderToStaticMarkup} from "react-dom/server"
import type {ReactElement} from "react"
import {describe,expect,it,vi} from "vitest"
import Page from "./page"

const load=vi.hoisted(()=>vi.fn())
vi.mock("next/server",()=>({connection:async()=>{}}))
vi.mock("next/navigation",()=>({useRouter:()=>({push:vi.fn(),refresh:vi.fn()})}))
vi.mock("@/lib/supabase/server",()=>({createSupabaseServerClient:async()=>({
 auth:{getUser:async()=>({data:{user:{id:"master"}},error:null})},
 rpc:async()=>({error:null}),
})}))
vi.mock("@/domains/compras/server/load-purchase-needs",()=>({loadPurchaseNeeds:load,needDates:()=>({base:"2026-12-09",month:"2026-12-01"})}))

describe("Necessidade de compras",()=>{
 it("consulta a rede sem clique e detalha a indisponibilidade sem fingir que o estoque é zero",async()=>{
  load.mockResolvedValue({state:"unavailable",reason:"A base não passou na conferência.",partial:{branches:["CG"],total:1,rows:[{code:"49",name:"Produto exemplo",branch:"CG",sold90:7}]},coverage:[
   {label:"Estoque físico",status:"4 de 6 filiais na data-base",current:false},
   {label:"Giro de vendas",status:"6 de 6 filiais na data-base",current:true},
  ]})
  const page=Page({searchParams:Promise.resolve({})})
  const child=page.props.children as ReactElement<Record<string,unknown>>
  const resolve=child.type as (props:Record<string,unknown>)=>Promise<ReactElement>
  const html=renderToStaticMarkup(await resolve(child.props))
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
