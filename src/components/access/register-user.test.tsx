import { cleanup, render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { RegisterUser } from "./register-user"

const { rpc, refresh } = vi.hoisted(() => ({ rpc:vi.fn(),refresh:vi.fn() }))
vi.mock("next/navigation", () => ({useRouter:()=>({refresh})}))
vi.mock("@/lib/supabase/client", () => ({createSupabaseBrowserClient:()=>({rpc})}))

function form(enabled=false) {
  return render(<RegisterUser checkedAt={0} lojas={[]} linhas={[]} registrations={[]} comprasDisponivel={enabled}/>)
}
describe("convite da equipe de Compras",()=>{
  beforeEach(()=>vi.clearAllMocks())
  afterEach(cleanup)
  it("preserva o cadastro atual até a liberação do banco",()=>{
    form()
    expect(screen.queryByLabelText("Área")).not.toBeInTheDocument()
    expect(screen.getByLabelText("Cargo")).toBeInTheDocument()
  })
  it("seleciona Compras, não exige filial e chama o cadastro dedicado",async ()=>{
    rpc.mockResolvedValue({data:{email:"pessoa@agrososal.com.br",codigo:"codigo-de-teste",expira_em:"2027-01-01"},error:null})
    form(true)
    const u=userEvent.setup()
    await u.selectOptions(screen.getByLabelText("Área"),"compras")
    expect(screen.queryByLabelText("Cargo")).not.toBeInTheDocument()
    expect(screen.queryByLabelText("Filial")).not.toBeInTheDocument()
    await u.type(screen.getByLabelText("Nome completo"),"Pessoa Teste")
    await u.type(screen.getByLabelText("E-mail"),"pessoa@agrososal.com.br")
    await u.click(screen.getByRole("button",{name:"Cadastrar e gerar código de ativação"}))
    await waitFor(()=>expect(rpc).toHaveBeenCalledWith("compras_convidar_com_filiais",{p_email:"pessoa@agrososal.com.br",p_nome:"Pessoa Teste",p_filiais:["BDS","CG","RIO","CX","PG","AN"]}))
  })
  it("bloqueia e-mail pessoal no cadastro de Compras",async ()=>{
    form(true)
    const u=userEvent.setup()
    await u.selectOptions(screen.getByLabelText("Área"),"compras")
    await u.type(screen.getByLabelText("Nome completo"),"Pessoa Teste")
    await u.type(screen.getByLabelText("E-mail"),"pessoa@example.org")
    await u.click(screen.getByRole("button",{name:"Cadastrar e gerar código de ativação"}))
    expect(screen.getByRole("status")).toHaveTextContent("e-mail corporativo")
    expect(rpc).not.toHaveBeenCalled()
  })
})
