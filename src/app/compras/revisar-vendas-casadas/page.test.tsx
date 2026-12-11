import {renderToStaticMarkup} from "react-dom/server"
import {beforeEach,describe,expect,it,vi} from "vitest"
import Page from "./page"

const {rpc}=vi.hoisted(()=>({rpc:vi.fn()}))
vi.mock("next/server",()=>({connection:async()=>undefined}))
vi.mock("next/navigation",()=>({useRouter:()=>({refresh:vi.fn(),push:vi.fn()})}))
vi.mock("@/lib/supabase/server",()=>({createSupabaseServerClient:async()=>({rpc})}))
async function html(params:Record<string,string>={}){
 const content=Page({searchParams:Promise.resolve(params)}).props.children
 return renderToStaticMarkup(await content.type(content.props))
}
const sample={filial:"CG",codigo:"0012",produto:"Carga de teste",dia_venda:"2026-12-07",venda_qtd:100,mediana_qtd:10,dia_compra:"2026-12-08",compra_qtd:98,confianca:"ALTA",decisao:"PENDENTE",vda_bruta:9876543}
describe("Fila de revisão",()=>{
 beforeEach(()=>rpc.mockReset())
 it("comprador vê a evidência, não o valor financeiro",async()=>{
  rpc.mockResolvedValueOnce({data:{perfil:"comprador",filiais:["CG"],data_base:"2026-12-10"},error:null}).mockResolvedValueOnce({data:[sample],error:null})
  const content=await html()
  expect(content).toContain("Carga de teste")
  expect(content).toContain("Revisar suspeita")
  expect(content).toContain("não muda o giro")
  expect(content).not.toContain("9876543")
 })
 it("Master consulta a fila sem controle de revisão",async()=>{
  rpc.mockResolvedValueOnce({data:{perfil:"master",filiais:["CG"],data_base:"2026-12-10"},error:null}).mockResolvedValueOnce({data:[sample],error:null})
  const content=await html({filial:"CG"})
  expect(content).toContain("No Master, a fila é de consulta")
  expect(content).toContain("Carga de teste")
  expect(content).not.toContain("Revisar suspeita")
 })
 it("não consulta a fila sem autorização",async()=>{
  rpc.mockResolvedValueOnce({data:null,error:null})
  expect(await html()).toContain("Acesso restrito")
  expect(rpc).toHaveBeenCalledTimes(1)
 })
})
