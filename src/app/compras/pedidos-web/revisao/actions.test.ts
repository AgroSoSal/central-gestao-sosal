import {beforeEach,expect,it,vi} from "vitest"
import {decideCommercialOrder} from "./actions"
const {rpc,redirect}=vi.hoisted(()=>({rpc:vi.fn(),redirect:vi.fn((path:string)=>{throw Error(path)})}))
vi.mock("next/navigation",()=>({redirect,RedirectType:{replace:"replace"}}))
vi.mock("next/cache",()=>({revalidatePath:vi.fn()}))
vi.mock("@/lib/supabase/server",()=>({createSupabaseServerClient:async()=>({auth:{getUser:async()=>({data:{user:{id:"exemplo"}},error:null})},rpc})}))
beforeEach(()=>{redirect.mockClear();rpc.mockReset();rpc.mockResolvedValue({data:99,error:null})})
function form(action:string,reason?:string){
 const f=new FormData();f.set("id","87");f.set("revision","6");f.set("decision",action);if(reason!==undefined)f.set("reason",reason);return f
}
for(const action of ["APROVAR","REPROVAR"]){
 it(action+" sem exigir observação, mantendo decisão auditável",async()=>{
  const decision=decideCommercialOrder({status:"idle",message:""},form(action,"  "))
  if(action==="APROVAR")await expect(decision).rejects.toThrow("/compras/pedidos-web/revisao?situacao=aprovacao")
  else expect((await decision).status).toBe("success")
  expect(rpc).toHaveBeenCalledWith("fn_gestao_pedido_decisao_manual_comercial",{p_id:87,p_esperado:6,p_acao:action,p_motivo:"Sem observação informada."})
 })
}
it("preserva a observação preenchida",async()=>{
 await expect(decideCommercialOrder({status:"idle",message:""},form("APROVAR","  Condições conferidas.  "))).rejects.toThrow("/compras/pedidos-web/revisao")
 expect(rpc.mock.calls[0][1].p_motivo).toBe("Condições conferidas.")
})
it("aprova com uma observação curta, sem criar exigência artificial",async()=>{
 await expect(decideCommercialOrder({status:"idle",message:""},form("APROVAR","ok"))).rejects.toThrow("/compras/pedidos-web/revisao")
 expect(rpc.mock.calls[0][1].p_motivo).toBe("Obs.: ok")
})

it("depois de aprovar volta à fila com os filtros anteriores",async()=>{
 const f=form("APROVAR");f.set("filial","CG");f.set("situacao","todos");f.set("busca","Agro & Cia")
 await expect(decideCommercialOrder({status:"idle",message:""},f)).rejects.toThrow("/compras/pedidos-web/revisao?situacao=todos&filial=CG&busca=Agro+%26+Cia")
 expect(redirect).toHaveBeenCalledWith("/compras/pedidos-web/revisao?situacao=todos&filial=CG&busca=Agro+%26+Cia","replace")
})
it("não volta à fila se a aprovação falhou",async()=>{
 rpc.mockResolvedValueOnce({data:null,error:{code:"40001"}})
 expect((await decideCommercialOrder({status:"idle",message:""},form("APROVAR"))).status).toBe("error")
 expect(redirect).not.toHaveBeenCalled()
})
