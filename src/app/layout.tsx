import type { Metadata } from "next"
import { Geist, Geist_Mono } from "next/font/google"
import "./globals.css"
import { ShellLayout } from "@/components/layout/shell-layout"
import { Suspense } from "react"
import { connection } from "next/server"
import { createSupabaseServerClient } from "@/lib/supabase/server"
import { ComprasLogin } from "@/components/compras/compras-auth"

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
})

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
})

export const metadata: Metadata = {
  title: "Central de Gestão Só Sal",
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
      className={`${geistSans.variable} ${geistMono.variable} dark h-full antialiased`}
    >
      <body className="min-h-full flex flex-col antialiased">
        <Suspense fallback={<main className="grid min-h-screen place-items-center text-sm text-slate-300" role="status">Verificando sessão…</main>}><AuthenticatedWorkspace>{children}</AuthenticatedWorkspace></Suspense>
      </body>
    </html>
  )
}

async function AuthenticatedWorkspace({ children }: { children: React.ReactNode }) {
  await connection()
  const supabase = await createSupabaseServerClient()
  if (!supabase) return <main className="min-h-screen px-4 py-4"><ComprasLogin configured={false} direct /></main>
  const { data: { user }, error } = await supabase.auth.getUser()
  if (error || !user) return <main className="min-h-screen px-4 py-4"><ComprasLogin configured direct /></main>
  return <ShellLayout>{children}</ShellLayout>
}
