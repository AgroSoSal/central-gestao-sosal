import { NextResponse, type NextRequest } from "next/server"
import { createSupabaseServerClient } from "@/lib/supabase/server"
import { PURCHASE_ENTRY } from "@/domains/compras/domain/purchase-portals"

export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get("code")
  const destination = (path: string) => {
    const response = NextResponse.redirect(new URL(path, request.url))
    response.headers.set("Cache-Control", "private, no-store")
    return response
  }
  const client = await createSupabaseServerClient()
  if (!client) return destination("/")
  if (code) {
    const exchange = await client.auth.exchangeCodeForSession(code)
    if (exchange.error) return destination("/")
  } else if (request.nextUrl.searchParams.get("entrada") !== "1") {
    return destination("/")
  }
  const { data, error } = await client.rpc("compras_concluir_primeiro_login")
  if (!error && data === true) return destination(PURCHASE_ENTRY)
  return destination(code ? "/metas-remuneracao" : "/")
}
