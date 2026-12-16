import {cleanup,fireEvent,render,screen} from "@testing-library/react"
import {afterEach,expect,it,vi} from "vitest"
import {PurchaseItemInsights} from "./purchase-item-insights"
const {rpc,suggestion}=vi.hoisted(()=>({rpc:vi.fn(),suggestion:vi.fn()}))
vi.mock("@/app/compras/novo-pedido/item-suggestion",()=>({readItemDdeSuggestion:suggestion}))
vi.mock("@/lib/supabase/client",()=>({createSupabaseBrowserClient:()=>({rpc})}))
afterEach(()=>{cleanup();vi.clearAllMocks()})
it("consulta só o item e filial selecionados e não presume margem ausente",async()=>{
 rpc.mockImplementation((_name:string,args:{p_codigo:string;p_filial:string})=>({abortSignal:()=>Promise.resolve({error:null,data:{
  codigo:args.p_codigo,filial:args.p_filial,curvas:{[args.p_filial]:args.p_filial==="CG"?"A":"B"},base:"2026-12-15",
  dde:args.p_filial==="CG"?22:null,estoque:args.p_filial==="CG"?2025:null,estoque_atualizado_em:args.p_filial==="CG"?"2026-12-16T06:05:23.146167Z":null,giro:90,margens:[{mes:"2026-11-01",situacao:"calculada",percentual:-10},{mes:"2026-10-01",situacao:"sem_registros",percentual:null}]
 }})}))
 render(<PurchaseItemInsights code="101" branch="CG" quantity={25} branches={[{code:"CG",name:"Campo Grande"},{code:"BDS",name:"Bandeirantes"}]}/>)
 expect(await screen.findByText("22 dias")).toBeVisible()
 expect(screen.getByText("2.050 dias")).toBeVisible()
 expect(screen.getByText("2.025 un.")).toBeVisible()
 expect(screen.getByText("A",{exact:true})).toBeVisible()
 expect(screen.getByText("-10%")).toBeVisible()
 expect(screen.getByText("Sem registro")).toBeVisible()
 fireEvent.change(screen.getByLabelText("Filial dos indicadores"),{target:{value:"BDS"}})
 expect(await screen.findByText("B",{exact:true})).toBeVisible()
 expect(screen.queryByText("22 dias")).not.toBeInTheDocument()
 expect(screen.queryByText("2.025 un.")).not.toBeInTheDocument()
 expect(screen.getByText("Não informado")).toBeVisible()
 expect(rpc).toHaveBeenLastCalledWith("compras_indicadores_item",{p_filial:"BDS",p_codigo:"101"})
})

it("mostra meta e sugestão do SKU na filial ativa, incluindo zero legítimo",async()=>{
 suggestion.mockImplementation(async (scope:string)=>scope==="CG"?{quantity:0,target:45,reason:"Cobertura atende à meta."}:{quantity:9,target:45,reason:"Reposição necessária."})
 rpc.mockImplementation((_name:string,args:{p_codigo:string;p_filial:string})=>({abortSignal:()=>Promise.resolve({error:null,data:{
  codigo:args.p_codigo,filial:args.p_filial,curvas:{},dde:21,giro:320,margens:[],
  ranking_marcas:{grupo:"GRUPO 1",total:2,atual:{marca:"MARCA TESTE",posicao:2,percentual:14,itens:2},top:[{marca:"MARCA A",posicao:1,percentual:23,itens:1}]}
 }})}))
 const props={code:"101",quantity:3,showSuggestion:true}
 const view=render(<PurchaseItemInsights {...props} branch="CG"/>)
 expect(await screen.findByText("0 un.")).toBeVisible()
 expect(screen.getByText("Meta do DDE: 45 dias")).toBeVisible()
 expect(screen.getByText(/MARCA TESTE · 2º de 2 · 14%/)).toBeVisible()
 view.rerender(<PurchaseItemInsights {...props} branch="BDS"/>)
 expect(await screen.findByText("9 un.")).toBeVisible()
 expect(suggestion).toHaveBeenLastCalledWith("BDS","101")
})
