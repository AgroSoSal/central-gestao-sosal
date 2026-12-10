"use client"

import { useState, type FormEvent } from "react"
import Image from "next/image"
import { ArrowLeft, ArrowRight, CheckCircle2, Eye, EyeOff, KeyRound, LockKeyhole, ShieldCheck, ChartNoAxesCombined, PackageCheck, Sprout, Mail, LoaderCircle } from "lucide-react"
import { createSupabaseBrowserClient } from "@/lib/supabase/client"
import "./corporate-login.css"
const styles = {"field":"sosal-gate-field","label":"sosal-gate-label","primary":"sosal-gate-primary","page":"sosal-gate-page","header":"sosal-gate-header","brand":"sosal-gate-brand","logo":"sosal-gate-logo","security":"sosal-gate-security","statusDot":"sosal-gate-statusDot","center":"sosal-gate-center","workspace":"sosal-gate-workspace","hero":"sosal-gate-hero","aurora":"sosal-gate-aurora","grid":"sosal-gate-grid","terrain":"sosal-gate-terrain","heroContent":"sosal-gate-heroContent","eyebrow":"sosal-gate-eyebrow","visual":"sosal-gate-visual","orbit":"sosal-gate-orbit","orbitInner":"sosal-gate-orbitInner","dashboardCard":"sosal-gate-dashboardCard","cardHead":"sosal-gate-cardHead","cardIcon":"sosal-gate-cardIcon","chart":"sosal-gate-chart","chartLine":"sosal-gate-chartLine","chartLegend":"sosal-gate-chartLegend","floatingCard":"sosal-gate-floatingCard","mascot":"sosal-gate-mascot","heroFooter":"sosal-gate-heroFooter","panel":"sosal-gate-panel","formWrap":"sosal-gate-formWrap","lockIcon":"sosal-gate-lockIcon","title":"sosal-gate-title","subtitle":"sosal-gate-subtitle","form":"sosal-gate-form","emailGroup":"sosal-gate-emailGroup","emailField":"sosal-gate-emailField","emailIcon":"sosal-gate-emailIcon","passwordField":"sosal-gate-passwordField","spinner":"sosal-gate-spinner","invitation":"sosal-gate-invitation","inviteLink":"sosal-gate-inviteLink","note":"sosal-gate-note","footer":"sosal-gate-footer"}

const field=styles.field
const label=styles.label
const primary=styles.primary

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
    if(data.session){window.location.assign("/auth/callback?entrada=1");return}
    setSent(true)
   }else{
    const {error}=await client.auth.signInWithPassword({email:email.trim(),password})
    if(error){setError("Não foi possível entrar. Confira seu e-mail e senha.");return}
    setPassword("");window.location.assign("/auth/callback?entrada=1")
   }
  }catch{setError("Falha de comunicação. Tente novamente.")}finally{setBusy(false)}
 }
 return <main className={styles.page}>
  <header className={styles.header}>
   <div className={styles.brand}><div className={styles.logo}><Image src="/brand/sosal-logo.png" alt="Só Sal" width={60} height={60} priority/></div><div><strong>Só Sal</strong><small>Central de Gestão</small></div></div>
   <span className={styles.security}><span className={styles.statusDot}/><ShieldCheck size={15}/> Ambiente corporativo</span>
  </header>
  <div className={styles.center}>
   <div className={styles.workspace}>
    <section className={styles.hero} aria-label="Central de Gestão Só Sal">
     <div className={styles.aurora} aria-hidden="true"/><div className={styles.grid} aria-hidden="true"/>
     <svg className={styles.terrain} viewBox="0 0 640 280" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
      {Array.from({length:15},(_,i)=><path key={i} d={"M -100 "+(170+i*13)+" C 120 "+(30+i*12)+", 330 "+(290+i*6)+", 740 "+(42+i*19)} fill="none" stroke="#99c9cb" strokeOpacity={.12+i*.007} strokeWidth="1.25"/>)}
     </svg>
     <div className={styles.heroContent}>
      <div className={styles.eyebrow}><Sprout size={16}/> INTELIGÊNCIA PARA O AGRO</div>
      <h1>Decisões que<br/>fazem o agro<br/><span>avançar.</span></h1>
      <p>Da operação à estratégia. Informação conectada para transformar a gestão da Só Sal.</p>
     </div>
     <div className={styles.visual} aria-hidden="true">
      <div className={styles.orbit}/><div className={styles.orbitInner}/>
      <div className={styles.dashboardCard}>
       <div className={styles.cardHead}><div className={styles.cardIcon}><ChartNoAxesCombined size={18}/></div><div><strong>Visão integrada</strong><small>Gestão inteligente</small></div><i/></div>
       <svg viewBox="0 0 230 84" className={styles.chart} fill="none"><defs><linearGradient id="sosal-login-chart" x1="0" y1="0" x2="0" y2="1"><stop stopColor="#e9c15a" stopOpacity=".27"/><stop offset="1" stopColor="#e9c15a" stopOpacity="0"/></linearGradient></defs><path d="M0 68 H230 M0 40 H230 M0 12 H230" stroke="#c6dce9" strokeOpacity=".15" strokeDasharray="3 5"/><path d="M0 70 C25 62 28 75 55 56 S90 60 113 37 S145 47 170 23 S204 26 230 7 V84 H0 Z" fill="url(#sosal-login-chart)"/><path className={styles.chartLine} pathLength="1" d="M0 70 C25 62 28 75 55 56 S90 60 113 37 S145 47 170 23 S204 26 230 7" stroke="#f4cf77" strokeWidth="2.8" strokeLinecap="round"/><circle cx="230" cy="7" r="3" fill="#f4cf77"/></svg>
       <div className={styles.chartLegend}><span>Planejamento</span><span>Desempenho</span></div>
      </div>
      <div className={styles.floatingCard}><div className={styles.cardIcon}><PackageCheck size={19}/></div><div><strong>Operação conectada</strong><small>Compras · Estoque · Comercial</small></div></div>
      <Image src="/brand/sosal-mascot.png" alt="" width={300} height={300} className={styles.mascot}/>
     </div>
     <div className={styles.heroFooter}><span/><strong>A FAMÍLIA DO AGRO</strong><span>Gestão e confiança, lado a lado.</span></div>
    </section>
    <section className={styles.panel} aria-label="Acesso à plataforma">
     <div className={styles.formWrap} key={mode}>
      {activate&&<button type="button" disabled={busy} onClick={()=>switchMode("login")} className="mb-5 inline-flex items-center gap-2 text-xs font-semibold text-[#315d84] hover:underline"><ArrowLeft size={15}/> Voltar ao login</button>}
      <div className={styles.lockIcon}>{activate?<KeyRound size={22}/>:<LockKeyhole size={22}/>}</div>
      <h2 className={styles.title}>{sent?"Confirme seu e-mail":activate?"Ative sua conta":"Bem-vindo de volta."}</h2>
      <p className={styles.subtitle}>{sent?"Enviamos as instruções de confirmação para o e-mail informado. Depois de confirmar, entre com sua senha.":activate?"Utilize o código de ativação fornecido pelo administrador.":"Use suas credenciais para acessar a Central de Gestão."}</p>
      {!configured?<p role="alert" className="mt-6 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">Conexão indisponível. Consulte a administração.</p>:sent?<div className="mt-6"><div className="flex items-center gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800"><CheckCircle2 size={20}/> Verifique também a caixa de spam.</div><button className={primary+" mt-5"} onClick={()=>switchMode("login")}>Voltar ao login <ArrowRight size={17}/></button></div>:<form onSubmit={submit} className={styles.form}>
       <div className={styles.emailGroup}><label htmlFor="corporate-email" className={label}>E-mail corporativo</label><input id="corporate-email" type="email" autoComplete="username" required value={email} onChange={e=>setEmail(e.target.value)} className={field+" "+styles.emailField} placeholder="seuemail@agrososal.com.br"/><Mail size={17} className={styles.emailIcon} aria-hidden="true"/></div>
       {activate&&<div><label htmlFor="activation-code" className={label}>Código de ativação</label><input id="activation-code" name="activation-code" type="text" autoComplete="off" spellCheck={false} required minLength={36} maxLength={36} value={code} onChange={e=>setCode(e.target.value)} className={field} placeholder="Código recebido da administração"/></div>}
       <div><label htmlFor="corporate-password" className={label}>{activate?"Crie sua senha":"Senha"}</label><div className="relative"><input id="corporate-password" type={show?"text":"password"} autoComplete={activate?"new-password":"current-password"} required minLength={activate?12:undefined} value={password} onChange={e=>setPassword(e.target.value)} className={field+" "+styles.passwordField}/><button type="button" aria-label={show?"Ocultar senha":"Mostrar senha"} aria-pressed={show} onClick={()=>setShow(!show)} className="absolute inset-y-0 right-3 flex items-center text-[#64748b] hover:text-[#17314d]">{show?<EyeOff size={18}/>:<Eye size={18}/>}</button></div>{activate&&<p className="mt-1 text-xs text-[#64748b]">Mínimo de 12 caracteres.</p>}</div>
       {activate&&<div><label htmlFor="confirm-password" className={label}>Confirme a senha</label><input id="confirm-password" type="password" autoComplete="new-password" minLength={12} required value={confirm} onChange={e=>setConfirm(e.target.value)} className={field}/></div>}
       {error&&<p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">{error}</p>}
       <button type="submit" className={primary} disabled={busy}>{busy?(activate?"Ativando…":"Entrando…"):(activate?"Ativar conta":"Entrar")} {busy?<LoaderCircle className={styles.spinner} size={18}/>:<ArrowRight size={18}/>}</button>
      </form>}
      {!activate&&configured&&<div className={styles.invitation}><span>Primeiro acesso?</span><button type="button" disabled={busy} onClick={()=>switchMode("activate")} className={styles.inviteLink}>Ativar minha conta</button></div>}
      <div className={styles.note}><ShieldCheck size={16} className="mt-0.5 shrink-0 text-[#287353]"/><span>Acesso restrito a funcionários autorizados. Cargo e permissões definidos pela administração.</span></div>
     </div>
    </section>
   </div>
  </div>
  <footer className={styles.footer}><span>© Só Sal · Produtos Agropecuários</span><span>Central de Gestão · Ambiente corporativo</span></footer>
 </main>
}
