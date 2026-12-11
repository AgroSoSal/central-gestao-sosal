import {renderToReadableStream} from "react-dom/server"
import {afterEach,describe,expect,it,vi} from "vitest"
import {BuyerStrategicDashboard} from "./buyer-strategic-dashboard"

const {need,masterNeed}=vi.hoisted(()=>({need:vi.fn(),masterNeed:vi.fn()}))
vi.mock("@/components/compras/purchase-loading",()=>({PurchaseQueryForm:({children}:React.PropsWithChildren)=><form>{children}</form>,PurchaseRefreshButton:()=>null}))
vi.mock("@/domains/compras/server/load-purchase-needs",()=>({needDates:()=>({base:"2026-12-11",month:"2027-01-01"}),loadOperationalNeeds:need,loadPurchaseNeeds:masterNeed}))

const ready={state:"ready",rows:[{product:{produto_cod:"0012",descricao:"Produto piloto"},priority:"ruptura",quantity:12,stock:0,incoming:0,dde:0,target:30,
 reason:"Sem estoque físico e necessidade adicional.",estimate:918765.12,cost:718765.12,abc:"A"}],source:{estoque_atualizado:"2026-12-11T08:00:00Z",pedidos_atualizado:"2026-12-11T08:00:00Z"}}
const deliveries={base:"2026-12-11",total:2,rows:[
 {loja:"CG",filial_nf:"CG",pedido:"ONE",produto_codigo:"0012",categoria:"mercadoria",quantidade_pendente:1,previsao_entrega:"2026-12-10",valor_pendente:819451},
 {loja:"RIO",filial_nf:"RIO",pedido:"TWO",produto_codigo:"0013",categoria:"mercadoria",quantidade_pendente:1,previsao_entrega:"2026-12-10",valor_pendente:819452},
]}
function client(scope:string[]=["CG"],failReviews=false){
 const mock=vi.fn((name:string)=>{
  const response=name==="compras_minhas_filiais"?{data:scope,error:null}:name.includes("entregas")||name.includes("followup")?{data:deliveries,error:null}:
    name.includes("solicitacoes")?{data:[{id:"p1",filial:"CG",produto:"Pedido piloto",situacao:"NOVA",quantidade:2}],error:null}:
    failReviews?{data:null,error:{code:"57014"}}:{data:Array.from({length:31},()=>({})),error:null}
  return {abortSignal:()=>Promise.resolve(response)}
 })
 return {rpc:mock} as unknown as Parameters<typeof BuyerStrategicDashboard>[0]["client"]
}
async function html(props:Parameters<typeof BuyerStrategicDashboard>[0]){
 const page=await BuyerStrategicDashboard(props)
 const stream=await renderToReadableStream(page)
 await stream.allReady
 return (await new Response(stream).text()).replace(/<!--.*?-->/g,"")
}
afterEach(()=>{need.mockReset();masterNeed.mockReset()})
describe("Painel estratégico do comprador",()=>{
 it("filtra filial, mostra pendências e não entrega valores financeiros na saída",async()=>{
  need.mockResolvedValue(ready)
  const sut=client()
  const content=await html({client:sut,master:false,requested:"RIO"})
  expect(need.mock.calls[0]?.[1]).toBe("CG")
  expect(content).toContain("Produto piloto")
  expect(content).toContain("Pedido piloto")
  expect(content).toContain("30+")
  expect(content).toContain("situacao=atrasada")
  expect(content).not.toContain("819451")
  expect(content).not.toContain("918765")
  expect(content).not.toContain("718765")
  expect(content).not.toContain("/compras/otb")
 })
 it("mantém entregas quando giro e revisão falham",async()=>{
  need.mockResolvedValue({state:"unavailable",partial:{total:6}})
  const content=await html({client:client(["CG"],true),master:false,requested:"CG"})
  expect(content).toContain("confirmou 6 ocorrências de ruptura física")
  expect(content).toContain("Indisponível")
  expect(content).toContain("Pedido piloto")
  expect(content).toContain("Pedidos de mercadoria no recorte: 1")
 })
 it("Master vê o mesmo painel operacional, separadamente do gerencial",async()=>{
  masterNeed.mockResolvedValue(ready)
  const content=await html({client:client(),master:true,requested:"CG"})
  expect(content).toContain("Painel Gerencial")
  expect(content).toContain("Produto piloto")
  expect(need).not.toHaveBeenCalled()
 })
})
