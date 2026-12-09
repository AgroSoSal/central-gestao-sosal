import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"
import { userCanManagePurchases } from "@/domains/compras/server/purchase-financial-access"
import { ShellLayout } from "@/components/layout/shell-layout"
import { NovoPedidoHeader } from "./novo-pedido-header"

const { pathname, push } = vi.hoisted(() => ({ pathname: vi.fn(), push: vi.fn() }))
vi.mock("next/navigation", () => ({
  usePathname: pathname,
  useRouter: () => ({ push }),
}))
vi.mock("@/components/compras/compras-auth", () => ({ ComprasSair: () => null }))
vi.mock("@/components/nav/sidebar", () => ({ Sidebar: () => null, MobileBackdrop: () => null }))
vi.mock("@/components/nav/header", () => ({ Header: () => null }))

afterEach(() => { cleanup(); vi.clearAllMocks() })

describe("cabeçalho do Novo Pedido", () => {
  it("mostra a filial atual sem expansão e só troca quando o comprador confirma", () => {
    render(<NovoPedidoHeader branch="REDE" branches={[
      { code: "REDE", name: "Rede consolidada" },
      { code: "CG", name: "Campo Grande" },
    ]} />)
    expect(screen.getByRole("heading", { name: "Novo pedido de compra" })).toBeVisible()
    const select = screen.getByRole("combobox", { name: "Filial do pedido" })
    expect(select).toBeVisible()
    expect(select).toHaveValue("REDE")
    const apply = screen.getByRole("button", { name: "Aplicar filial" })
    expect(apply).toBeDisabled()
    expect(screen.getByText(/Salve um rascunho/)).toBeVisible()
    fireEvent.change(select, { target: { value: "CG" } })
    expect(push).not.toHaveBeenCalled()
    expect(apply).toBeEnabled()
    fireEvent.click(apply)
    expect(push).toHaveBeenCalledWith("/compras/novo-pedido?filial=CG", { scroll: true })
  })

  it("não fixa o menu à frente do conteúdo no Novo Pedido", () => {
    pathname.mockReturnValue("/compras/novo-pedido")
    render(<ShellLayout showBuyerShell><h1>Novo pedido de compra</h1></ShellLayout>)
    expect(screen.getByRole("banner")).not.toHaveClass("sticky")
    expect(screen.getByRole("navigation", { name: "Comandos do comprador" })).toBeVisible()
  })

  it("mantém o layout administrativo para o Master mesmo nas rotas operacionais", () => {
    pathname.mockReturnValue("/compras/novo-pedido")
    render(<ShellLayout allowUserAdmin showBuyerShell={false}><h1>Novo pedido de compra</h1></ShellLayout>)
    expect(screen.queryByRole("navigation", { name: "Comandos do comprador" })).not.toBeInTheDocument()
    expect(screen.getByRole("heading", { name: "Novo pedido de compra" })).toBeVisible()
  })
  it("separa o Master titular e o gerencial do Master operacional", () => {
    const basic = {app_metadata:{compras_role:"comprador"}}
    const management = {app_metadata:{compras_role:"gerencial"}}
    expect(userCanManagePurchases(basic,{master:true,admin_usuarios:true})).toBe(true)
    expect(userCanManagePurchases(management,{master:true,admin_usuarios:false})).toBe(true)
    expect(userCanManagePurchases(basic,{master:true,admin_usuarios:false})).toBe(false)
    expect(userCanManagePurchases(management,{master:false,admin_usuarios:true})).toBe(false)
  })

  it("preserva a navegação fixa nas consultas", () => {
    pathname.mockReturnValue("/compras/comprador/necessidades")
    render(<ShellLayout showBuyerShell>Consulta</ShellLayout>)
    expect(screen.getByRole("banner")).toHaveClass("sticky")
  })
})
