import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"
import { ShellLayout } from "./shell-layout"

const { current }=vi.hoisted(()=>({current:{path:"/compras/portal/gerencial"}}))
vi.mock("next/navigation",()=>({usePathname:()=>current.path}))
vi.mock("next/link",()=>({default:({children,...props}:React.ComponentProps<"a">)=><a {...props}>{children}</a>}))
vi.mock("next/image",()=>({default:()=>null}))
vi.mock("@/components/nav/header",()=>({Header:()=>null}))
vi.mock("@/components/nav/sidebar",()=>({Sidebar:()=>null,MobileBackdrop:()=>null}))
vi.mock("@/components/compras/compras-auth",()=>({ComprasSair:()=>null}))
vi.mock("@/components/compras/purchase-loading",()=>({PurchaseLinkStatus:()=>null}))

describe("barra de Compras",()=>{
 it("Master vê Sugestões da gerência ao lado de Necessidade de compras",()=>{
  current.path="/compras/portal/gerencial"
  const markup=renderToStaticMarkup(<ShellLayout purchaseManagement><div>Conteúdo</div></ShellLayout>)
  expect(markup).toContain('href="/compras/solicitacoes-filiais"')
  const needs=markup.indexOf("Necessidade de compras")
  expect(markup.indexOf("Sugestões da gerência")).toBeGreaterThan(needs)
  expect(markup.indexOf("Sugestões da gerência")).toBeLessThan(markup.indexOf("Sugestões de transferências"))
 })
 it("comprador vê a mesma aba e o destaque de página atual",()=>{
  current.path="/compras/solicitacoes-filiais"
  const markup=renderToStaticMarkup(<ShellLayout purchaseOnly><div>Conteúdo</div></ShellLayout>)
  expect(markup).toMatch(/href="\/compras\/solicitacoes-filiais"[^>]*aria-current="page"/)
  expect(markup).toContain("Sugestões da gerência")
  expect(markup).not.toContain('href="/compras/portal/administracao"')
 })
})
