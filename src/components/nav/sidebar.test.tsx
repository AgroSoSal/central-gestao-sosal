import { cleanup, render, screen } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"
import { Sidebar } from "./sidebar"

vi.mock("next/navigation", () => ({ usePathname: () => "/" }))
afterEach(cleanup)

describe("Navegação da Só Sal", () => {
  it("exibe a marca oficial no menu persistente", () => {
    render(<Sidebar />)
    expect(screen.getByRole("img", { name: /só sal gestão/i })).toBeVisible()
  })
  it("mantém só Início e o acesso direto a Compras mesmo no Master",()=>{
   render(<Sidebar allowUserAdmin/>)
   expect(screen.getAllByRole("link").map(l=>l.getAttribute("href"))).toEqual(["/","/","/compras/portal/comprador"])
   expect(screen.getByRole("link",{name:/^Compras/})).toBeVisible()
   for(const label of ["Financeiro","Comercial","Planejamento e Gestão","Administração","Operações e Suprimentos"])
    expect(screen.queryByText(label,{exact:true})).not.toBeInTheDocument()
  })

})
