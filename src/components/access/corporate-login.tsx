"use client"

import { useState, type FormEvent } from "react"
import Image from "next/image"
import { ArrowLeft, ArrowRight, CheckCircle2, Eye, EyeOff, KeyRound, LockKeyhole, ShieldCheck } from "lucide-react"
import { createSupabaseBrowserClient } from "@/lib/supabase/client"

const field="w-full rounded-xl border border-[#cbd5e1] bg-white px-3.5 py-3 text-sm text-[#17314d] outline-none transition focus:border-[#215688] focus:ring-4 focus:ring-[#215688]/10 placeholder:text-[#94a3b8]"
const label="mb-1.5 block text-sm font-semibold text-[#253c55]"
const primary="flex w-full items-center justify-center gap-2 rounded-xl bg-[#123b63] px-4 py-3.5 text-sm font-semibold text-white transition hover:bg-[#0b2b4c] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#215688] disabled:opacity-60"

export function CorporateLogin({configured}:{configured:boolean}){
 const [mode,setMode]=useState<"login"|"activate">("login")
 const [email,setEmail]=useState(""),[password,setPassword]=useState(""),[confirm,setConfirm]=useState(""),[code,setCode]=useState("")
 const [show,setShow]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState(""),[sent,setSent]=useState(false)
 const activate=mode==="activate"
 function switchMode(next:"login"|"activate"){setMode(next);setPassword("");setConfirm("");setCode("");setShow(false);setError("");setSent(false)}
 async function submit(event:FormEvent<HTMLFormElement>){
  event.preventDefault();if(busy||!configured)return
  setError("");setBusy(true)
  try {
   const client=createSupabaseBrowserClient()
   if(!client){setError("Conexão indisponível. Consulte a administração.");return}
   if(activate){
    if(password!==confirm){setError("As senhas precisam ser iguais.");return}
    const {data,error}=await client.auth.signUp({email:email.trim(),password,options:{emailRedirectTo:window.location.origin+"/auth/callback",data:{erp_activation_code:code.trim()}}})
    if(error){setError("Não foi possível ativar. Confira o e-mail e o código autorizado.");return}
    setPassword("");setConfirm("");setCode("")
    if(data.session){window.location.assign("/metas-remuneracao");return}
    setSent(true)
   }else{
    const {error}=await client.auth.signInWithPassword({email:email.trim(),password})
    if(error){setError("Não foi possível entrar. Confira seu e-mail e senha.");return}
    setPassword("");window.location.assign("/")
   }
  }catch{setError("Falha de comunicação. Tente novamente.")}finally{setBusy(false)}
 }
 return <main className="flex min-h-[100svh] flex-col bg-[#f3f6fa] text-[#17314d]">
  <header className="mx-auto flex w-full max-w-[1160px] items-center justify-between gap-3 px-5 py-5 sm:px-8 sm:py-7">
   <div className="flex items-center gap-3"><Image src="/brand/sosal-logo.png" alt="Só Sal" width={54} height={54} priority className="h-[54px] w-[54px] object-contain"/><div><p className="text-sm font-bold tracking-tight">Só Sal</p><p className="text-[10px] font-semibold uppercase tracking-[.19em] text-[#64748b]">Central de Gestão</p></div></div>
   <span className="flex items-center gap-1.5 text-xs font-medium text-[#52677e]"><ShieldCheck size={16} className="text-[#287353]"/> <span className="hidden sm:inline">Acesso corporativo</span><span className="sm:hidden">Seguro</span></span>
  </header>
  <div className="mx-auto flex w-full max-w-[1160px] flex-1 items-center px-4 pb-6 sm:px-8">
   <div className="grid w-full overflow-hidden rounded-[24px] border border-[#dce4ec] bg-white shadow-[0_16px_55px_-30px_rgba(27,56,86,.23)] lg:grid-cols-[1fr_1fr]">
    <section className="relative hidden min-h-[510px] flex-col justify-between overflow-hidden bg-[#123653] p-10 text-white lg:flex xl:p-14" style={{background:"linear-gradient(145deg,#102d48,#174b70)",color:"#fff"}}>
     <div aria-hidden="true" className="pointer-events-none absolute -right-36 -top-32 h-96 w-96 rounded-full border border-white/10"/><div aria-hidden="true" className="pointer-events-none absolute -right-28 -top-24 h-80 w-80 rounded-full border border-white/10"/>
     <div className="relative"><div className="mb-7 h-1 w-12 rounded-full bg-[#e6b52d]"/><p className="text-xs font-semibold uppercase tracking-[.22em]" style={{color:"#c1d5e7"}}>Inteligência para o agro</p><h1 className="mt-4 max-w-md text-[clamp(2rem,3.8vw,3.45rem)] font-semibold leading-[1.13] tracking-[-.045em]" style={{color:"#fff"}}>Gestão conectada.<br/>Decisões melhores.</h1><p className="mt-5 max-w-sm text-sm leading-7" style={{color:"#d5e2ef"}}>Uma plataforma para acompanhar a operação, os resultados e o desempenho da Só Sal.</p></div>
     <div className="relative mt-8 flex items-end justify-between gap-4"><div><p className="text-[10px] font-semibold uppercase tracking-[.2em]" style={{color:"#c1d5e7"}}>A família do agro</p><p className="mt-2 text-sm" style={{color:"#e5edf5"}}>Informação no lugar certo.</p></div><Image src="/brand/sosal-mascot.png" alt="" width={128} height={128} className="h-28 w-28 object-contain xl:h-32 xl:w-32"/></div>
    </section>
    <section className="flex min-w-0 items-center justify-center px-6 py-8 sm:px-10 lg:px-12 lg:py-8" aria-label="Acesso à plataforma">
     <div className="w-full max-w-[410px]">
      {activate&&<button type="button" disabled={busy} onClick={()=>switchMode("login")} className="mb-5 inline-flex items-center gap-2 text-xs font-semibold text-[#315d84] hover:underline"><ArrowLeft size={15}/> Voltar ao login</button>}
      <div className="mb-5 flex size-11 items-center justify-center rounded-xl bg-[#edf3fa] text-[#164a77]">{activate?<KeyRound size={22}/>:<LockKeyhole size={22}/>}</div>
      <h2 className="text-[27px] font-bold leading-tight tracking-[-.035em] text-[#17314d]">{sent?"Confirme seu e-mail":activate?"Ative sua conta":"Entre na sua conta"}</h2>
      <p className="mt-2 text-sm leading-6 text-[#64748b]">{sent?"Enviamos as instruções de confirmação para o e-mail informado. Depois de confirmar, entre com sua senha.":activate?"Utilize o código de ativação fornecido pelo administrador.":"Use suas credenciais para acessar a Central de Gestão."}</p>
      {!configured?<p role="alert" className="mt-6 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">Conexão indisponível. Consulte a administração.</p>:sent?<div className="mt-6"><div className="flex items-center gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800"><CheckCircle2 size={20}/> Verifique também a caixa de spam.</div><button className={primary+" mt-5"} onClick={()=>switchMode("login")}>Voltar ao login <ArrowRight size={17}/></button></div>:<form onSubmit={submit} className="mt-6 space-y-4">
       <div><label htmlFor="corporate-email" className={label}>E-mail corporativo</label><input id="corporate-email" type="email" autoComplete="username" required value={email} onChange={e=>setEmail(e.target.value)} className={field} placeholder="seuemail@agrososal.com.br"/></div>
       {activate&&<div><label htmlFor="activation-code" className={label}>Código de ativação</label><input id="activation-code" name="activation-code" type="text" autoComplete="off" spellCheck={false} required minLength={36} maxLength={36} value={code} onChange={e=>setCode(e.target.value)} className={field} placeholder="Código recebido da administração"/></div>}
       <div><label htmlFor="corporate-password" className={label}>{activate?"Crie sua senha":"Senha"}</label><div className="relative"><input id="corporate-password" type={show?"text":"password"} autoComplete={activate?"new-password":"current-password"} required minLength={activate?12:undefined} value={password} onChange={e=>setPassword(e.target.value)} className={field+" pr-12"}/><button type="button" aria-label={show?"Ocultar senha":"Mostrar senha"} aria-pressed={show} onClick={()=>setShow(!show)} className="absolute inset-y-0 right-3 flex items-center text-[#64748b] hover:text-[#17314d]">{show?<EyeOff size={18}/>:<Eye size={18}/>}</button></div>{activate&&<p className="mt-1 text-xs text-[#64748b]">Mínimo de 12 caracteres.</p>}</div>
       {activate&&<div><label htmlFor="confirm-password" className={label}>Confirme a senha</label><input id="confirm-password" type="password" autoComplete="new-password" minLength={12} required value={confirm} onChange={e=>setConfirm(e.target.value)} className={field}/></div>}
       {error&&<p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">{error}</p>}
       <button type="submit" className={primary} disabled={busy}>{busy?(activate?"Ativando…":"Entrando…"):(activate?"Ativar conta":"Entrar")} {!busy&&<ArrowRight size={17}/>}</button>
      </form>}
      {!activate&&configured&&<div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-[#e2e8f0] pt-4"><span className="text-xs text-[#64748b]">Recebeu um convite?</span><button type="button" disabled={busy} onClick={()=>switchMode("activate")} className="text-sm font-semibold text-[#174c79] hover:underline focus-visible:outline-2 focus-visible:outline-offset-4">Ativar minha conta</button></div>}
      <div className="mt-5 flex items-start gap-2 text-[11px] leading-5 text-[#64748b]"><ShieldCheck size={16} className="mt-0.5 shrink-0 text-[#287353]"/><span>Acesso restrito a funcionários autorizados. Cargo e permissões definidos pela administração.</span></div>
     </div>
    </section>
   </div>
  </div>
  <footer className="mx-auto flex w-full max-w-[1160px] flex-wrap items-center justify-between gap-2 px-5 pb-5 text-[11px] text-[#64748b] sm:px-8"><span>© Só Sal · Produtos Agropecuários</span><span>Central de Gestão · Ambiente corporativo</span></footer>
 </main>
}
