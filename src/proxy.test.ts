import type { CookieOptions } from "@supabase/ssr"
import { NextRequest } from "next/server"
import { afterEach, describe, expect, it, vi } from "vitest"
import { proxy } from "./proxy"

const { createServerClient } = vi.hoisted(() => ({ createServerClient: vi.fn() }))
vi.mock("@supabase/ssr", () => ({ createServerClient }))

type Config = {
  cookieOptions: { name: string }
  cookies: { setAll: (cookies: { name: string; value: string; options: CookieOptions }[], headers: Record<string, string>) => void }
}

describe("renovação de sessão da Central", () => {
  afterEach(() => vi.unstubAllEnvs())

  it.each([true, false])("renova sem persistir sessão e sem permitir cache (Master: %s)", async master => {
    vi.stubEnv("NEXT_PUBLIC_SOSAL_SUPABASE_URL", "https://eclcqhmclfspskawdcaw.supabase.co")
    vi.stubEnv("NEXT_PUBLIC_SOSAL_SUPABASE_PUBLISHABLE_KEY", "fixture-only")
    createServerClient.mockImplementation((_url, _key, { cookieOptions, cookies }: Config) => ({
      auth: {
        async getUser() {
          cookies.setAll([
            { name: cookieOptions.name, value: "fixture-session", options: { path: "/", maxAge: 31536000, sameSite: "lax" } },
            { name: cookieOptions.name + ".1", value: "", options: { path: "/", maxAge: 0 } },
          ], { "Cache-Control": "private, no-store" })
          return { data: { user: { id: "fixture-user" } } }
        },
      },
      rpc: async () => ({ data: { master }, error: null }),
    }))
    const response = await proxy(new NextRequest("https://central.example.invalid/compras/portal/gerencial"))
    expect(response.status).toBe(master ? 200 : 307)
    expect(response.headers.get("Cache-Control")).toBe("private, no-store")
    const session = response.cookies.get("sosal-browser-auth-v1")
    expect(session?.value).toBe("fixture-session")
    expect(session?.expires).toBeUndefined()
    expect(session?.maxAge).toBeUndefined()
    expect(response.cookies.get("sosal-browser-auth-v1.1")?.maxAge).toBe(0)
  })
})

describe("isolamento do comprador na navegação", () => {
  afterEach(() => vi.unstubAllEnvs())

  it.each([
    ["/compras/portal/comprador",200],
    ["/compras/comprador/pedidos/8",307],
    ["/compras/novo-pedido",200],
    ["/compras/comprador/transferencias",200],
    ["/compras/comprador/necessidades",200],
    ["/compras/comprador/pedidos",200],
    ["/compras/comprador/entregas",200],
    ["/compras/portal/gerencial",307],
    ["/compras/otb",307],
    ["/metas-remuneracao/acessos",307],
    ["/estoque",307],
    ["/api/dados-financeiros",403],
  ])("limita a conta de Compras em %s", async (path, status) => {
    vi.stubEnv("NEXT_PUBLIC_SOSAL_SUPABASE_URL", "https://eclcqhmclfspskawdcaw.supabase.co")
    vi.stubEnv("NEXT_PUBLIC_SOSAL_SUPABASE_PUBLISHABLE_KEY", "fixture-only")
    createServerClient.mockReturnValue({
      auth: { getUser:async()=>({data:{user:{id:"buyer-fixture"}}}) },
      rpc: async()=>({data:{master:false,compras_piloto_ativo:true,cadastro_compras_disponivel:true},error:null}),
    })
    const response=await proxy(new NextRequest("https://central.example.invalid"+path))
    expect(response.status).toBe(status)
    if(status===307)expect(response.headers.get("location")).toBe("https://central.example.invalid/compras/portal/comprador")
  })
})
