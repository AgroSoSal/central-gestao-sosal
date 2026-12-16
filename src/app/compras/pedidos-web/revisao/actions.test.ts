import {beforeEach,expect,it,vi} from "vitest"
import {decideCommercialOrder} from "./actions"
const {rpc}=vi.hoisted(()=>({rpc:vi.fn()}))
vi.mock("next/cache",()=>({revalidatePath:vi.fn()}))
vi.mock("@/lib/supabase/server",()=>({createSupabaseServerClient:async()=>({auth:{getUser:async()=>({data:{user:{id:"exemplo"}},error:null})},rpc})}))
beforeEach(()=>{rpc.mockReset();rpc.mockResolvedValue({data:99,error:null})})
function form(action:string,reason?:string){
 const f=new FormData();f.set("id","87");f.set("revision","6");f.set("decision",action);if(reason!==undefined)f.set("reason",reason);return f
}
for(const action of ["APROVAR","REPROVAR"]){
 it(action+" sem exigir observação, mantendo decisão auditável",async()=>{
  expect((await decideCommercialOrder({status:"idle",message:""},form(action,"  "))).status).toBe("success")
  expect(rpc).toHaveBeenCalledWith("fn_gestao_pedido_decisao_manual_comercial",{p_id:87,p_esperado:6,p_acao:action,p_motivo:"Sem observação informada."})
 })
}
it("preserva a observação preenchida",async()=>{
 await decideCommercialOrder({status:"idle",message:""},form("APROVAR","  Condições conferidas.  "))
 expect(rpc.mock.calls[0][1].p_motivo).toBe("Condições conferidas.")
})
it("aprova com uma observação curta, sem criar exigência artificial",async()=>{
 expect((await decideCommercialOrder({status:"idle",message:""},form("APROVAR","ok"))).status).toBe("success")
 expect(rpc.mock.calls[0][1].p_motivo).toBe("Obs.: ok")
})
