import {beforeEach,describe,expect,it,vi} from "vitest"
import {loadSupplierAnalysis} from "./supplier-actions"

const fake=vi.hoisted(()=>({
 rpc:vi.fn(), getUser:vi.fn(),loadNeeds:vi.fn(),raw:vi.fn()
}))
vi.mock("@/lib/supabase/server",()=>({createSupabaseServerClient:async()=>({rpc:fake.rpc,auth:{getUser:fake.getUser}})}))
vi.mock("@/domains/compras/server/load-purchase-needs",()=>({
 needDates:()=>({base:"2026-12-09",month:"2026-12-01"}),
 loadPurchaseNeeds:fake.loadNeeds,readPurchaseNeedsRaw:fake.raw,
}))
const builder=(data:unknown,error:unknown=null)=>({abortSignal:async()=>({data,error})})
beforeEach(()=>{vi.resetAllMocks();fake.getUser.mockResolvedValue({data:{user:{id:"buyer"}},error:null})})
describe("consulta de fornecedor no pedido",()=>{
 it("não lê catálogo sem sessão",async()=>{
  fake.getUser.mockResolvedValue({data:{user:null},error:null})
  expect((await loadSupplierAnalysis("CG","45")).state).toBe("unavailable")
  expect(fake.rpc).not.toHaveBeenCalled()
 })
 it("confirma fornecedor, usa só a associação exata e não inventa reposição com estoque parcial",async()=>{
  fake.rpc.mockReturnValueOnce(builder([{codigo:"45",nome:"Agro Pai"}])).mockReturnValueOnce(builder([
   {produto_cod:"1",fornecedor:"Agro Pai",descricao:"Produto certo"},
   {produto_cod:"2",fornecedor:"Agro Pai Rações",descricao:"Outro fornecedor"}
  ]))
  fake.raw.mockReturnValue(builder({base:"2026-12-09",filial:"REDE",estoque_filiais:4,abc_filiais:6,itens:[]}))
  const r=await loadSupplierAnalysis("REDE","45")
  expect(fake.rpc).toHaveBeenNthCalledWith(2,"fn_compras_atendimento_catalogo",{p_busca:"Agro Pai",p_filial:"REDE",p_limite:40})
  expect(fake.raw).toHaveBeenCalledWith(expect.anything(),"REDE","2026-12-09",["1"])
  expect(fake.loadNeeds).not.toHaveBeenCalled()
  expect(r).toMatchObject({state:"ready",rows:[{product:{produto_cod:"1"},suggestedQuantity:null,stock:null}]})
 })
 it("não consulta por nome compartilhado entre dois registros",async()=>{
  fake.rpc.mockReturnValueOnce(builder([{codigo:"45",nome:"Agro Pai"},{codigo:"50",nome:"Agro Pai"}]))
  expect((await loadSupplierAnalysis("CG","45")).state).toBe("unavailable")
  expect(fake.rpc).toHaveBeenCalledTimes(1)
 })
})
