import {cleanup,render,screen} from "@testing-library/react"
import {afterEach,describe,expect,it,vi} from "vitest"

const state = vi.hoisted(()=>({ denied:false, manager:false, hasActiveOrder:false }))
vi.mock("@/components/compras/saved-order-decision",()=>({SavedOrderDecision:()=> <p>Verbas simuladas por linha</p>}))
vi.mock("next/server",()=>({connection:async()=>undefined}))
vi.mock("@/lib/supabase/server",()=>({
  createSupabaseServerClient:async()=>({
    auth:{getUser:async()=>({data:{user:{email:"master@sosal.com.br",app_metadata:{compras_role:state.manager?"gerencial":"comprador"}}},error:null})},
    rpc:async(name:string)=>name==="erp_acesso_estado"?{data:{master:true,admin_usuarios:false},error:null}:
      name==="fn_gestao_pedido_interno_detalhar"&&state.hasActiveOrder?{data:[{id:8,competencia:"2027-01-01",total:195.75,ativo:true,registrado_em:"2026-11-24T16:00:00+00:00"}],error:null}:name!=="fn_compras_cotacao_rascunho_detalhar_238"?{error:null,data:name==="fn_gestao_pedido_financeiro_status"?{reserva:null,caixa:false,projecao:false,limite:false}:[]}:({
      error:state.denied?{code:"42501"}:null,
      data:{
        source:"COTACAO_RASCUNHO_238",id:42,filial:"BDS",total:195.75,
        status:"RASCUNHO",tipo_pedido:"Mercadoria",
        criado_em:"2026-11-24T16:00:00+00:00",observacao:"Somente teste",
        estado_operacional:"RASCUNHO_NAO_AUTORIZADO",authorizesPurchases:false,
        itens:[{produto_codigo:"100101",descricao:"Produto de teste",quantidade:10,
          custo_unitario:20.50,desconto_percentual:4.5,
          fornecedor:"Fornecedor teste",frete:"CIF",condicao_pagamento:"30/60"}],
      },
    }),
  }),
}))
afterEach(()=>{cleanup();state.denied=false;state.manager=false;state.hasActiveOrder=false})

describe("detalhamento da cotação salva 2.3.8",()=>{
  it("mostra a cotação preservada sem confundir com pedido aprovado",async()=>{
    const {QuoteContent}=await import("./page")
    render(await QuoteContent({params:Promise.resolve({id:"42"})}))
    expect(screen.getByRole("heading",{name:"Cotação registrada #42"})).toBeInTheDocument()
    expect(screen.getByRole("table")).toHaveTextContent("100101")
    expect(screen.getByRole("table")).toHaveTextContent("Fornecedor teste")
    expect(screen.getByRole("table")).toHaveTextContent("30/60")
    expect(screen.getByText("R$ 195,75")).toBeInTheDocument()
    expect(screen.getByText(/não representa pedido enviado ou aprovado/)).toBeInTheDocument()
    expect(screen.getByRole("heading",{name:/Compromissos financeiros/})).toBeInTheDocument()
    expect(screen.queryByRole("button",{name:/Aprovar e reservar verba/})).not.toBeInTheDocument()
  })
  it("preserva a cotação para o comprador sem renderizar a verba simulada",async()=>{
    state.hasActiveOrder=true
    const {QuoteContent}=await import("./page")
    render(await QuoteContent({params:Promise.resolve({id:"42"})}))
    expect(screen.getByRole("heading",{name:"Cotação registrada #42"})).toBeInTheDocument()
    expect(screen.queryByText("Verbas simuladas por linha")).not.toBeInTheDocument()
  })
  it("mostra a simulação detalhada ao perfil gerencial confirmado",async()=>{
    state.hasActiveOrder=true
    state.manager=true
    const {QuoteContent}=await import("./page")
    render(await QuoteContent({params:Promise.resolve({id:"42"})}))
    expect(screen.getByText("Verbas simuladas por linha")).toBeInTheDocument()
  })
  it("nega acesso e não vaza itens se a RPC retornar erro",async()=>{
    state.denied=true
    const {QuoteContent}=await import("./page")
    render(await QuoteContent({params:Promise.resolve({id:"42"})}))
    expect(screen.getByRole("alert")).toHaveTextContent(/Acesso restrito ao Master ativo/)
    expect(screen.queryByRole("table")).not.toBeInTheDocument()
  })
  it("recusa ID inválido sem consultar rascunhos",async()=>{
    const {QuoteContent}=await import("./page")
    render(await QuoteContent({params:Promise.resolve({id:"../42"})}))
    expect(screen.getByRole("alert")).toHaveTextContent(/Número da cotação inválido/)
    expect(screen.queryByRole("table")).not.toBeInTheDocument()
  })
})
