import {cleanup,fireEvent,render,screen,waitFor,within} from "@testing-library/react"
import {afterEach,expect,it,vi} from "vitest"
import {AtendimentoFornecedor} from "./atendimento-fornecedor"

const {rpc}=vi.hoisted(()=>({rpc:vi.fn()}))
vi.mock("next/navigation",()=>({useRouter:()=>({refresh:vi.fn(),replace:vi.fn()})}))
vi.mock("@/lib/supabase/client",()=>({createSupabaseBrowserClient:()=>({rpc})}))
afterEach(()=>{cleanup();vi.restoreAllMocks()})

it("salva e retoma sem fornecedor, condição ou itens e conserva FOB",async()=>{
 const id="00000000-0000-0000-0000-000000000044"
 let saved:unknown
 rpc.mockImplementation(async (name:string,args:{p_acao?:string;p_dados?:unknown})=>{
   if(name!=="compras_rascunho_preparo")return {error:null,data:[]}
   if(args.p_acao==="salvar"){saved=args.p_dados;return {data:{id},error:null}}
   if(args.p_acao==="listar")return {data:[{id,titulo:"Fornecedor a confirmar",atualizado_em:"2026-12-16T13:00:00Z",itens:0}],error:null}
   if(args.p_acao==="carregar")return {data:saved,error:null}
   return {error:null,data:[]}
 })
 render(<AtendimentoFornecedor branch="CG" baseDate="2026-12-16" orderEntry buyerMode destinationBranches={[{code:"CG",name:"Campo Grande"}]} deliveryAddresses={{CG:"Av. Exemplo, 10"}}
  products={[]} drafts={[]} ddeMetas={[]} ddeObservado={[]} posicaoConectada={false} competencia="2026-12-01"/>)
 fireEvent.change(screen.getByLabelText("Vendedor do fornecedor"),{target:{value:"Ana Martins"}})
 fireEvent.click(screen.getByRole("tab",{name:"Transporte / entrega"}))
 fireEvent.change(screen.getByLabelText("Modalidade de frete"),{target:{value:"FOB"}})
 fireEvent.click(screen.getByRole("button",{name:"Salvar rascunho"}))
 expect(await screen.findByText(/Rascunho salvo na sua conta/)).toBeVisible()
 expect(saved).toMatchObject({itens:[],dados:{fornecedor:"",pagamento:"",frete:"FOB",vendedor_fornecedor:"Ana Martins"}})
 fireEvent.change(screen.getByLabelText("Modalidade de frete"),{target:{value:"CIF"}})
 fireEvent.click(screen.getByRole("tab",{name:"Rascunhos"}))
 const region=screen.getByRole("region",{name:"Rascunhos incompletos"})
 fireEvent.click(await within(region).findByRole("button",{name:"Retomar"}))
 await waitFor(()=>expect(screen.getByText(/Rascunho retomado/)).toBeVisible())
 fireEvent.click(screen.getByRole("tab",{name:"Transporte / entrega"}))
 expect(screen.getByLabelText("Modalidade de frete")).toHaveValue("FOB")
 expect(screen.getByRole("button",{name:"Enviar para revisão do Master"})).toBeDisabled()
})
