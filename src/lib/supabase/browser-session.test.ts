import { describe, expect, it } from "vitest"
import { browserSessionCookie, browserSessionOptions } from "./browser-session"

describe("sessão Só Sal no navegador", () => {
  it("não aceita o nome usado pelos cookies persistentes antigos", () => {
    expect(browserSessionCookie.name).not.toBe("sb-eclcqhmclfspskawdcaw-auth-token")
  })

  it("não persiste o login nem a renovação depois da sessão", () => {
    expect(browserSessionOptions({ maxAge: 31536000, expires: new Date("2027-01-01"), path: "/", sameSite: "lax", secure: true }))
      .toEqual({ path: "/", sameSite: "lax", secure: true })
  })

  it("preserva a remoção no logout e na limpeza de fragmentos", () => {
    const options = { maxAge: 0, expires: new Date(0), path: "/" }
    expect(browserSessionOptions(options)).toEqual(options)
  })
})
