import { BRANCH_REQUESTS_PATH } from "@/domains/compras/domain/branch-requests"
import type { Metadata } from "next"
import { Geist, Geist_Mono } from "next/font/google"
import "./globals.css"
import { ShellLayout } from "@/components/layout/shell-layout"
import { userCanManagePurchases } from "@/domains/compras/server/purchase-financial-access"
import { isPilotBuyer } from "@/domains/compras/domain/buyer-onboarding"
import { Suspense } from "react"
import { connection } from "next/server"
import { createSupabaseServerClient } from "@/lib/supabase/server"
import { ComprasSair } from "@/components/compras/compras-auth"
import { CorporateLogin } from "@/components/access/corporate-login"
import { RequestAccess, type AccessState } from "@/components/access/access-control"
import Link from "next/link"
import {canInviteOperationalUsers,OPERATIONAL_USER_ENROLLMENT_PATH} from "@/domains/shared/operational-user-enrollment"
const cargoLabels={gerente_filial:"Gerente de filial",gerente_linha:"Gerente de linha",vendedor:"Vendedor",outro:"Outro cargo",diretoria:"Diretoria"}

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
})

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
})

export const metadata: Metadata = {
  title: "Só Sal Gestão",
  description: "Plataforma empresarial modular de gestão",
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html
      lang="pt-BR"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col antialiased">
        <Suspense fallback={<main className="grid min-h-screen place-items-center text-sm" role="status">Verificando sessão…</main>}><AuthenticatedWorkspace>{children}</AuthenticatedWorkspace></Suspense>
      </body>
    </html>
  )
}

async function AuthenticatedWorkspace({ children }: { children: React.ReactNode }) {
  await connection()
  const supabase = await createSupabaseServerClient()
  if (!supabase) return <CorporateLogin configured={false}/>
  const { data: { user }, error } = await supabase.auth.getUser()
  if (error || !user) return <CorporateLogin configured/>
  const {data:raw,error:accessError}=await supabase.rpc("erp_acesso_estado")
  if(accessError||!raw)return <main className="mx-auto max-w-xl p-8"><h1 className="text-xl font-bold">Acesso não liberado</h1><p className="my-4 text-sm">Confirme seu e-mail ou consulte o administrador. Não foi possível validar sua autorização.</p><ComprasSair/></main>
  const state=raw as AccessState
  const canInvite=canInviteOperationalUsers(raw)
  if(state.master)return <ShellLayout purchaseReview allowOperationalEnrollment={canInvite} allowUserAdmin={state.admin_usuarios===true} purchaseManagement={userCanManagePurchases(user,state)}>{children}</ShellLayout>
  if(isPilotBuyer(raw))return <ShellLayout purchaseOnly>{children}</ShellLayout>
 const scope=state.solicitacao
  if(scope?.status!=="aprovado"||(!state.catalogo.diretoria&&!state.catalogo.lojas.length&&!state.catalogo.linhas.length))return <RequestAccess state={state}/>
  return <div className="min-h-screen bg-slate-50 text-slate-900"><header className="flex flex-wrap items-center justify-between gap-3 border-b bg-white px-4 py-4 sm:px-8"><div><Link href="/metas-remuneracao" className="text-lg font-bold">Só Sal · Metas e remuneração</Link><p className="text-sm text-slate-600">{cargoLabels[scope.cargo_aprovado??scope.cargo]}{scope.loja_aprovada?" · "+scope.loja_aprovada:""}{scope.linha_aprovada?" · "+(state.catalogo.linhas.find(x=>x.chave===String(scope.linha_aprovada))?.nome??"Linha autorizada"):""}</p></div><div className="flex flex-wrap items-center gap-3">{canInvite&&<Link href={OPERATIONAL_USER_ENROLLMENT_PATH} className="rounded-lg border px-3 py-2 text-sm font-semibold">Cadastrar usuário</Link>}{scope.cargo_aprovado==="gerente_filial"&&<Link href={BRANCH_REQUESTS_PATH} className="rounded-lg border px-3 py-2 text-sm font-semibold">Solicitar produtos</Link>}<ComprasSair/></div></header><main className="mx-auto max-w-7xl px-4 py-6 sm:px-8">{children}</main></div>
}
