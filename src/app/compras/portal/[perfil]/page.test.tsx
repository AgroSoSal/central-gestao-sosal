import type {ReactElement} from "react"
import {renderToStaticMarkup} from "react-dom/server"
import {beforeEach,describe,expect,it,vi} from "vitest"
import Page from "./page"
import {calculateOtb} from "@/domains/compras/domain/otb-calculation"

const {createClient,loadSnapshot,redirect,storedReference} = vi.hoisted(() => ({
  storedReference:new Map<string,unknown>(),createClient:vi.fn(),loadSnapshot:vi.fn(),redirect:vi.fn((href:string)=>{throw Error("redirect:"+href)}),
}))
vi.mock("next/cache",()=>({unstable_cache:(callback:()=>Promise<unknown>,key:string[])=>async()=>{
  const entry=JSON.stringify(key)
  try{
   const value=await callback()
   storedReference.set(entry,value)
   return value
  }catch(error){
   if(storedReference.has(entry))return storedReference.get(entry)
   throw error
  }
}}))
vi.mock("next/server",()=>({connection:async()=>{}}))
vi.mock("next/navigation",()=>({notFound:()=>{throw Error("not found")},redirect,useRouter:()=>({refresh:()=>{}})}))
vi.mock("@/lib/supabase/server",()=>({createSupabaseServerClient:createClient}))
vi.mock("@/components/compras/purchase-loading",()=>({PurchaseRefreshButton:()=>null}))
vi.mock("@/components/compras/buyer-strategic-dashboard",()=>({BuyerStrategicDashboard:({master}:{master:boolean})=><section aria-label="Atalhos do comprador"><h1>Painel do comprador</h1><p>{master?"Visão Master":"Visão operacional"}</p><a>Novo pedido de compra</a><a>Sugestões de transferências</a></section>}))

vi.mock("@/domains/compras/server/load-otb-snapshot",()=>({
  loadOtbSnapshot:loadSnapshot,
  otbBuyingWindow:()=>({purchaseStart:"2027-01-01"}),
}))

function session({management=false,editableManagement=false,admin=false,master=true,denied=false,pilot=false,userId="user-synthetic"}:{management?:boolean;editableManagement?:boolean;admin?:boolean;master?:boolean;denied?:boolean;pilot?:boolean;userId?:string}={}){
  const rpc=vi.fn((name:string)=>{
    if(name==="erp_acesso_estado")return Promise.resolve({data:{master,admin_usuarios:admin,...(pilot?{compras_piloto_ativo:true,cadastro_compras_disponivel:true}:{})},error:null})
    if(name==="fn_listar_decisoes_compra")return Promise.resolve({data:[],error:denied?{}:null})
    if(name==="fn_compras_evidencia_vencimentos")return {abortSignal:()=>Promise.resolve({data:{
      siscom_atualizado_em:"2026-12-09T14:37:02Z",rows:[
       {competencia:"2027-01-01",siscom:250,web:50},{competencia:"2027-02-01",siscom:100,web:20},{competencia:"2027-03-01",siscom:0,web:0},
      ],
    },error:null})}
    return {abortSignal:()=>Promise.resolve({data:[],error:null})}
  })
  createClient.mockResolvedValue({
    auth:{getUser:vi.fn().mockResolvedValue({data:{user:{
      id:userId,
      app_metadata:{compras_role:management?"gerencial":"comprador"},
      user_metadata:{compras_role:editableManagement?"gerencial":"comprador"},
    }},error:null})},
    rpc,
  })
  return rpc
}
async function portal(perfil:string){
  const view=Page({params:Promise.resolve({perfil})})
  const child=view.props.children as ReactElement<{params:Promise<{perfil:string}>}>
  return await (child.type as (props:typeof child.props)=>Promise<ReactElement>)(child.props)
}
describe("portais de compras",()=>{
 beforeEach(()=>{
  vi.clearAllMocks()
  storedReference.clear()
  loadSnapshot.mockResolvedValue({automaticReference:{state:"referencia_parcial",result:{months:[]}}})
 })
 it("abre o módulo após a ativação e preserva as restrições do comprador",async()=>{
  session({master:false,denied:true,pilot:true})
  const html=renderToStaticMarkup(await portal("comprador"))
  expect(html).toContain("Novo pedido")
  expect(html).not.toContain("Primeiro acesso confirmado")
  expect(html).toContain("Sugestões de transferências")
  expect(loadSnapshot).not.toHaveBeenCalled()
  const privileged=renderToStaticMarkup(await portal("gerencial"))
  expect(privileged).not.toContain("Novo pedido")
  expect(privileged).not.toContain("Painel gerencial de compras")
 })
 it("abre o painel operacional sem preparar nenhum dos blocos financeiros",async()=>{
  const rpc=session({master:false,pilot:true})
  const view=await portal("comprador")
  const html=renderToStaticMarkup(view)
  expect(html).toContain("Novo pedido de compra")
  expect(html).not.toMatch(/verba|compromissos internos|saldo indicativo de compras/i)
  expect(rpc.mock.calls.map(([name])=>name)).toEqual(["erp_acesso_estado"])
  expect(loadSnapshot).not.toHaveBeenCalled()
 })
 it.each([{admin:true},{management:true}])("Master consegue abrir a visão operacional sem trocar suas permissões %o",async(access)=>{
  session(access)
  expect(renderToStaticMarkup(await portal("comprador"))).toContain("Visão Master")
  expect(loadSnapshot).not.toHaveBeenCalled()
 })
 it("mantém a navegação operacional se a permissão gerencial não for comprovada",async()=>{
  session({editableManagement:true,master:false,pilot:true})
  const html=renderToStaticMarkup(await portal("comprador"))
  expect(html).toContain("Atalhos do comprador")
  expect(html).not.toMatch(/verba|compromissos internos/i)
 })
 it("bloqueia o painel operacional sem Master ou comprador ativado",async()=>{
  session({master:false,editableManagement:true})
  expect(renderToStaticMarkup(await portal("comprador"))).toContain("Acesso restrito")
  expect(loadSnapshot).not.toHaveBeenCalled()
 })
 it("não autoriza abrir o painel financeiro com papel editável pelo próprio usuário",async()=>{
  const rpc=session({editableManagement:true})
  const html=renderToStaticMarkup(await portal("gerencial"))
  expect(html).toContain("Acesso restrito ao perfil gerencial de Compras.")
  expect(rpc.mock.calls.map(([name])=>name)).toEqual(["fn_listar_decisoes_compra","erp_acesso_estado"])
  expect(loadSnapshot).not.toHaveBeenCalled()
 })
 it("exibe o painel gerencial a um Master com a indicação confiável no app_metadata",async()=>{
  session({management:true})
  const html=renderToStaticMarkup(await portal("gerencial"))
  expect(html).toContain("Painel gerencial de compras")
  expect(html).toContain("Verba indicativa")
 })
 it("alternativamente permite a conta administrativa titular ativa",async()=>{
  session({admin:true})
  const html=renderToStaticMarkup(await portal("gerencial"))
  expect(html).toContain("Painel gerencial de compras")
 })
 it("nega antes de montar a projeção se o Master não passou na verificação",async()=>{
  session({management:true,denied:true})
  const html=renderToStaticMarkup(await portal("gerencial"))
  expect(html).toContain("Acesso restrito a usuários autorizados de Compras.")
  expect(loadSnapshot).not.toHaveBeenCalled()
 })
 it("nega a visão gerencial se o estado de acesso não confirma Master ativo",async()=>{
  session({management:true,admin:true,master:false})
  const html=renderToStaticMarkup(await portal("gerencial"))
  expect(html).toContain("Acesso restrito ao perfil gerencial de Compras.")
  expect(loadSnapshot).not.toHaveBeenCalled()
 })
 it("usa a agenda de vencimentos SISCOM e Web para os cartões gerenciais",async()=>{
  const rpc=session({admin:true})
  const page=await portal("gerencial")
  const {children:sections}=page.props as {children:ReactElement<{children?:ReactElement}>[]}
  const block=sections.at(-3)?.props.children
  if(!block)throw Error("cartões de saldo não foram montados")
  await (block.type as (props:unknown)=>Promise<ReactElement>)(block.props)
  expect(rpc).toHaveBeenCalledWith("fn_compras_evidencia_vencimentos",{p_inicio:"2027-01-01"})
  expect(rpc.mock.calls.map(([name])=>name)).not.toContain("fn_gestao_pedido_interno_compromissos")
 })
 it("mantém os saldos quando a OTB falha após um cálculo válido, sem reaproveitar entre usuários",async()=>{
  const months=calculateOtb({source:"QA",baseDate:"2026-12-09",months:["2027-01-01","2027-02-01","2027-03-01"],cashCaps:[10000,10000,10000],mpNeeds:[0,0,0],buyerShare:0.85,subgroups:[1,2,3,4].map(i=>({line:"Linha "+i,name:"Grupo "+i,kind:"S",openingStock:1000,priorOrders:0,forecastCost:[1000,1000,1000],targetStock:[1000,1000,1000],curveAShare:1,alreadyRecorded:[0,0,0],tiedSalesApproved:[0,0,0]}))}).months
  async function balanceHtml(){
   const page=await portal("gerencial")
   const {children:sections}=page.props as {children:ReactElement<{children?:ReactElement}>[]}
   const block=sections.at(-3)?.props.children
   if(!block)throw Error("cartões de saldo não foram montados")
   return renderToStaticMarkup(await (block.type as (props:unknown)=>Promise<ReactElement>)(block.props))
  }
  try{
   vi.setSystemTime(new Date("2026-12-09T19:00:00Z"))
   session({admin:true})
   loadSnapshot.mockResolvedValueOnce({automaticReference:{state:"referencia_parcial",result:{months}}})
   expect(await balanceHtml()).toContain("OTB calculada em")
   vi.setSystemTime(new Date("2026-12-09T19:14:00Z"))
   loadSnapshot.mockRejectedValueOnce(Error("timeout simulado"))
   const previous=await balanceHtml()
   expect(previous).toContain("Último cálculo válido da OTB")
   expect(previous).toContain("09/12/2026")
   expect(previous).toContain("Buscando a atualização da OTB automaticamente")
   expect(previous).not.toContain("Indisponível")
   loadSnapshot.mockResolvedValueOnce({automaticReference:{state:"referencia_parcial",result:{months}}})
   const fresh=await balanceHtml()
   expect(fresh).toContain("OTB calculada em")
   expect(fresh).not.toContain("Buscando a atualização da OTB automaticamente")
   session({admin:true,userId:"outro-usuario"})
   loadSnapshot.mockRejectedValueOnce(Error("timeout simulado"))
   const withoutCache=await balanceHtml()
   expect(withoutCache).toContain("Indisponível")
   expect(withoutCache).not.toContain("Último cálculo válido da OTB")
  }finally{vi.useRealTimers()}
 })
 it("consulta a projeção SISCOM e web apenas no gerencial, usando o mesmo mês inicial",async()=>{
  const rpc=session({admin:true})
  const page=await portal("gerencial")
  const {children:sections}=page.props as {children:ReactElement<{children?:ReactElement}>[]}
  const block=sections.at(-1)?.props.children
  if(!block)throw Error("bloco de compromissos gerenciais não foi montado")
  const body=await (block.type as (props:unknown)=>Promise<ReactElement>)(block.props)
  const html=renderToStaticMarkup(body)
  expect(rpc).toHaveBeenCalledWith("fn_compras_evidencia_vencimentos",{p_inicio:"2027-01-01"})
  expect(html.replace(/\u00a0/g," ")).toContain("R$ 300,00")
  expect(html).toContain("ainda não vinculados ao SISCOM")
  expect(html).toContain("não é verba disponível nem autorização de compra.")
 })
 it("não expõe atalhos financeiros na administração operacional sem privilégio",async()=>{
  session()
  const html=renderToStaticMarkup(await portal("administracao"))
  expect(html).toContain("Fila para revisão e vínculo")
  expect(html).not.toMatch(/Painel gerencial de compras|Dashboard gerencial|OTB, verba e projeção 12M/)
 })
})
