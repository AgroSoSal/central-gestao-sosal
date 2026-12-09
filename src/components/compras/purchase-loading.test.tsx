import {act,cleanup,fireEvent,render,screen} from "@testing-library/react"
import {Suspense,useState} from "react"
import {afterEach,describe,expect,it,vi} from "vitest"
import {PurchaseLoadingProvider,PurchaseQueryForm,usePurchaseTransition} from "./purchase-loading"
import {PurchasePageLoading} from "./purchase-page-loading"

afterEach(cleanup)
const push = vi.hoisted(() => vi.fn())
vi.mock("next/navigation",()=>({useRouter:()=>({push}),usePathname:()=>"/compras/dashboard"}))

describe("indicadores de Compras",()=>{
 it("mostra o estado acessível e o texto da tela",()=>{
  render(<PurchasePageLoading label="Consultando necessidade de compras…"/>)
  expect(screen.getByRole("status")).toHaveTextContent("Consultando necessidade de compras…")
 })
 it("mantém o indicador até a transição realmente terminar",async()=>{
  let ready=false
  let finish!:()=>void
  const gate=new Promise<void>(r=>{finish=r})
  function PendingQuery(){
   const run=usePurchaseTransition()
   const [loading,setLoading]=useState(false)
   if(loading&&!ready)throw gate
   return <button onClick={()=>run(()=>setLoading(true))}>Consultar</button>
  }
  render(<PurchaseLoadingProvider><Suspense fallback={<p>Aguarde</p>}><PendingQuery/></Suspense></PurchaseLoadingProvider>)
  fireEvent.click(screen.getByRole("button",{name:"Consultar"}))
  expect(screen.getByRole("status")).toHaveTextContent("Carregando em Compras…")
  await act(async()=>{ready=true;finish();await gate})
  expect(screen.queryByRole("status")).not.toBeInTheDocument()
 })
 it("envia filtros via GET sem recarregar a página toda",()=>{
  render(<PurchaseLoadingProvider><PurchaseQueryForm action="/compras/dashboard" scroll={false}>
   <input name="visao" defaultValue="vendas"/>
   <button type="submit" name="mes" value="2026-12">Aplicar</button>
  </PurchaseQueryForm></PurchaseLoadingProvider>)
  fireEvent.click(screen.getByRole("button",{name:"Aplicar"}))
  expect(push).toHaveBeenCalledWith("/compras/dashboard?visao=vendas&mes=2026-12",{scroll:false})
 })
})
