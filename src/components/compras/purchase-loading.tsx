"use client"
import {createContext,useContext,useTransition,type ComponentProps, type ReactNode} from "react"
import {useRouter} from "next/navigation"
import {useLinkStatus} from "next/link"
import {LoaderCircle,RefreshCw} from "lucide-react"

const PurchaseTransition = createContext<(work: () => void) => void>(work=>work())
export const usePurchaseTransition=()=>useContext(PurchaseTransition)

export function PurchaseLoadingProvider({children}:{children:ReactNode}){
 const [pending,start]=useTransition()
 return <PurchaseTransition.Provider value={start}>
  {children}
  {pending&&<div role="status" className="pointer-events-none fixed inset-x-3 bottom-4 z-50 mx-auto flex w-fit items-center gap-2 rounded-full border bg-background px-4 py-2 text-sm font-semibold text-foreground shadow-lg">
   <LoaderCircle className="size-4 text-primary motion-safe:animate-spin" aria-hidden/>Carregando em Compras…
  </div>}
 </PurchaseTransition.Provider>
}

export function PurchaseLinkStatus(){
 const {pending}=useLinkStatus()
 return pending?<span role="status" className="absolute right-1 top-1 rounded-full bg-background p-1 text-primary"><LoaderCircle className="size-4 motion-safe:animate-spin" aria-hidden/><span className="sr-only">Abrindo página…</span></span>:null
}

type QueryProps=Omit<ComponentProps<"form">,"action"|"method"|"onSubmit"> & {action:string;scroll?:boolean}
export function PurchaseQueryForm({action,scroll=true,...props}:QueryProps){
 const router=useRouter(),run=usePurchaseTransition()
 return <form {...props} action={action} method="get" onSubmit={e=>{
  if(e.defaultPrevented||e.currentTarget.target&&e.currentTarget.target!=="_self")return
  const url=new URL(action,location.href)
  if(url.origin!==location.origin||!url.pathname.startsWith("/compras/"))return
  const submitter=(e.nativeEvent as SubmitEvent).submitter
  if(submitter?.hasAttribute("formaction")||submitter?.hasAttribute("formtarget")||submitter?.hasAttribute("formmethod"))return
  const data=new FormData(e.currentTarget,submitter)
  const params=new URLSearchParams()
  data.forEach((value,name)=>{params.append(name,typeof value==="string"?value:value.name)})
  url.search=params.toString()
  e.preventDefault()
  run(()=>{
   if(url.pathname+url.search+url.hash===location.pathname+location.search+location.hash)router.refresh()
   else router.push(url.pathname+url.search+url.hash,{scroll})
  })
 }}/>
}

export function PurchaseRefreshButton({className,label="Atualizar",title,compact=false}:{className?:string;label?:string;title?:string;compact?:boolean}){
 const router=useRouter(),run=usePurchaseTransition()
 const [pending,start]=useTransition()
 return <button type="button" className={className} title={title??label} aria-label={compact?label:undefined} disabled={pending} onClick={()=>run(()=>start(()=>router.refresh()))}>
  <RefreshCw className={`inline size-4 ${pending?"motion-safe:animate-spin":""}`} aria-hidden/> {compact?null:pending?"Atualizando…":label}
 </button>
}
