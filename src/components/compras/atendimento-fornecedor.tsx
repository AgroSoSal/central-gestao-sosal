"use client"

import {readSupplierSalesperson} from "@/domains/compras/domain/purchase-supplier-salesperson"
import {networkPriceDeviation} from "@/domains/compras/domain/purchase-network-reference"
import {PurchasePriceWarningDialog,useNetworkPurchaseReferences,type PurchasePriceWarning} from "./purchase-network-prices"
import {simulatePurchaseDecision,type BuyerDecisionReference} from "@/domains/compras/domain/automatic-purchase-preview"
import {selectedDailyCost2314,type AttendanceProjectedCost} from "@/domains/compras/domain/attendance-finance-2314"

import {readNetworkAllocationTargets} from "@/app/compras/novo-pedido/network-allocation-targets"
import {PurchasePriceDifference} from "./purchase-price-difference"
import {PurchaseItemInsights} from "@/components/compras/purchase-item-insights"
import { PurchasePortalNumber } from "@/components/compras/purchase-portal-number"
import { buyerOrderRetryMayHaveSaved } from "@/domains/compras/domain/purchase-portal-number"
import { CASSILANDIA_PURCHASE_BRANCH, purchaseBranchLabel, purchaseCatalogBranch } from "@/domains/compras/domain/purchase-order-destination"
import { useEffect, useId, useMemo, useRef, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { createSupabaseBrowserClient } from "@/lib/supabase/client"
import { AlertTriangle, Calculator, CheckCircle2, CircleHelp, PackageSearch, Trash2 } from "lucide-react"
import { negotiatedPurchase, suggestedPurchaseQuantity } from "@/domains/compras/domain/purchase-zacarini-237"
import { forecastPurchasePayments, purchaseOrderInstallmentSummary } from "@/domains/compras/domain/purchase-payment-forecast"
import { allocatePurchaseByBranch, PURCHASE_BRANCHES } from "@/domains/compras/domain/purchase-branch-allocation"
import { rankSuppliersByNeed } from "@/domains/compras/domain/supplier-priority-237"
import { SupplierQuoteComparison } from "@/components/compras/supplier-quote-comparison"
import { validarAtendimento, ddePlanejado, PROGRESSO_DDE_ZACARINI_237 } from "@/domains/compras/domain/purchase-attendance-validation"
import { declaredCostLabels, emptyDeclaredCosts, parseDeclaredCosts, restoreDeclaredCosts, type DeclaredCostInput } from "@/domains/compras/domain/purchase-declared-costs"
import {purchaseCostCenters,purchaseNeedsCostCenter,readPurchaseCostCenter} from "@/domains/compras/domain/purchase-cost-centers"
import { PURCHASE_ORDER_PURPOSES, resolvePurchaseOrderPurpose, restorePurchaseOrderPurpose, type PurchaseOrderPurpose } from "@/domains/compras/domain/purchase-order-purpose"
import { formatSupplierOrder } from "@/domains/compras/domain/purchase-order-messages"
import { buildAttendanceManualScenario, type ManualInput } from "@/domains/compras/domain/siscom-manual-inputs"
import type {AttendanceOtbReference} from "@/domains/compras/domain/attendance-otb-reference"
import { resolveOrderSupplier, type PurchaseSupplier } from "@/domains/compras/domain/supplier-analysis"
import {SupplierPicker} from "./supplier-picker"
import {searchPurchaseSuppliers} from "@/app/compras/novo-pedido/supplier-search"
import { SupplierCatalogSection } from "./supplier-catalog-section"
import { isPurchaseCatalogMerchandise, isPurchaseOrderItem, purchaseCatalogExpenseKind, PurchaseCatalogAutocomplete } from "./purchase-catalog-autocomplete"
import { buyerQuery } from "@/app/compras/novo-pedido/buyer-query"
import { decideNewPurchaseOrder,submitPurchaseBatch,testNewPurchaseOrder } from "@/app/compras/novo-pedido/internal-decision-action"
import { NovoPedidoHeader } from "./novo-pedido-header"
import { changePurchaseDestination } from "@/domains/compras/domain/purchase-order-destination"
import { buildPurchaseBranchBatch, purchaseBatchLineCents } from "@/domains/compras/domain/purchase-branch-batch"
import { internalOrderLabels,internalReasonLabels } from "@/domains/compras/domain/internal-order-decision"
import {purchaseWorkInProgress,type PurchaseWorkInProgress,type WorkInProgressListItem} from "@/domains/compras/domain/purchase-work-in-progress"
import { fetchRemoteManualInputs } from "@/app/compras/entradas-manuais/actions"

export type AttendanceProduct = {
  produto_cod: string; descricao: string | null; marca: string | null; fornecedor: string | null
  grupo_subgrupo: string | null; linha: number | null
  estoque_qtde: number | string | null; pedido_pendente_qtde: number | string | null
  venda_qtde_90d: number | string | null; venda_valor_90d: number | string | null
  cmv_90d: number | string | null; ultimo_custo: number | string | null
  preco_venda_medio: number | string | null
}
type BranchMetric = { produto_codigo: string; filial: string; estoque_qtde: number | string | null; pedido_pendente: number | string | null; venda_qtde_90d: number | string | null }
export type AttendanceDdeMeta = { produto_codigo: string; grupo_subgrupo: string|null; competencia:string|null; dde_meta:number|string|null; origem:string|null }
export type AttendanceObservedDde = { grupo_subgrupo:string; dde_observado:number|null }
export type PurchaseDraft = { id: number; filial: string; total: number | string; itens_count: number; observacao: string | null; criado_em: string }
type Props = { products: AttendanceProduct[]; branch: string; baseDate: string; drafts: PurchaseDraft[]; ddeMetas:AttendanceDdeMeta[];
  deliveryAddresses?:Readonly<Record<string,string>>; destinationBranches?:readonly {code:string;name:string}[]; ddeObservado:AttendanceObservedDde[]; posicaoConectada:boolean; competencia:string; userId?:string; buyerMode?:boolean; orderEntry?:boolean; needOnly?:boolean; initialCatalogQuery?: string; suppliers?: PurchaseSupplier[]; otbReference?:AttendanceOtbReference|null; decisionReference?:BuyerDecisionReference|null; strictPlan?:boolean; projectedCosts?:AttendanceProjectedCost[]; initialQuantities?:Record<string,string>; showFinancialDecision?:boolean; allowDecisionTest?:boolean }
const money = new Intl.NumberFormat("pt-BR",{style:"currency",currency:"BRL"})
const qtyFmt = new Intl.NumberFormat("pt-BR",{maximumFractionDigits:1})
const ddeDefaults: Record<number, number> = { 1:45, 2:60, 3:60, 4:50 }
function num(x: number | string | null | undefined): number | null {
  if (x === null || x === undefined || x === "") return null
  const n=Number(x)
  return Number.isFinite(n) ? n : null
}
const safe=(x: number | string | null | undefined)=>num(x)??0
const validTestAmount=(value:string):number|null=>{
  if(!value.trim())return null
  const n=Number(value)
  return Number.isFinite(n)&&n>=0?n:null
}
const validTestDate=(value:string):string|null=>{
  if(!/^\d{4}-\d{2}-\d{2}$/.test(value))return null
  const date=new Date(value+"T00:00:00Z")
  return !Number.isNaN(date.getTime())&&date.toISOString().slice(0,10)===value?value:null
}

export function AtendimentoFornecedor({products,branch:initialBranch,baseDate,drafts:initialDrafts,ddeMetas,ddeObservado,posicaoConectada,competencia,otbReference,decisionReference=null,strictPlan=false,projectedCosts=[],initialCatalogQuery,suppliers=[],deliveryAddresses:initialDeliveryAddresses,destinationBranches=[],buyerMode=false,orderEntry=false,needOnly=false,initialQuantities={},showFinancialDecision=false,allowDecisionTest=false}:Props) {
  const router = useRouter()
  const [destination,setDestination]=useState<string[]>(()=>[initialBranch])
  const branch=orderEntry?(destination[0]??initialBranch):initialBranch
  const initialBranchContext=branch===initialBranch
  const [orderTab,setOrderTab] = useState("dados")
  const orderTabsId = useId()
  const tabButtons = useRef(new Map<string, HTMLButtonElement>())
  const [saving,setSaving] = useState(false)
  const [prepList,setPrepList]=useState<{branch:string;rows:WorkInProgressListItem[]|null}>()
  const [remoteDrafts,setRemoteDrafts]=useState<{branch:string;rows:PurchaseDraft[]}>()
  const drafts=initialBranchContext?initialDrafts:remoteDrafts?.branch===branch?remoteDrafts.rows:[]
  useEffect(()=>{
    if(!orderEntry||orderTab!=="rascunhos"||initialBranchContext)return
    const client=createSupabaseBrowserClient()
    if(!client)return
    const controller=new AbortController()
    const timer=window.setTimeout(()=>controller.abort(),6500)
    void (async()=>{
      try{
        const task=buyerMode?client.rpc("compras_comprador_rascunhos",{p_filial:branch}):client.rpc("fn_compras_listar_cotacoes_rascunho",{p_limite:10})
        const {data,error}=await task.abortSignal(controller.signal)
        if(!controller.signal.aborted)setRemoteDrafts({branch,rows:!error&&Array.isArray(data)?(data as PurchaseDraft[]).filter(row=>row.filial===branch):[]})
      }catch{/* The preparation drafts are unaffected. */}
      finally{window.clearTimeout(timer)}
    })()
    return ()=>{window.clearTimeout(timer);controller.abort()}
  },[branch,buyerMode,initialBranchContext,orderEntry,orderTab])
  const [prepBusy,setPrepBusy]=useState(false)
  const [prepReload,setPrepReload]=useState(0)
  const prepKey=useRef<{id:string;branch:string;updatedAt?:string}|null>(null)
  useEffect(()=>{
    if(!orderEntry||orderTab!=="rascunhos")return
    const client=createSupabaseBrowserClient()
    if(!client)return
    let live=true
    void client.rpc("compras_rascunho_preparo",{p_acao:"listar",p_filial:branch}).then(({data,error})=>{
      if(live)setPrepList({branch,rows:!error&&Array.isArray(data)?data:null})
    }).then(undefined,()=>{if(live)setPrepList({branch,rows:null})})
    return()=>{live=false}
  },[orderEntry,orderTab,branch,prepReload])

  const inFlight=useRef(false)
  const cass=branch===CASSILANDIA_PURCHASE_BRANCH
  const batchSelected=destination.length>1?destination:[]
  const batchBranches=destinationBranches.filter(b=>b.code!=="REDE")
  const [batchQty,setBatchQty]=useState<Record<string,Record<string,string>>>({})
  const [batchTab,setBatchTab]=useState<string|null>(null)
  const [batchReview,setBatchReview]=useState(false)
  const [batchSaved,setBatchSaved]=useState<{branch:string;id:number}[]>([])
  const batchPending=useRef<{payload:string;ids:Record<string,string>}|null>(null)
  const batchActive=orderEntry&&batchSelected.length>=2
  const entryBranch=batchActive?(batchTab&&batchSelected.includes(batchTab)?batchTab:destination[0]):branch
  const addressScope=destinationBranches.map(b=>b.code).sort().join("|")
  const missingFromServer=!!initialDeliveryAddresses&&(batchActive?batchSelected:[branch]).some(
    code=>code!=="REDE"&&!initialDeliveryAddresses[code])
  const [addressAttempt,setAddressAttempt]=useState(0)
  const [addressLookup,setAddressLookup]=useState<{scope:string;attempt:number;addresses:Record<string,string>|null}>()
  const activeAddressLookup=addressLookup?.scope===addressScope?addressLookup:undefined
  const deliveryAddresses=initialDeliveryAddresses&&{...activeAddressLookup?.addresses,...initialDeliveryAddresses}
  const refreshAddresses=orderEntry&&orderTab==="transporte"&&missingFromServer&&!!addressScope
  useEffect(()=>{
    if(!refreshAddresses)return
    const allowed=new Set(addressScope.split("|"))
    const controller=new AbortController()
    const timeout=window.setTimeout(()=>controller.abort(),6500)
    let live=true
    void (async()=>{
      let addresses:Record<string,string>|null=null
      try{
        const client=createSupabaseBrowserClient()
        if(client){
          const {data,error}=await client.rpc("compras_enderecos_entrega").abortSignal(controller.signal)
          if(!error&&Array.isArray(data))addresses=Object.fromEntries(data
            .filter(row=>typeof row?.filial==="string"&&allowed.has(row.filial)&&typeof row.endereco==="string"&&!!row.endereco.trim())
            .map(row=>[row.filial,row.endereco.trim()]))
        }
      }catch{/* The form stays intact so the buyer can retry. */}
      finally{
        window.clearTimeout(timeout)
        if(live)setAddressLookup({scope:addressScope,attempt:addressAttempt,addresses})
      }
    })()
    return()=>{live=false;window.clearTimeout(timeout);controller.abort()}
  },[refreshAddresses,addressScope,addressAttempt])
  const retryingAddress=refreshAddresses&&activeAddressLookup?.attempt!==addressAttempt
  const addressLookupFailed=activeAddressLookup?.addresses===null
  const configuredAddress=deliveryAddresses?.[branch]
  const missingAddress=!!deliveryAddresses&&branch!=="REDE"&&!configuredAddress
  const missingBatchAddresses=deliveryAddresses?batchSelected.filter(code=>!deliveryAddresses[code]):[]
  const branchName=(code:string)=>destinationBranches.find(b=>b.code===code)?.name??purchaseBranchLabel(code)
  const operationRequest=useRef<{key:string;payload:string}|null>(null)
  const [notice,setNotice] = useState("")
  const [savedOrder,setSavedOrder]=useState<Extract<Awaited<ReturnType<typeof decideNewPurchaseOrder>>,{ok:true}>|null>(null)
  const [testResult,setTestResult]=useState("")
  async function runInternalTest(scenario:"dentro"|"fora"){
    if(saving||inFlight.current)return
    inFlight.current=true;setSaving(true);setTestResult("")
    try {
      const out=await testNewPurchaseOrder(scenario)
      setTestResult(out.ok?internalOrderLabels[out.status]+(out.reasons.length?". "+out.reasons.map(r=>internalReasonLabels[r]).join(" "):".")+" Nenhum pedido gravado.":out.message)
    } catch {setTestResult("Não foi possível executar o teste. Nenhum pedido foi gravado.")}
    finally {inFlight.current=false;setSaving(false)}
  }
  const [tiedSale,setTiedSale]=useState(false)
  const [costCenter,setCostCenter]=useState("")
  const [selectedPurpose,setSelectedPurpose] = useState<PurchaseOrderPurpose | "">("")
  const [notes,setNotes] = useState("")
  const [frete,setFrete] = useState("CIF")
  const [fornecedor,setFornecedor] = useState("")
  const [seller,setSeller]=useState("")
  const [comprador,setComprador] = useState("")
  const [rateioLoading,setRateioLoading] = useState(false)
  const [rateioError,setRateioError] = useState("")
  const [branchRows,setBranchRows] = useState<BranchMetric[]>([])
  const [networkTargets,setNetworkTargets]=useState<Record<string,number>>({})
  const allocationRequest=useRef<AbortController|null>(null)
  useEffect(()=>()=>{allocationRequest.current?.abort();allocationRequest.current=null},[])
  const [quantities,setQuantities]=useState<Record<string,string>>(()=>initialQuantities)
  const [checkPrices,setCheckPrices]=useState<readonly string[]>([])
  const [acknowledgedPrices,setAcknowledgedPrices]=useState<ReadonlySet<string>>(()=>new Set())
  const [costs,setCosts]=useState<Record<string,string>>(()=>Object.fromEntries(products.filter(p=>initialQuantities[p.produto_cod]).map(p=>[p.produto_cod,String(p.ultimo_custo??"")])))
  const [discount,setDiscount]=useState("0")
  // Entrada da Zacarini 2.3.7: H15=7, H16=1, H17=90, H18=30.
  const [paymentTerms,setPaymentTerms]=useState("")
  const [prazoEntrega,setPrazoEntrega]=useState("7")
  const [numeroParcelas,setNumeroParcelas]=useState("1")
  const [primeiraParcela,setPrimeiraParcela]=useState("90")
  const [intervaloParcelas,setIntervaloParcelas]=useState("30")
  const [deliveryDate,setDeliveryDate]=useState("")
  // Cenário manual para exercitar as fórmulas da planilha sem simular homologação da OTB.
  // Os valores existem somente neste componente; não são salvos nem habilitam pedidos.
  const [testMode,setTestMode]=useState(false)
  const [testDailyCost,setTestDailyCost]=useState("1000")
  const [testReleaseDate,setTestReleaseDate]=useState(baseDate)
  const [testAccumulatedCash,setTestAccumulatedCash]=useState("200000")
  const [testLineBudget,setTestLineBudget]=useState<Record<number,string>>({1:"200000",2:"200000",3:"200000",4:"200000"})
  const [manualMode,setManualMode]=useState(false)
  const [manualRows,setManualRows]=useState<ManualInput[]>([])
  const [manualLoadError,setManualLoadError]=useState("")
  const [manualLoading,setManualLoading]=useState(false)
  const pct = Number(discount)
  const validDiscount=Number.isFinite(pct)&&pct>=0&&pct<=100
  const [supplierCode,setSupplierCode] = useState("")
  const [supplierRecord,setSupplierRecord] = useState<PurchaseSupplier|null>(null)
  const trustedSupplier = supplierRecord?.codigo===supplierCode ? supplierRecord : null
  useEffect(()=>{
    if(!orderEntry||!supplierCode||trustedSupplier||suppliers.length)return
    let live=true
    void searchPurchaseSuppliers(branch,supplierCode,true).then(rows=>{if(live&&rows?.length===1)setSupplierRecord(rows[0])}).catch(()=>{})
    return()=>{live=false}
  },[branch,orderEntry,supplierCode,suppliers.length,trustedSupplier])
  const [carrier,setCarrier] = useState("")
  const [address,setAddress] = useState("")
  const [taxNotes,setTaxNotes] = useState("")
  const [declaredCosts,setDeclaredCosts] = useState<DeclaredCostInput>(emptyDeclaredCosts)
  const parsedDeclaredCosts=parseDeclaredCosts(declaredCosts)
  const qtyInputs = useRef(new Map<string,HTMLInputElement>())
  const [inspectedCode, setInspectedCode] = useState<string | null>(null)
  const [selectedProducts, setSelectedProducts] = useState<{
    product: AttendanceProduct
    scope: string
    meta?: AttendanceDdeMeta
    projectedCost?: AttendanceProjectedCost
  }[]>(()=>products.filter(p=>initialQuantities[p.produto_cod]).map(product=>({
    product,scope:branch,meta:ddeMetas.find(r=>r.produto_codigo===product.produto_cod),
    projectedCost:projectedCosts.find(r=>r.code===product.produto_cod&&r.group===product.grupo_subgrupo),
  })))
  const catalog = useMemo(() => {
    if (!orderEntry) return products
    const current = new Map((initialBranchContext?products:[]).map(product => [product.produto_cod, product]))
    return selectedProducts.map(({product,scope})=>current.get(product.produto_cod)??(scope===branch?product:{
       ...product,estoque_qtde:null,pedido_pendente_qtde:null,venda_qtde_90d:null,venda_valor_90d:null,cmv_90d:null,ultimo_custo:null,preco_venda_medio:null,
     }))
  }, [orderEntry, products, selectedProducts,branch,initialBranchContext])

  function addProduct(product: AttendanceProduct) {
    if(entryBranch===CASSILANDIA_PURCHASE_BRANCH)product={...product,estoque_qtde:null,pedido_pendente_qtde:null,venda_qtde_90d:null,venda_valor_90d:null,cmv_90d:null,ultimo_custo:null,preco_venda_medio:null}
    const code=product.produto_cod
    const exists=selectedProducts.some(row=>row.product.produto_cod===code)
    if(!isPurchaseOrderItem(product)||(!exists&&selectedProducts.length>=40)||(!batchActive&&exists))return
    if(batchActive){
      if(Object.hasOwn(batchQty[code]??{},entryBranch))return
      setBatchQty(previous=>({...previous,[code]:{...previous[code],[entryBranch]:"1"}}))
      setBatchReview(false)
    }
    setInspectedCode(code)
    requestAnimationFrame(() => {
      const field = qtyInputs.current.get(product.produto_cod)
      field?.focus()
      field?.select()
    })
    setSelectedProducts(previous => previous.some(row => row.product.produto_cod === product.produto_cod)
      ? previous : [...previous, {
        product,scope:entryBranch,
        meta: entryBranch===initialBranch?ddeMetas.find(row => row.produto_codigo === product.produto_cod):undefined,
        projectedCost: projectedCosts.find(row => row.code === String(product.produto_cod) && row.group === product.grupo_subgrupo),
      }])
    if(exists)return
    if(!batchActive)setQuantities(previous => ({ ...previous, [product.produto_cod]: "1" }))
    setCosts(previous => ({ ...previous, [product.produto_cod]: String(product.ultimo_custo ?? "") }))
  }

  function removeProduct(code: string) {
    if(batchActive){
      const assignments={...batchQty[code]}
      delete assignments[entryBranch]
      setBatchReview(false)
      if(Object.keys(assignments).length){
        setBatchQty(previous=>({...previous,[code]:assignments}))
        return
      }
    }
    setSelectedProducts(previous => previous.filter(row => row.product.produto_cod !== code))
    setBatchQty(previous=>Object.fromEntries(Object.entries(previous).filter(([key])=>key!==code)))
    setQuantities(previous => ({ ...previous, [code]: "0" }))
    setCosts(previous => {
      const next = { ...previous }
      delete next[code]
      return next
    })
  }

  const entries = useMemo(()=>catalog.map(p=>{
    const meta=(initialBranchContext?ddeMetas.find(m=>m.produto_codigo===p.produto_cod):null)
      ?? selectedProducts.find(row => row.scope===branch&&row.product.produto_cod===p.produto_cod)?.meta
    const metaAlvo=num(meta?.dde_meta)
    const objetivo=p.linha==null?null:ddeDefaults[p.linha]??null
    const meses=(Number(competencia.slice(0,4))-2026)*12+Number(competencia.slice(5,7))-11
    const dentroDoPlano=meses>=0&&meses<6
    const observado=ddeObservado.find(o=>o.grupo_subgrupo===p.grupo_subgrupo)?.dde_observado??null
    const target=metaAlvo!==null?metaAlvo:strictPlan||!initialBranchContext?null:
      posicaoConectada&&dentroDoPlano&&objetivo!==null
        ?ddePlanejado(observado,objetivo,PROGRESSO_DDE_ZACARINI_237[meses]):null
    const metaSource=metaAlvo!==null?meta?.origem||"Meta combinada · Plano de Estoque":
      target!==null?"DDE observado → meta da linha · Plano de Estoque":"Fonte do DDE pendente"
    const observedSales=num(p.venda_qtde_90d)
    const sales=observedSales===null?null:observedSales/90
    const stock=num(p.estoque_qtde), pending=num(p.pedido_pendente_qtde)
    // Fonte ausente não equivale a estoque/venda/pedido pendente igual a zero.
    const available=target!==null&&Number.isFinite(target)&&target>=0
      &&sales!==null&&Number.isFinite(sales)&&sales>=0
      &&stock!==null&&stock>=0&&pending!==null&&pending>=0
    const suggest=available?suggestedPurchaseQuantity(sales,target,stock,pending):null
    const qty=Number(quantities[p.produto_cod]??"0")
    const cost=num(costs[p.produto_cod]??p.ultimo_custo)
    const validQty=Number.isInteger(qty)&&qty>=0&&qty<=100000000
    const canCalculate=validQty&&cost!==null&&cost>=0&&validDiscount
    const quote=canCalculate?negotiatedPurchase(qty,cost,pct,num(p.preco_venda_medio)):null
    const isMerchandise=isPurchaseCatalogMerchandise(p)
    return { p,target,metaSource,sales,stock,pending,suggest,qty,cost,quote,isMerchandise,validQty }
  }),[catalog,selectedProducts,initialBranchContext,branch,ddeMetas,ddeObservado,posicaoConectada,competencia,quantities,costs,pct,validDiscount,strictPlan])
  const supplierPriority=useMemo(()=>rankSuppliersByNeed(entries.map(({p,suggest})=>({
    code:p.produto_cod,supplier:p.fornecedor,line:p.linha,
    stock:num(p.estoque_qtde),sales90d:num(p.venda_qtde_90d),
    suggestedQuantity:suggest,lastCost:num(p.ultimo_custo),
  }))),[entries])
  const referenceCodes=orderEntry&&entries.length<=40?entries.map(x=>x.p.produto_cod).sort().join("\u001f"):""
  const network=useNetworkPurchaseReferences(initialBranch,referenceCodes)
  function priceWarning(code:string,input:unknown):PurchasePriceWarning|null{
    const lookup=network.references?.[code],row=entries.find(e=>e.p.produto_cod===code)
    if(!lookup||!row)return null
    const deviation=networkPriceDeviation(input,lookup.cost)
    if(deviation===null)return null
    const price=Number(input),unit=""
    const signature=JSON.stringify([code,price,lookup.date,lookup.cost,unit])
    return acknowledgedPrices.has(signature)?null:{code,description:row.p.descricao||code,price,last:lookup.cost,date:lookup.date,deviation,unit,signature}
  }
  const priceWarnings=checkPrices.flatMap(code=>{
    const warning=priceWarning(code,costs[code]??entries.find(x=>x.p.produto_cod===code)?.p.ultimo_custo)
    return warning?[warning]:[]
  })
  function reviewPriceDeviations(){
    const found=entries.map(({p})=>priceWarning(p.produto_cod,costs[p.produto_cod]??p.ultimo_custo)).filter((w):w is PurchasePriceWarning=>!!w)
    if(!found.length)return true
    setCheckPrices(found.map(w=>w.code))
    return false
  }
  const chosen=entries.filter(x=>x.qty>0)
  const quantidadeOrfa=Object.entries(quantities).some(([code,qty])=>qty.trim()!==""&&Number(qty)!==0&&!entries.some(x=>x.p.produto_cod===code))
  const missingOrderQuantity = orderEntry && entries.some(row => !row.qty)
  const hasExpenseItems=orderEntry&&chosen.some(x=>purchaseCatalogExpenseKind(x.p)!==null)
  const expenseNeedsBranch=hasExpenseItems&&branch==="REDE"
  const inferredPurpose=resolvePurchaseOrderPurpose("",hasExpenseItems,chosen.some(x=>x.isMerchandise))
  const purpose=selectedPurpose||inferredPurpose
  const expenseOrder=orderEntry&&(purchaseNeedsCostCenter(purpose)||hasExpenseItems||(batchActive&&entries.some(x=>purchaseCatalogExpenseKind(x.p)!==null)))
  const invalid=missingOrderQuantity||entries.some(x=>!x.validQty)||chosen.some(x=>!x.quote||(orderEntry?!isPurchaseOrderItem(x.p):!x.isMerchandise))||quantidadeOrfa
  const amount=chosen.reduce((sum,x)=>sum+(x.quote?.total??0),0)
  const referenceRows=otbReference?.state==="referencia"?otbReference.rows:[]
  const referenceMonth=referenceRows[0]?.month
  const lineSpent=(line:number)=>chosen.filter(x=>x.p.linha===line).reduce((sum,x)=>sum+(x.quote?.total??0),0)
  const units=chosen.reduce((sum,x)=>sum+x.qty,0)
  const hasExplicitTerms=orderEntry&&paymentTerms.trim()!==""
  const installmentSummary=hasExplicitTerms?purchaseOrderInstallmentSummary(paymentTerms):null
  const effectiveInstallments=orderEntry?(installmentSummary?String(installmentSummary.count):""):numeroParcelas
  const intervalLabel=installmentSummary&&!installmentSummary.needsSchedule?
    installmentSummary.count===1?"Sem intervalo":installmentSummary.intervalDays===null?"Variável":String(installmentSummary.intervalDays):""
  const qtdParcelas=Number(effectiveInstallments)
  const primeiro=Number(primeiraParcela)
  const intervalo=Number(intervaloParcelas)
  const prazo=Number(prazoEntrega)
  const prazoEntregaValido=prazoEntrega.trim()!==""&&Number.isInteger(prazo)&&prazo>=0&&prazo<=365
  const prazoManualValido=Number.isInteger(qtdParcelas)&&qtdParcelas>=1&&qtdParcelas<=10
    &&Number.isInteger(primeiro)&&primeiro>=0&&primeiro<=3650
    &&Number.isInteger(intervalo)&&intervalo>=0&&intervalo<=3650
    &&prazoEntregaValido
  const prazoValido=orderEntry?prazoEntregaValido&&hasExplicitTerms:prazoManualValido
  const termos=paymentTerms.trim()||(!orderEntry&&prazoManualValido?Array.from({length:qtdParcelas},(_,i)=>String(primeiro+i*intervalo)).join("/"):"")
  const chegadaEstimada=(()=>{
    if(deliveryDate)return validTestDate(deliveryDate)
    if(!prazoEntregaValido||!validTestDate(baseDate))return null
    const d=new Date(baseDate+"T00:00:00Z")
    d.setUTCDate(d.getUTCDate()+prazo)
    return d.toISOString().slice(0,10)
  })()
  const forecast=chosen.length&&!invalid&&prazoValido?forecastPurchasePayments({
    orderDate:baseDate,paymentTerms:termos,pendingQuantity:units,pendingValue:amount,
    decision:"Aprovado",followUpArrival:chegadaEstimada,baseDate,
  }):null
  const testCash=validTestAmount(testAccumulatedCash)
  const testCost=validTestAmount(testDailyCost)
  const testLines=[...new Set(chosen.map(x=>x.p.linha).filter((line):line is number=>line!==null))]
  const testBudgetsValid=testLines.every(line=>validTestAmount(testLineBudget[line]??"")!==null)
  const manualScenario=buildAttendanceManualScenario(manualRows,competencia.slice(0,7),branch)
  const testFinancialInputsValid=manualMode
    ?manualScenario.dailyCost!==null&&manualScenario.dailyCost>0&&manualScenario.releaseDate!==null
      &&manualScenario.cashLimits.length>0&&testLines.every(line=>manualScenario.lineBudgets[line]!==undefined)
    :testCost!==null&&testCost>0&&validTestDate(testReleaseDate)!==null&&testCash!==null&&testBudgetsValid
  const cashPreview=otbReference?.state==="referencia"?otbReference.cashPreview:null
  const costsForReview = [...projectedCosts]
  for (const { projectedCost } of selectedProducts) {
    if (projectedCost && !products.some(product => String(product.produto_cod) === projectedCost.code)) {
      costsForReview.push(projectedCost)
    }
  }
  const realDailyCost=selectedDailyCost2314(chosen.map(x=>({code:String(x.p.produto_cod),group:x.p.grupo_subgrupo})),costsForReview)
  const referenceLimits=cashPreview&&forecast?.installments.every(p=>p.dueDate<=cashPreview.endDate)?cashPreview.limits:null
  const conferencia=validarAtendimento({
    tipo:"Mercadoria",valor:amount,
    diasPMP:forecast?.paymentDays.length
      ?forecast.paymentDays.reduce((s,d)=>s+d,0)/forecast.paymentDays.length:null,
    // Excel AD63 = custo diário PREVISTO. CMV histórico 90d não substitui a previsão.
    custoDiarioPrevisto:testMode?(manualMode?manualScenario.dailyCost:testCost):realDailyCost,
    primeiroVencimento:forecast?.installments.map(p=>p.dueDate).sort()[0]??null,
    primeiraDataLiberada:testMode?(manualMode?manualScenario.releaseDate:validTestDate(testReleaseDate)):cashPreview?.firstDueMonth??null,
    parcelas:forecast?.installments.map(p=>({vencimento:p.dueDate,valor:p.amount}))??[],
    // Teto uniforme por vencimento APENAS em teste; a OTB oficial usa 26 semanas.
    limitesAcumulados:testMode?(manualMode
      ?manualScenario.cashLimits.length?manualScenario.cashLimits:null
      :testCash!==null?forecast?.installments.map(p=>({data:p.dueDate,limite:testCash}))??null:null):referenceLimits,
    verbasPorLinha:testMode&&(manualMode||testBudgetsValid)?testLines.map(line=>({
      linha:String(line),valor:chosen.filter(x=>x.p.linha===line).reduce((sum,x)=>sum+(x.quote?.total??0),0),
      saldo:manualMode?manualScenario.lineBudgets[line]??null:validTestAmount(testLineBudget[line]),
    })):!testMode&&otbReference?.state==="referencia"&&otbReference.complete?testLines.map(line=>({linha:String(line),valor:lineSpent(line),saldo:referenceRows.find(r=>r.month===referenceMonth&&r.line===line)?.balance??null})):null,
    quantidadeOrfa,itensInvalidos:invalid||!prazoValido||forecast?.status==="conferir",
  })
  // A análise usa o saldo calculado pela mesma regra do portal do comprador.
  // O calendário semanal não inclui os pedidos web internos não vinculados.
  // Nesse caso K24 fica pendente, em vez de tratar o caixa como livre.
  const otherInternalCommitments=decisionReference?.lines.some(l=>l.committed>0)??false
  const autoDecision=simulatePurchaseDecision({
    tipo:"Mercadoria",valor:amount,
    diasPMP:forecast?.paymentDays.length?forecast.paymentDays.reduce((sum,d)=>sum+d,0)/forecast.paymentDays.length:null,
    custoDiarioPrevisto:realDailyCost,
    primeiroVencimento:forecast?.installments.map(p=>p.dueDate).sort()[0]??null,
    primeiraDataLiberada:cashPreview?.firstDueMonth??null,
    parcelas:forecast?.installments.map(p=>({vencimento:p.dueDate,valor:p.amount}))??[],
    limitesAcumulados:otherInternalCommitments||!decisionReference?null:referenceLimits,
    verbasPorLinha:decisionReference&&decisionReference.month===competencia?testLines.map(line=>({linha:String(line),valor:lineSpent(line),saldo:decisionReference.lines.find(r=>r.line===line)?.available??null})):null,
    quantidadeOrfa,itensInvalidos:invalid||!prazoValido||forecast?.status==="conferir",
  },decisionReference,[
    ...(otherInternalCommitments?["Calendário financeiro ainda não incorpora todos os compromissos web: K24 pendente."]:[]),
    ...(!decisionReference||decisionReference.month!==competencia?["Competência e saldo do comprador não confirmados."]:[]),
    ...(!forecast||forecast.status!=="projetado"||forecast.conditionSource!=="fornecida"?["Condições de pagamento exigem conferência explícita."]:[]),
    ...(branch==="REDE"?["Pedido de rede exige tratamento por filial para liberação e vínculo."]:[]),
  ])
  async function loadManualInputsFromServer() {
    if(manualLoading)return
    setManualLoading(true)
    try {
      const result=await fetchRemoteManualInputs()
      if(result.status!=="success")throw new Error(result.message)
      setManualRows(result.records)
      setManualMode(true)
      setManualLoadError("")
    } catch {
      setManualLoadError("Entradas do Supabase indisponíveis. Verifique a tabela e as permissões Master.")
    } finally {setManualLoading(false)}
  }
  async function loadRateio() {
    if (allocationRequest.current || rateioLoading || branch!=="REDE" || chosen.length===0) return
    const client=createSupabaseBrowserClient()
    if (!client) {setRateioError("Sem conexão com o Supabase.");return}
    setRateioLoading(true);setRateioError("")
    const controller=new AbortController()
    allocationRequest.current=controller
    const codes=chosen.map(({p})=>p.produto_cod)
    const missing=chosen.filter(({p,target})=>target===null&&networkTargets[p.produto_cod]===undefined).map(({p})=>p.produto_cod)
    try {
      const [{data,error},targets]=await Promise.all([
       client.rpc("fn_compras_atendimento_rateio",{p_codigos:codes}).abortSignal(controller.signal),
       missing.length?readNetworkAllocationTargets(missing):Promise.resolve(null),
      ])
      if(allocationRequest.current!==controller)return
      if(error){setRateioError("Não foi possível obter a posição por filial; rateio indisponível.");return}
      if(targets)setNetworkTargets(previous=>({...previous,...targets}))
      if(missing.some(code=>targets?.[code]===undefined))setRateioError("Meta de DDE indisponível para um ou mais itens. Nenhum rateio foi presumido.")
      setBranchRows((data??[]) as BranchMetric[])
    }catch{if(allocationRequest.current===controller)setRateioError("Falha de conexão ao consultar rateio.")}
    finally{if(allocationRequest.current===controller){allocationRequest.current=null;setRateioLoading(false)}}
  }
  const branches=PURCHASE_BRANCHES
  const allocation=chosen.map(entry=>{
    const rows=branchRows.filter(r=>r.produto_codigo===entry.p.produto_cod).map(r=>({
      filial:r.filial,stock:num(r.estoque_qtde),pending:num(r.pedido_pendente),sales90d:num(r.venda_qtde_90d),
    }))
    return {code:entry.p.produto_cod,qty:entry.qty,
      parts:allocatePurchaseByBranch({quantity:entry.qty,targetDde:entry.target??networkTargets[entry.p.produto_cod]??null,rows})}
  })
  const nomesCompradores:Record<number,string>={1:"Thiago e Filipe",2:"Margotti",3:"Thiago e Filipe",4:"Claudiney"}
  const linhas=chosen.map(x=>x.p.linha).filter((x):x is number=>x!==null)
  const mesmaLinha=linhas.length>0&&linhas.every(x=>x===linhas[0])
  const compradorProposto=mesmaLinha?nomesCompradores[linhas[0]]??"Compras Só Sal":"Compras Só Sal"
  const marcas=[...new Set(chosen.map(x=>x.p.marca).filter(Boolean))]
  const marca=marcas.length===1?marcas[0]!:"Marcas diversas"
  const fornecedores=[...new Set(chosen.map(x=>x.p.fornecedor).filter(Boolean))]
  const selectedSupplier=orderEntry?trustedSupplier??resolveOrderSupplier(fornecedor,suppliers)??(supplierCode ? resolveOrderSupplier(supplierCode+" · "+fornecedor,suppliers) : null):null
  const fornecedorProposto=selectedSupplier?.nome??(fornecedor.trim()||(fornecedores.length===1?fornecedores[0]!:"Fornecedor a confirmar"))
  const singleSupplier=orderEntry?!!selectedSupplier:fornecedor.trim().length>0||(fornecedores.length===1
    &&chosen.every(x=>x.p.fornecedor===fornecedores[0]))
  const mensagens=chosen.length&&!invalid?formatSupplierOrder({
    kind:"Mercadoria",brand:marca,supplier:fornecedorProposto,branch,
    deliveryDate:chegadaEstimada||baseDate,terms:termos,
    installmentCount:forecast?.paymentDays.length??qtdParcelas,freight:frete,
    buyer:comprador.trim()||compradorProposto,baseDate,
    authorized:false,
    items:chosen.map(x=>{
      const rateio=allocation.find(a=>a.code===x.p.produto_cod)
      return {code:x.p.produto_cod,description:x.p.descricao||x.p.produto_cod,
        quantity:x.qty,unitPrice:x.cost??0,discountPercent:pct,
        byBranch:rateio?.parts?branches.map((b,i)=>rateio.parts![i]>0?b+": "+rateio.parts![i]:"").filter(Boolean).join(", "):null}
    }),
  }):null
  async function copiar(texto:string){
    try { await navigator.clipboard.writeText(texto);setNotice("Texto copiado. Rascunho: confira a autorização antes de enviar.") }
    catch { setNotice("Não foi possível copiar automaticamente. Selecione o texto na prévia.") }
  }
  const batchPlan=buildPurchaseBranchBatch(batchSelected,entries.map(e=>({code:e.p.produto_cod,unitCost:e.cost,quantities:batchQty[e.p.produto_cod]??{}})),pct)
  const batchHasExtras=(!deliveryAddresses&&address.trim()!=="")||!parsedDeclaredCosts.ok||
    (parsedDeclaredCosts.ok&&Object.values(parsedDeclaredCosts.costs).some(v=>v!==0))
  const batchForecast=batchPlan.ok&&prazoValido&&chegadaEstimada?forecastPurchasePayments({
    orderDate:baseDate,paymentTerms:termos,pendingQuantity:batchPlan.orders.reduce((n,o)=>n+o.items.reduce((a,b)=>a+b.qty,0),0),
    pendingValue:batchPlan.total,decision:"Aprovado",followUpArrival:chegadaEstimada,baseDate,
  }):null
  type Requirement={text:string;tab?:string}
  const submissionIssues:Requirement[]=[]
  const validSeller=readSupplierSalesperson(seller)
  if(!validSeller)submissionIssues.push({text:"Informe o vendedor do fornecedor",tab:"dados"})
  if(expenseOrder&&!costCenter)submissionIssues.push({text:"Selecione o centro de custo",tab:"dados"})
  if(network.loading)submissionIssues.push({text:"Consultando o custo da última compra na rede",tab:"itens"})
  if(!selectedSupplier)submissionIssues.push({text:"Selecione o fornecedor",tab:"dados"})
  if(!installmentSummary||installmentSummary.needsSchedule)submissionIssues.push({text:"Informe os prazos de pagamento",tab:"dados"})
  if(!prazoEntregaValido||!chegadaEstimada)submissionIssues.push({text:"Confira o prazo e a data da entrega",tab:"transporte"})
  if(!["CIF","FOB"].includes(frete))submissionIssues.push({text:"Selecione CIF ou FOB",tab:"transporte"})
  if(!validDiscount||pct>=100)submissionIssues.push({text:"Use um desconto de 0% a menos de 100%",tab:"dados"})
  if(!parsedDeclaredCosts.ok)submissionIssues.push({text:"Corrija o valor de "+declaredCostLabels[parsedDeclaredCosts.field],tab:parsedDeclaredCosts.field==="frete"?"transporte":"fiscal"})
  if(batchActive){
    const missing=batchSelected.find(b=>entries.some(({p})=>{
      const quantities=batchQty[p.produto_cod]??{}
      return Object.hasOwn(quantities,b)&&!(Number(quantities[b])>0)
    }))
    if(missing)submissionIssues.push({text:"Informe a quantidade dos itens de "+branchName(missing)+" ou retire-os da aba."})
    if(!batchPlan.ok)submissionIssues.push({text:batchPlan.reason})
    if(missingBatchAddresses.length)submissionIssues.push({text:"Endereço indisponível: "+missingBatchAddresses.map(branchName).join(", "),tab:"transporte"})
    if(batchHasExtras&&parsedDeclaredCosts.ok)submissionIssues.push({text:"Para informar valores de frete ou impostos, crie um pedido por filial",tab:"fiscal"})
  }else{
    if(missingAddress)submissionIssues.push({text:"Endereço da filial indisponível",tab:"transporte"})
    if(expenseNeedsBranch)submissionIssues.push({text:"Selecione uma filial para serviços ou materiais de despesa"})
    if(!entries.length)submissionIssues.push({text:"Adicione pelo menos um produto ou serviço",tab:"catalogo"})
    else if(invalid||chosen.some(i=>i.cost===null||i.cost<=0||i.cost>(buyerMode?100000000:1000000000))||amount<=0)
      submissionIssues.push({text:"Confira as quantidades e os preços unitários",tab:"itens"})
    if(branch==="REDE"&&chosen.length&&allocation.some(a=>!a.parts||a.parts.reduce((s,v)=>s+v,0)!==a.qty))submissionIssues.push({text:"Calcule e confira o rateio da rede",tab:"rateio"})
  }
  if(!submissionIssues.length&&(batchActive?batchForecast:forecast)?.status!=="projetado")
    submissionIssues.push({text:"Confira as datas da condição de pagamento",tab:"dados"})
  const canSubmit=submissionIssues.length===0&&!testMode
  const batchCanSubmit=batchActive&&canSubmit
  function openRequirement(tab:string){
    if(tab==="catalogo"){document.querySelector<HTMLInputElement>(".novo-pedido-product-bar input")?.focus();return}
    if(tab==="itens"){qtyInputs.current.values().next().value?.focus();return}
    setOrderTab(tab);tabButtons.current.get(tab)?.focus()
  }
  function applyDestination(next:string[]){
    if(saving||inFlight.current||batchPending.current||operationRequest.current){
      setNotice("Confira a tentativa de envio anterior antes de trocar o destino.");return false
    }
    if(!next.length||new Set(next).size!==next.length||next.some(code=>!destinationBranches.some(b=>b.code===code))||(next.length>1&&next.some(code=>code==="REDE")))return false
    const update=changePurchaseDestination(destination,next,quantities,batchQty)
    const removed=batchActive?destination.filter(b=>!next.includes(b)&&Object.values(batchQty).some(q=>Object.hasOwn(q,b))):update.discarded
    if(removed.length){
      const names=removed.map(code=>destinationBranches.find(b=>b.code===code)?.name??code).join(", ")
      if(!window.confirm("Ao aplicar, os itens e quantidades de "+names+" serão retirados do lote. Os outros pedidos ficam como estão. Continuar?"))return false
    }
    setDestination(next);setQuantities(update.quantities)
    if(batchActive&&next[0]!=="REDE"){
      const retained=new Set(selectedProducts.filter(({product})=>next.some(b=>Object.hasOwn(batchQty[product.produto_cod]??{},b))).map(({product})=>product.produto_cod))
      setSelectedProducts(previous=>previous.filter(({product})=>retained.has(product.produto_cod)))
      setBatchQty(Object.fromEntries(Object.entries(update.allocations).filter(([code])=>retained.has(code))))
    }else if(next.length>1&&next.includes(branch)){
      setBatchQty(Object.fromEntries(selectedProducts.map(({product})=>[product.produto_cod,{[branch]:quantities[product.produto_cod]??""}])))
    }else if(next.length>1){
      setSelectedProducts([])
      setBatchQty({})
    }else setBatchQty(update.allocations)
    setBatchTab(next.includes(entryBranch)?entryBranch:next[0]);setBatchReview(false);setNotice("");setInspectedCode(null)
    if(orderTab==="rateio"||orderTab==="fornecedor"||orderTab==="rascunhos")setOrderTab("dados")
    if(next[0]!==branch){
      allocationRequest.current?.abort();allocationRequest.current=null;setRateioLoading(false)
      setBranchRows([]);setNetworkTargets({});setRateioError("")
      const params=new URLSearchParams(window.location.search)
      params.set("filial",next[0])
      params.delete("selecionados")
      window.history.replaceState(null,"","/compras/novo-pedido?"+params.toString())
    }
    return true
  }
  async function sendBatch() {
    if(!batchCanSubmit||!batchPlan.ok||!selectedSupplier||!batchReview||batchSaved.length||inFlight.current||operationRequest.current)return
    if(!reviewPriceDeviations())return
    const drafts=batchPlan.orders.map(order=>{
      const purchaseLines=order.items.map(line=>({line,entry:entries.find(x=>x.p.produto_cod===line.code)!}))
      const exp=purchaseLines.some(({entry})=>purchaseCatalogExpenseKind(entry.p)!==null)
      const finalidade=resolvePurchaseOrderPurpose(selectedPurpose,exp,purchaseLines.some(({entry})=>entry.isMerchandise))
      return {branch:order.branch,notes:notes.trim()||null,items:purchaseLines.map(({line,entry},index)=>({
        ...(index===0?{cabecalho_web:{data_pedido:baseDate,finalidade,venda_casada:tiedSale,...((exp||purchaseNeedsCostCenter(finalidade))&&costCenter?{centro_custo:costCenter}:{}),fornecedor_codigo:selectedSupplier.codigo,...(validSeller?{vendedor_fornecedor:validSeller}:{}),
         transportadora:carrier,endereco_entrega:"",informacoes_fiscais:taxNotes,parcelas:effectiveInstallments,
         primeira:installmentSummary?.firstDays==null?"":String(installmentSummary.firstDays),intervalo:installmentSummary?.intervalDays==null?"":String(installmentSummary.intervalDays),
         condicao_digitada:paymentTerms,data_entrega_digitada:deliveryDate}}:{}),
        produto_codigo:line.code,quantidade:line.qty,custo_unitario:entry.cost,desconto_percentual:pct,
        descricao:entry.p.descricao?.slice(0,180)??null,marca:entry.p.marca?.slice(0,100)??null,
        fornecedor:selectedSupplier.nome.slice(0,150),comprador:(comprador.trim()||compradorProposto).slice(0,120),
        frete,condicao_pagamento:termos.slice(0,120),prazo_entrega_dias:Number(prazoEntrega),chegada_prevista:chegadaEstimada,
        rateio_filiais:null,
      }))}
    })
    const payload=JSON.stringify(drafts)
    if(batchPending.current&&batchPending.current.payload!==payload){
      setNotice("Uma tentativa anterior pode ter sido registrada. Confira Pedidos web; não reenvie com outros dados.");return
    }
    batchPending.current??={payload,ids:Object.fromEntries(drafts.map(d=>[d.branch,crypto.randomUUID()]))}
    const ids=batchPending.current.ids
    inFlight.current=true;setSaving(true);setNotice("")
    try{
      const result=await submitPurchaseBatch(drafts.map(d=>({...d,request:ids[d.branch]})),buyerMode)
      if(!result.ok){if(!result.retry)batchPending.current=null;setNotice(result.message);return}
      retirePrepAfterSend();setBatchSaved(result.orders);setBatchReview(false)
    }catch{setNotice("Não foi possível confirmar o lote. Tente novamente sem alterar os dados.")}
    finally{inFlight.current=false;setSaving(false)}
  }
  async function operatePrep(action:"salvar"|"carregar"|"descartar",id?:string){
    if(!orderEntry||inFlight.current||saving||prepBusy||testMode)return
    const client=createSupabaseBrowserClient()
    if(!client){setNotice("Conexão indisponível. O rascunho não foi alterado.");return}
    if(action==="descartar"&&!window.confirm("Descartar este rascunho incompleto? Nenhum pedido enviado será afetado."))return
    if(action==="carregar"&&(selectedProducts.length||fornecedor||notes||paymentTerms)&&
       !window.confirm("Substituir o preenchimento atual pelo rascunho selecionado?"))return
    const saveId=action==="salvar"?(prepKey.current?.branch===branch?prepKey.current.id:crypto.randomUUID()):id
    if(!saveId)return
    let snapshot:PurchaseWorkInProgress|undefined
    if(action==="salvar"){
      snapshot={v:1,destinos:destination as PurchaseWorkInProgress["destinos"],
       itens:selectedProducts.map(({product:p})=>({produto_cod:p.produto_cod,descricao:p.descricao?.slice(0,300)??null,marca:p.marca?.slice(0,200)??null,
        fornecedor:p.fornecedor?.slice(0,200)??null,grupo_subgrupo:p.grupo_subgrupo?.slice(0,200)??null,linha:p.linha})),
       quantidades:Object.fromEntries(selectedProducts.map(({product:p})=>[p.produto_cod,quantities[p.produto_cod]??""])),
       custos:Object.fromEntries(selectedProducts.map(({product:p})=>[p.produto_cod,costs[p.produto_cod]??String(p.ultimo_custo??"")])),
       lote:batchQty,dados:{fornecedor,vendedor_fornecedor:seller,codigo:supplierCode,comprador,pagamento:paymentTerms,prazo:prazoEntrega,data:deliveryDate,
        frete,transportadora:carrier,endereco:branch==="REDE"?address:"",observacoes:notes,fiscal:taxNotes,desconto:discount,finalidade:selectedPurpose,centro_custo:costCenter,venda_casada:tiedSale,valores:declaredCosts}}
      if(prepKey.current?.id!==saveId)prepKey.current={id:saveId,branch}
    }
    inFlight.current=true;setPrepBusy(true);setNotice("")
    try{
      const {data,error}=await client.rpc("compras_rascunho_preparo",{p_acao:action,p_filial:branch,p_id:saveId,p_dados:snapshot??null})
      if(error)throw Error(error.message)
      if(action==="carregar"){
        const parsed=purchaseWorkInProgress.safeParse(data)
        if(!parsed.success||parsed.data.destinos[0]!==branch||parsed.data.destinos.some(code=>!destinationBranches.some(option=>option.code===code)))throw Error()
        const d=parsed.data,fields=d.dados
        const restoredAllocations=Object.fromEntries(d.itens.map(i=>{
          const allocated=Object.fromEntries(Object.entries(d.lote[i.produto_cod]??{}).filter(([code])=>d.destinos.some(b=>b===code)))
          return [i.produto_cod,Object.keys(allocated).length?allocated:{[d.destinos[0]]:""}]
        }))
        setDestination(d.destinos);setBatchReview(false);setBatchTab(null);setBatchQty(d.destinos.length>1?restoredAllocations:{})
        setSelectedProducts(d.itens.map(i=>({scope:"rascunho",product:{...i,estoque_qtde:null,pedido_pendente_qtde:null,venda_qtde_90d:null,
          venda_valor_90d:null,cmv_90d:null,ultimo_custo:null,preco_venda_medio:null}})))
        setQuantities(d.quantidades);setCosts(d.custos);setInspectedCode(d.itens[0]?.produto_cod??null);setBranchRows([]);setRateioError("")
        setFornecedor(fields.fornecedor);setSupplierRecord(null);setSupplierCode(fields.codigo);setComprador(fields.comprador);setPaymentTerms(fields.pagamento)
        setPrazoEntrega(fields.prazo);setDeliveryDate(fields.data);setFrete(fields.frete==="FOB"?"FOB":"CIF");setCarrier(fields.transportadora);setAddress(fields.endereco)
        setSeller(fields.vendedor_fornecedor);setNotes(fields.observacoes);setTaxNotes(fields.fiscal);setDiscount(fields.desconto);setSelectedPurpose(restorePurchaseOrderPurpose(fields.finalidade));setDeclaredCosts(fields.valores);setCostCenter(readPurchaseCostCenter(fields.centro_custo));setTiedSale(fields.venda_casada)
        prepKey.current={id:saveId,branch,updatedAt:prepList?.rows?.find(row=>row.id===saveId)?.atualizado_em};setOrderTab("dados");setNotice("Rascunho retomado. Confira a entrega e os preços antes de enviar.")
      }else if(action==="descartar"){
        if(prepKey.current?.id===saveId)prepKey.current=null
        setPrepReload(v=>v+1);setNotice("Rascunho descartado. Nenhum pedido foi alterado.")
      }else{
        prepKey.current={id:saveId,branch,updatedAt:typeof data?.atualizado_em==="string"?data.atualizado_em:undefined}
        setPrepReload(v=>v+1);setNotice("Rascunho salvo na sua conta. Nenhum pedido enviado ou numerado.")
      }
    }catch(err){if(action==="salvar"&&err instanceof Error&&err.message.startsWith("Limite de 30")){setNotice(err.message);return}
      setNotice(action==="salvar"?"Não consegui confirmar a gravação. Tente salvar novamente sem fechar a tela.":"Não foi possível acessar este rascunho. O formulário atual foi mantido.")}
    finally{inFlight.current=false;setPrepBusy(false)}
  }
  function retirePrepAfterSend(){
    const prep=prepKey.current
    prepKey.current=null
    if(!prep?.updatedAt||prep.branch!==branch)return
    const client=createSupabaseBrowserClient()
    if(client)void client.rpc("compras_rascunho_preparo",{p_acao:"descartar",p_filial:branch,p_id:prep.id,p_dados:{esperado:prep.updatedAt}})
      .then(()=>undefined,()=>undefined)
  }
  async function saveDraft(operational=false) {
    if(batchActive||batchPending.current)return
    if(missingAddress){setNotice("O endereço de entrega da filial não está disponível.");return}
    if(expenseNeedsBranch){setNotice("Selecione a filial para registrar serviços ou materiais de despesa.");return}
    if (!orderEntry || savedOrder!==null || inFlight.current || saving || invalid || !validDiscount || !prazoValido || chosen.length === 0) return
    if(!parsedDeclaredCosts.ok){setNotice("Confira o valor em "+declaredCostLabels[parsedDeclaredCosts.field]+".");return}
    if(operational&&!canSubmit){setNotice("Confira os campos indicados no rodapé.");return}
    if(operational&&!reviewPriceDeviations())return
    const client=createSupabaseBrowserClient()
    if (!client) { setNotice("Conexão indisponível; nada foi salvo."); return }
    inFlight.current=true;setSaving(true);setNotice("")
    try {
      const itens=chosen.map(({p,qty,cost},index)=>{
        const rateio=allocation.find(a=>a.code===p.produto_cod)
        return {
          ...(orderEntry && index === 0 ? { cabecalho_web: {
            data_pedido: baseDate, finalidade: purpose, ...(operational||!expenseOrder||costCenter?{venda_casada:tiedSale}:{}), ...(expenseOrder&&costCenter?{centro_custo:costCenter}:{}), fornecedor_codigo: selectedSupplier?.codigo??"", ...(validSeller?{vendedor_fornecedor:validSeller}:{}), transportadora: carrier, endereco_entrega: deliveryAddresses&&branch!=="REDE"?"":address,
            informacoes_fiscais: taxNotes, ...(Object.keys(parsedDeclaredCosts.costs).length?{custos_informados_centavos:parsedDeclaredCosts.costs}:{}), parcelas: effectiveInstallments, primeira: installmentSummary?.firstDays==null?"":String(installmentSummary.firstDays),
            intervalo: installmentSummary?.intervalDays==null?"":String(installmentSummary.intervalDays), condicao_digitada: paymentTerms, data_entrega_digitada: deliveryDate,
          }} : {}),
          produto_codigo:p.produto_cod,quantidade:qty,custo_unitario:cost,desconto_percentual:pct,
          // Persistidos junto à cotação, sem alterar a validação de custos do banco.
          descricao:p.descricao?.slice(0,180)??null,
          marca:p.marca?.slice(0,100)??null,
          fornecedor:fornecedorProposto.slice(0,150),
          comprador:(comprador.trim()||compradorProposto).slice(0,120),
          frete,condicao_pagamento:termos.slice(0,120),
          prazo_entrega_dias:Number(prazoEntrega),
          chegada_prevista:chegadaEstimada||null,
          rateio_filiais:rateio?.parts??null,
        }
      })
      if (buyerMode) {
        const vendor = selectedSupplier?.codigo
        if (!vendor || !chegadaEstimada) {setNotice("Selecione o fornecedor da filial e informe a entrega prevista.");return}
        const args = {p_filial:branch,p_fornecedor:vendor,p_frete:frete,p_condicao:termos,p_entrega:chegadaEstimada,
          p_observacao:notes.trim()||null,p_enviar:operational,p_itens:itens.map(i=>({
            codigo:i.produto_codigo,quantidade:i.quantidade,custo:i.custo_unitario,desconto:i.desconto_percentual,cabecalho_web:i.cabecalho_web
          }))}
        const payload=JSON.stringify(args)
        if(operationRequest.current && operationRequest.current.payload!==payload){setNotice("Confira a tentativa anterior em Pedidos web antes de alterar o pedido.");return}
        operationRequest.current??={key:crypto.randomUUID(),payload}
        const {data,error}=await buyerQuery("compras_comprador_gravar",{...args,p_requisicao:operationRequest.current.key})
        if(error){
          if(buyerOrderRetryMayHaveSaved(error.code,error.message)){
            setNotice("Não foi possível confirmar o pedido. Repita sem alterar os dados ou confira em Pedidos web.")
          }else{operationRequest.current=null;setNotice(error.message)}
          return
        }
        if(operational){retirePrepAfterSend();setSavedOrder({ok:true,test:false,status:"EM_ANALISE",reasons:[],cotacao_id:Number(data),pedido_id:null})}
        else {operationRequest.current=null;setNotice("Rascunho #"+data+" salvo.");router.refresh()}
        return
      }
      if(operational){
        const payload=JSON.stringify({branch,itens,observacao:notes.trim()||null})
        if(operationRequest.current&&operationRequest.current.payload!==payload){setNotice("Existe uma tentativa anterior com outros dados. Confira a lista de pedidos antes de iniciar outra operação.");return}
        operationRequest.current??={key:crypto.randomUUID(),payload}
        const result=await decideNewPurchaseOrder({request:operationRequest.current.key,branch,items:itens,notes:notes.trim()||null})
        if(!result.ok){if(!result.retry)operationRequest.current=null;setNotice(result.message);return}
        retirePrepAfterSend();setSavedOrder(result)
        return
      }
      const {data,error}=await client.rpc("fn_compras_salvar_cotacao_rascunho",{
        p_filial:branch,p_itens:itens,p_observacao:notes.trim()||null,
      })
      if (error) {setNotice(error.code==="42501"?"Seu perfil não é Master ativo.":"Não foi possível salvar; confira os valores e tente novamente.");return}
      setNotice("Rascunho #"+String(data)+" salvo no Supabase. Nenhum pedido foi enviado ao SISCOM.")
      router.refresh()
    } catch { setNotice("Falha na conexão. Confirme a lista de rascunhos antes de repetir.") }
    finally {inFlight.current=false;setSaving(false)}
  }
  async function resumeDraft(id: number) {
    if (inFlight.current || saving) return
    if ((selectedProducts.length || fornecedor || comprador || notes || carrier || address || supplierCode || taxNotes || Object.values(declaredCosts).some(v=>v.trim()) || paymentTerms || deliveryDate || selectedPurpose) &&
        !window.confirm("Substituir o preenchimento atual pelo rascunho selecionado?")) return
    const client = createSupabaseBrowserClient()
    if (!client) { setNotice("Conexão indisponível."); return }
    inFlight.current = true
    setSaving(true)
    try {
      const {data,error} = buyerMode ? await buyerQuery("compras_comprador_rascunho",{p_id:id}) : await client.rpc("fn_compras_cotacao_rascunho_detalhar_238",{p_id:id})
      if (error || data?.filial !== branch || !Array.isArray(data.itens) || !data.itens.length) throw new Error()
      const restored: typeof selectedProducts = []
      const nextQty: Record<string,string> = {}, nextCosts: Record<string,string> = {}
      const first = data.itens[0]
      for (const item of data.itens) {
        const code = String(item.produto_codigo)
        if (Number(item.desconto_percentual) !== Number(first.desconto_percentual)) throw new Error()
        let product = products.find(p => p.produto_cod === code)
        if (!product) {
          const result = buyerMode ? await buyerQuery("compras_comprador_catalogo",{p_busca:code,p_filial:purchaseCatalogBranch(branch),p_limite:50}) : await client.rpc("fn_compras_atendimento_catalogo",{p_busca:code,p_filial:purchaseCatalogBranch(branch),p_limite:50})
          if (result.error) throw new Error()
          product = (result.data as AttendanceProduct[] | null)?.find(p => p.produto_cod === code)
        }
        if (!product) throw new Error()
        restored.push({product:cass?{...product,estoque_qtde:null,pedido_pendente_qtde:null,venda_qtde_90d:null,venda_valor_90d:null,cmv_90d:null,ultimo_custo:null,preco_venda_medio:null}:product,scope:branch,meta:initialBranchContext?ddeMetas.find(m => m.produto_codigo === code):undefined,projectedCost:projectedCosts.find(p => p.code === code && p.group === product.grupo_subgrupo)})
        nextQty[code] = String(item.quantidade)
        nextCosts[code] = String(item.custo_unitario)
      }
      const header = first.cabecalho_web ?? {}
      prepKey.current=null
      setSeller(readSupplierSalesperson(header.vendedor_fornecedor));setSelectedPurpose(restorePurchaseOrderPurpose(header.finalidade));setCostCenter(readPurchaseCostCenter(header.centro_custo));setTiedSale(header.venda_casada===true)
      setSelectedProducts(restored); setQuantities(nextQty); setCosts(nextCosts)
      setInspectedCode(restored[0].product.produto_cod)
      setFornecedor(first.fornecedor === "Fornecedor a confirmar" ? "" : first.fornecedor ?? "")
      setComprador(first.comprador ?? ""); setDiscount(String(first.desconto_percentual ?? 0))
      setFrete(first.frete==="FOB"?"FOB":"CIF"); setPrazoEntrega(String(first.prazo_entrega_dias ?? 7))
      setPaymentTerms(header.condicao_digitada || first.condicao_pagamento || "")
      setDeliveryDate(header.data_entrega_digitada || first.chegada_prevista || "")
      setNumeroParcelas(header.parcelas ?? "1"); setPrimeiraParcela(header.primeira ?? "90"); setIntervaloParcelas(header.intervalo ?? "30")
      setSupplierRecord(null); setSupplierCode(header.fornecedor_codigo ?? ""); setCarrier(header.transportadora ?? "")
      setAddress(header.endereco_entrega ?? ""); setTaxNotes(header.informacoes_fiscais ?? ""); setDeclaredCosts(restoreDeclaredCosts(header))
      setNotes(data.observacao ?? ""); setBranchRows([]); setRateioError("")
      setNotice("Rascunho #" + id + " carregado. Salvar novamente cria uma nova versão.")
    } catch { setNotice("Não foi possível recuperar todos os itens e condições deste rascunho. O preenchimento atual foi preservado.") }
    finally { inFlight.current = false; setSaving(false) }
  }
  const supplierForProducts=!cass&&!buyerMode?selectedSupplier:null
  const supplierKey=supplierForProducts?branch+":"+supplierForProducts.codigo:null
  const supplierField = <SupplierPicker branch={branch} label="Fornecedor confirmado" value={fornecedor}
    selected={selectedSupplier??trustedSupplier} initial={suppliers}
    onChange={(value,row)=>{
      const match=row??resolveOrderSupplier(value,suppliers)
      if(match?.codigo!==(selectedSupplier?.codigo??supplierCode))setSeller("")
      setFornecedor(match&&row?match.nome:value);setSupplierRecord(match);setSupplierCode(match?.codigo??"")
    }}/>
  const buyerField = <label className="text-xs text-slate-300"><span className="novo-pedido-field-caption">Comprador</span>
    <input value={comprador} onChange={e=>setComprador(e.target.value)} maxLength={100} placeholder="Padrão por linha da Zacarini" className="erp-field mt-2 w-full px-3"/>
  </label>
  const discountField = <label className="text-xs text-slate-300"><span className="novo-pedido-field-caption">Desconto negociado (%)</span>
    <input type="number" step="0.01" min="0" max="100" value={discount} onChange={e=>setDiscount(e.target.value)} className="erp-field mt-2 w-full px-3"/>
  </label>
  const deliveryDaysField = <label className="text-xs text-slate-300">Prazo de entrega (dias)
    <input type="number" min="0" max="365" value={prazoEntrega} onChange={e=>{setPrazoEntrega(e.target.value);if(orderEntry)setDeliveryDate("")}} className="erp-field mt-2 w-full px-3"/>
  </label>
  const installmentsField = <label className="text-xs text-slate-300"><span className="novo-pedido-field-caption">Nº de parcelas</span>
    <input type="number" min="1" max="10" value={effectiveInstallments}
      readOnly={orderEntry} onChange={e=>setNumeroParcelas(e.target.value)} className="erp-field mt-2 w-full px-3"/>
  </label>
  const firstInstallmentField = <label className="text-xs text-slate-300">Primeira parcela após entrega (dias)
    <input type="number" min="0" max="3650" value={primeiraParcela} onChange={e=>setPrimeiraParcela(e.target.value)} className="erp-field mt-2 w-full px-3"/>
  </label>
  const installmentIntervalField = <label className="text-xs text-slate-300"><span className="novo-pedido-field-caption">Intervalo entre parcelas (dias)</span>
    {orderEntry
      ? <input type="text" value={intervalLabel} readOnly className="erp-field mt-2 w-full px-3" placeholder="Pela condição de pagamento"/>
      : <input type="number" min="0" max="3650" value={intervaloParcelas} onChange={e=>setIntervaloParcelas(e.target.value)} className="erp-field mt-2 w-full px-3"/>}
  </label>
  const averagePaymentField = <label className="text-xs text-slate-300"><span className="novo-pedido-field-caption">Prazo médio (dias)</span>
    <input type="text" value={installmentSummary?.averageDays == null ? "" : installmentSummary.averageDays.toLocaleString("pt-BR", {maximumFractionDigits:2})} readOnly className="erp-field mt-2 w-full px-3" placeholder="—"/>
  </label>
  const termsField = <div><label className="text-xs text-slate-300"><span className="novo-pedido-field-caption">{orderEntry ? "Condição de pagamento" : "Condição especial (sobrescreve os prazos acima)"}</span>
    <input value={paymentTerms} onChange={e=>setPaymentTerms(e.target.value)} maxLength={100} className="erp-field mt-2 w-full px-3" placeholder="Ex.: 30/60/90 ou ent/30/60" aria-describedby={orderEntry?"novo-pedido-parcelas-ajuda":undefined} /></label>
    {orderEntry&&<span id="novo-pedido-parcelas-ajuda" className="mt-1 block text-xs text-muted-foreground">
      {installmentSummary?.needsSchedule ? "Quantidade identificada. Informe os prazos de cada parcela, separados por barras." :
        installmentSummary ? "As parcelas, o intervalo e o prazo médio são calculados pela condição de pagamento." : "Informe os prazos em dias separados por barras, como 30/60/90."}
    </span>}
  </div>
  const declaredCostField=(key:keyof DeclaredCostInput)=><label key={key} className="text-xs">{declaredCostLabels[key]}
    <input inputMode="decimal" className="erp-field mt-2 w-full px-3" placeholder="Opcional" maxLength={20}
      aria-invalid={!parsedDeclaredCosts.ok&&parsedDeclaredCosts.field===key}
      value={declaredCosts[key]} onChange={e=>setDeclaredCosts(old=>({...old,[key]:e.target.value}))}/>
  </label>
  const shippingField = <label className="text-xs text-slate-300">Modalidade de frete
    <select value={frete} onChange={e=>setFrete(e.target.value)} className="erp-field mt-2 w-full px-3">
      <option value="CIF">CIF</option><option value="FOB">FOB</option>{!orderEntry&&<option value="A negociar">A negociar</option>}
    </select>
  </label>
  const deliveryDateField = <label className="text-xs text-slate-300">{orderEntry ? "Data prevista de entrega" : "Chegada prevista (opcional)"}
    <input type="date" value={orderEntry?(chegadaEstimada??""):deliveryDate} onChange={e=>setDeliveryDate(e.target.value)} className="erp-field mt-2 w-full px-3"/>
  </label>
  const displayedEntries=batchActive?entries.filter(({p})=>Object.hasOwn(batchQty[p.produto_cod]??{},entryBranch)):entries
  const displayedTotal=displayedEntries.reduce((total,{p,cost})=>{
    const quantity=Number(batchQty[p.produto_cod]?.[entryBranch])
    return cost!==null&&cost>0&&Number.isSafeInteger(quantity)&&quantity>0&&validDiscount?total+purchaseBatchLineCents(quantity,cost,pct):total
  },0)/100
  const inspected = displayedEntries.find(row => row.p.produto_cod === inspectedCode) ?? displayedEntries[0]

  const activeCode = orderEntry ? inspected?.p.produto_cod : undefined
  const [history,setHistory] = useState<{code:string; branch:string; sales:number|null; failed:boolean} | null>(null)
  useEffect(() => {
    if (!activeCode||entryBranch===CASSILANDIA_PURCHASE_BRANCH) return
    let current = true
    async function readHistory(code:string) {
      try {
        const client = createSupabaseBrowserClient()
        if (!client) throw new Error()
        const {data,error} = buyerMode ? await buyerQuery("compras_comprador_historico",{p_filial:entryBranch,p_codigo:code}) : await client.rpc("fn_compras_historico_item_web",{p_filial:entryBranch,p_codigo:code})
        if (error) throw error
        const row = data?.[0]
        if (current) setHistory({code,branch:entryBranch,sales:num(row?.vendas_30d),failed:false})
      } catch {
        if (current) setHistory({code,branch:entryBranch,sales:null,failed:true})
      }
    }
    void readHistory(activeCode)
    return () => { current=false }
  },[entryBranch,activeCode,buyerMode])
  const itemHistory = history?.code === activeCode && history?.branch===entryBranch ? history : null

  if(needOnly)return <section className="erp-surface overflow-hidden rounded-xl border">
    <div className="p-4"><h2 className="font-bold">Necessidade de reposição · resultados da busca</h2><p className="mt-1 text-xs text-muted-foreground">Sugestões atuais do motor de atendimento, com vendas médias de 90 dias. São estimativas, não autorização. Fonte ausente não vira zero.</p></div>
    <div className="overflow-x-auto"><table className="erp-table w-full min-w-[800px] text-sm"><thead><tr>{["Produto / fornecedor","Estoque","Em pedido","Venda/dia","DDE alvo","Sugestão","Ação"].map(h=><th key={h} className="p-3 text-left">{h}</th>)}</tr></thead><tbody>{entries.filter(x=>x.isMerchandise).sort((a,b)=>(b.suggest??-1)-(a.suggest??-1)).map(x=><tr key={x.p.produto_cod}><td className="p-3"><strong>{x.p.produto_cod} · {x.p.descricao}</strong><p className="text-xs text-muted-foreground">{x.p.fornecedor??"Fornecedor a confirmar"}</p></td>{[x.stock,x.pending,x.sales,x.target,x.suggest].map((v,i)=><td key={i} className="p-3 tabular-nums">{v===null?"—":qtyFmt.format(v)}</td>)}<td className="p-3"><Link className="font-semibold underline" href={"/compras/novo-pedido?"+new URLSearchParams({filial:branch,busca:x.p.produto_cod})}>Montar pedido</Link></td></tr>)}</tbody></table></div>
    {!entries.some(x=>x.isMerchandise)&&<p className="p-4 text-sm text-muted-foreground">Nenhuma mercadoria encontrada.</p>}
  </section>
  if(orderEntry&&savedOrder!==null) return <section className="erp-surface rounded-2xl p-8 text-center" role="status">
    <h2 className="text-2xl font-bold">{internalOrderLabels[savedOrder.status]}</h2>
    <PurchasePortalNumber id={savedOrder.cotacao_id} internalId={savedOrder.pedido_id}/>
    {savedOrder.reasons.length>0&&<ul className="mt-3 text-sm">{savedOrder.reasons.map(reason=><li key={reason}>{internalReasonLabels[reason]}</li>)}</ul>}
    <p className="mt-3 text-sm text-muted-foreground">Não houve reserva financeira nem envio ao SISCOM ou ao fornecedor.</p>
    <Link href={(buyerMode?"/compras/comprador/pedidos?busca=":"/compras/pedidos-web?busca=")+savedOrder.cotacao_id} className="mt-4 inline-block text-sm font-semibold underline">Consultar situação em Pedidos web</Link>{" "}
    <button type="button" className="mt-6 rounded-xl bg-primary px-6 py-3 text-sm font-bold text-primary-foreground" onClick={()=>{prepKey.current=null;setOrderTab("dados");setSelectedProducts([]);setQuantities({});setCosts({});setAcknowledgedPrices(new Set());setInspectedCode(null);setBranchRows([]);setRateioError("");setFornecedor("");setSupplierCode("");setSupplierRecord(null);setSeller("");setComprador("");setCarrier("");setAddress("");setTaxNotes("");setDeclaredCosts(emptyDeclaredCosts);setSelectedPurpose("");setNotes("");setFrete("CIF");setDiscount("0");setPaymentTerms("");setPrazoEntrega("7");setNumeroParcelas("1");setPrimeiraParcela("90");setIntervaloParcelas("30");setDeliveryDate("");operationRequest.current=null;setNotice("");setSavedOrder(null);router.refresh()}}>Criar outro pedido</button>
  </section>

  const draftsList=drafts.length>0&&<div className="mt-5 border-t border-white/10 pt-4"><h3 className="text-xs font-bold text-slate-200">Últimos rascunhos salvos</h3><div className="mt-3 flex flex-wrap gap-2">{drafts.map(d=><div key={d.id} className="rounded-lg border border-white/10 bg-[#071625] p-3 text-xs"><p className="font-bold text-cyan-200">#{d.id} · {d.filial}</p><p className="mt-1">{money.format(Number(d.total))} · {d.itens_count} item(ns)</p><p className="mt-1 text-[11px] text-slate-400">{new Date(d.criado_em).toLocaleString("pt-BR",{timeZone:"America/Campo_Grande"})}</p>{!orderEntry&&<Link href={`/compras/atendimento/rascunho/${d.id}`} className="mt-2 inline-flex text-xs font-bold text-cyan-300 underline">Conferir itens e valores</Link>}{orderEntry && d.filial === branch && <button type="button" disabled={saving} onClick={()=>void resumeDraft(d.id)} className="ml-3 text-xs font-bold underline">Retomar rascunho</button>}</div>)}</div></div>
  const rateioPanel=branch==="REDE"&&chosen.length>0&&<div className="erp-surface rounded-2xl p-6">
      <div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-lg font-bold text-white">Rateio entre as seis filiais</h2><p className="mt-2 text-xs leading-6 text-slate-400">Conforme Atendimento Fornecedor!AW:BB e AP:AU: prioridade pela necessidade, estoque, pendências e participação nas vendas, com arredondamento cumulativo sem sobras.</p></div><button type="button" onClick={loadRateio} disabled={rateioLoading} className="rounded-xl border border-cyan-400/30 bg-cyan-400/10 px-4 py-2 text-xs font-bold text-cyan-100 disabled:opacity-40">{rateioLoading?"Consultando...":"Calcular rateio"}</button></div>
      {rateioError&&<p role="alert" className="mt-3 text-xs text-amber-200">{rateioError}</p>}
      {branchRows.length>0&&<div className="mt-5 overflow-x-auto"><table className="min-w-[720px] w-full text-xs"><thead className="text-left text-[11px] uppercase text-slate-400"><tr>{["SKU","Total","BDS","CG","RIO","CX","PG","AN","Conferência"].map(x=><th key={x} className="p-2">{x}</th>)}</tr></thead><tbody className="divide-y divide-white/10">{allocation.map(a=><tr key={a.code}><td className="p-2 font-bold text-cyan-200">{a.code}</td><td className="p-2">{a.qty}</td>{a.parts? a.parts.map((n,i)=><td key={i} className="p-2">{n}</td>):<td colSpan={7} className="p-2 text-amber-200">Sem fonte suficiente para rateio</td>}<td className="p-2">{a.parts&&a.parts.reduce((x,y)=>x+y,0)===a.qty?"✔ Confere":"Pendente"}</td></tr>)}</tbody></table></div>}
    </div>
  const conferencePanel=<div className="erp-surface rounded-2xl p-6">
      <h2 className="flex items-center gap-2 text-lg font-bold text-white"><CircleHelp className="text-cyan-300"/> Conferência do pedido</h2>
      {!chosen.length?<p className="mt-3 text-sm text-slate-400">Informe quantidades na grade para montar a simulação.</p>:<>
        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          <div className="rounded-xl border border-white/10 p-4"><p className="text-[11px] text-slate-400">Quantidade</p><p className="mt-2 text-xl font-bold">{units}</p></div>
          <div className="rounded-xl border border-white/10 p-4"><p className="text-[11px] text-slate-400">Total a custo negociado</p><p className="mt-2 text-xl font-bold">{money.format(amount)}</p></div>
          <div className="rounded-xl border border-white/10 p-4"><p className="text-[11px] text-slate-400">Condição financeira</p><p className="mt-2 text-sm font-bold">{forecast?.status==="projetado"?"Parcelas simuladas":forecast?.status==="isento"?"Sem cobrança":"Conferir condições"}</p></div>
        </div>
        {forecast?.installments.length?<div className="mt-4 flex flex-wrap gap-2">{forecast.installments.map(p=><div key={p.number} className="rounded-lg border border-cyan-300/20 bg-cyan-400/5 p-3 text-xs"><p className="text-slate-400">Parcela {p.number} · {p.dueDate}</p><p className="mt-1 font-bold text-cyan-200">{money.format(p.amount)}</p></div>)}</div>:null}
        {invalid&&<div role="alert" className="mt-4 flex items-start gap-2 rounded-xl border border-amber-400/20 bg-amber-400/10 p-4 text-xs text-amber-100"><AlertTriangle size={16}/> Revise as quantidades, os custos e a classificação dos produtos antes de continuar.</div>}
        {forecast?.status==="conferir"&&<div role="alert" className="mt-4 text-xs text-amber-200">{forecast.issue}</div>}

        {orderEntry&&showFinancialDecision&&initialBranchContext&&<section aria-label="Simulação automática da OTB" className="mt-5 space-y-4 rounded-xl border border-border p-4">
          <div className="flex flex-wrap items-start justify-between gap-3"><div><h3 className="font-bold">Decisão automática · simulação OTB</h3><p className="mt-1 text-xs text-muted-foreground">Verba calculada do comprador (90%), giro e caixa por vencimento. Sem autorização nem reserva financeira.</p></div><span className="rounded-lg border px-3 py-2 text-sm font-bold">{autoDecision.state==="passaria"?"Passaria nas regras":autoDecision.state==="bloquearia"?"Bloquearia · regra não atendida":"Exige análise · dados pendentes"}</span></div>
          {decisionReference&&<><p className="text-xs text-muted-foreground">Competência {decisionReference.month.slice(0,7)} · valores indicativos, não homologados</p><div className="overflow-x-auto"><table className="erp-table w-full min-w-[640px] text-xs"><thead><tr>{["Linha","Verba comprador","Compromissos web","Saldo indicativo","Pedido","Após pedido"].map(h=><th key={h} className="p-2 text-left">{h}</th>)}</tr></thead><tbody>{decisionReference.lines.filter(l=>testLines.includes(l.line)).map(l=><tr key={l.line}><td className="p-2">{l.line}</td>{[l.budget,l.committed,l.available,lineSpent(l.line),l.available-lineSpent(l.line)].map((v,i)=><td key={i} className="p-2 tabular-nums">{money.format(v)}</td>)}</tr>)}</tbody></table></div></>}
          <div className="grid gap-2">{autoDecision.checks.validacoes.map(c=><p key={c.celula} className="rounded-lg border p-3 text-xs"><strong>{c.celula} · {c.estado==="ok"?"Atende":c.estado==="erro"?"Não atende":c.estado==="pendente"?"Pendente":"Não se aplica"}</strong> — {c.texto}</p>)}</div>
          <div className="text-xs"><h4 className="font-semibold">Cobertura estimada por produto (venda histórica de 90 dias)</h4><div className="mt-2 overflow-x-auto"><table className="erp-table w-full min-w-[520px]"><thead><tr>{["Produto","DDE atual + pedidos","DDE após compra","DDE meta"].map(h=><th key={h} className="p-2 text-left">{h}</th>)}</tr></thead><tbody>{chosen.map(x=>{const before=x.sales!==null&&x.sales>0&&x.stock!==null&&x.pending!==null?(x.stock+x.pending)/x.sales:null;return <tr key={x.p.produto_cod}><td className="p-2">{x.p.produto_cod}</td><td className="p-2">{before===null?"—":qtyFmt.format(before)}</td><td className="p-2">{before===null||!x.sales?"—":qtyFmt.format(before+x.qty/x.sales)}</td><td className="p-2">{x.target??"—"}</td></tr>})}</tbody></table></div><p className="mt-2 text-muted-foreground">Indicador consultivo; não cria uma regra adicional de bloqueio sem homologação.</p></div>
          {autoDecision.warnings.length>0&&<div className="space-y-1 text-xs text-amber-500">{autoDecision.warnings.map(w=><p key={w}>{w}</p>)}</div>}
          <p className="text-xs text-muted-foreground">O servidor reavalia as fontes no registro. Aprovação interna não é autorização financeira.</p>
        </section>}
        {!orderEntry && <section className="mt-5 rounded-xl border border-amber-400/30 bg-amber-400/[.06] p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div><h3 className="text-sm font-bold text-amber-100">Conferência financeira com premissas manuais</h3><p className="mt-1 text-[11px] text-slate-300">Use apenas para simular condições diferentes dos dados reais do Supabase.</p></div>
            <button type="button" aria-pressed={testMode} onClick={()=>setTestMode(old=>!old)} className="rounded-lg border border-amber-400/40 bg-amber-300/10 px-4 py-2 text-xs font-bold text-amber-100">{testMode?"Encerrar conferência de teste":"Ativar conferência financeira de teste"}</button>
          </div>
          {testMode&&<div role="status" aria-label="Conferência financeira de teste" className="mt-4 rounded-lg border border-amber-400/30 bg-[#1c1d20] p-4">
            <p className="text-xs font-bold text-amber-200">MODO DE TESTE — não autoriza pedidos, verba ou liberação financeira.</p>
            <p className="mt-1 text-[11px] text-slate-300">{manualMode?"Cenário carregado da tabela compartilhada do Supabase, com calendário datado e saldos por linha. Permanece sem aprovação real.":"Os campos abaixo são fictícios, locais à tela e não alteram o Supabase. O teto de caixa é repetido em cada vencimento apenas para simular K24; não substitui o calendário de 26 semanas da OTB."}</p>
            <div className="mt-3 flex flex-wrap items-center gap-3">
              <button type="button" onClick={()=>void loadManualInputsFromServer()} disabled={manualLoading} className="rounded-lg border border-cyan-400/40 bg-cyan-400/10 px-4 py-2 text-xs font-bold text-cyan-100 disabled:opacity-40">{manualLoading?"Consultando Supabase...":"Carregar entradas manuais"}</button>
              <button type="button" onClick={()=>setManualMode(false)} className="rounded-lg border border-white/20 px-4 py-2 text-xs font-bold text-slate-100">Usar exemplo editável</button>
              <Link href="/compras/entradas-manuais" className="text-xs font-semibold text-cyan-300 underline">Abrir tabela de entradas</Link>
            </div>
            {manualLoadError&&<p role="alert" className="mt-3 text-xs text-amber-200">{manualLoadError}</p>}
            {manualMode&&<p className="mt-3 text-[11px] text-cyan-100">Cenário manual: {competencia.slice(0,7)} · {branch} · {manualRows.filter(r=>r.competencia===competencia.slice(0,7)&&r.filial===branch).length} entrada(s) · sem aprovação real.</p>}
            {!manualMode&&<div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <label className="text-xs text-slate-200">Custo diário previsto (teste)
                <input type="number" min="0" step="0.01" value={testDailyCost} onChange={e=>setTestDailyCost(e.target.value)} className="erp-field mt-2 w-full px-3"/>
              </label>
              <label className="text-xs text-slate-200">Data de liberação (teste)
                <input type="date" value={testReleaseDate} onChange={e=>setTestReleaseDate(e.target.value)} className="erp-field mt-2 w-full px-3"/>
              </label>
              <label className="text-xs text-slate-200">Teto acumulado de caixa (teste)
                <input type="number" min="0" step="0.01" value={testAccumulatedCash} onChange={e=>setTestAccumulatedCash(e.target.value)} className="erp-field mt-2 w-full px-3"/>
              </label>
              {([1,2,3,4] as const).map(line=><label key={line} className="text-xs text-slate-200">Saldo da linha {line} (teste)
                <input type="number" min="0" step="0.01" value={testLineBudget[line]} onChange={e=>setTestLineBudget(old=>({...old,[line]:e.target.value}))} className="erp-field mt-2 w-full px-3"/>
              </label>)}
            </div>}
            {!testFinancialInputsValid&&<p role="alert" className="mt-3 text-xs text-amber-200">Revise as premissas: o custo diário deve ser positivo, e os saldos e a data precisam ser válidos.</p>}
          </div>}
        </section>}
        {!orderEntry&&<details open className="mt-5 rounded-xl border border-white/10 p-5">
          <summary className="cursor-pointer text-sm font-bold">Verificação de giro, caixa e verba</summary>
          {otbReference&&<div className="my-4 rounded-xl border border-slate-700 p-4"><h3 className="font-bold">Saldo por linha · referência OTB</h3>{otbReference.state==="indisponivel"?<p className="mt-2 text-xs text-amber-200">{otbReference.reason}</p>:<><p className="mt-2 text-xs text-amber-200">{otbReference.complete?"Cálculo automático compartilhado da OTB.":"Cobertura parcial; consulte os avisos antes de usar o saldo."} Valores do primeiro mês menos o pedido atual; venda casada não é presumida.</p><div className="mt-3 overflow-x-auto"><table className="erp-table w-full min-w-[680px] text-xs"><thead><tr>{["Linha","Saldo bruto","Gravado","Excesso","Saldo antes","Pedido atual","Saldo depois"].map(t=><th key={t} className="p-2 text-left">{t}</th>)}</tr></thead><tbody>{referenceRows.filter(r=>r.month===referenceMonth).map(r=><tr key={r.line}><td className="p-2">{r.line}</td>{[r.released+r.tiedSales,r.recorded,r.excess,r.balance,lineSpent(r.line),r.balance-lineSpent(r.line)].map((v,i)=><td key={i} className="p-2 tabular-nums">{money.format(v)}</td>)}</tr>)}</tbody></table></div><details className="mt-3 text-xs text-slate-400"><summary>Saldo dos três meses e limitações</summary>{referenceRows.map(r=><p key={r.month+"-"+r.line}>{r.month.slice(0,7)} · Linha {r.line}: {money.format(r.balance)}</p>)}{otbReference.warnings.map((w,i)=><p key={i}>{w}</p>)}</details></>}</div>}
         <p className="mt-1 text-[11px] leading-5 text-slate-400">K22 usa CMV projetado por SKU (AD63). K23 usa o primeiro mês com vencimento na projeção; K24 usa limite semanal calculado de 26 semanas. Parcelas fora desse horizonte ficam pendentes. Nenhuma conferência autoriza emissão. {testMode?"Resultados abaixo calculados somente com premissas de TESTE.":null}</p>
          <div className="mt-4 space-y-2">
            {conferencia.validacoes.map(c=><div key={c.celula} className="flex items-start gap-3 rounded-lg border border-white/10 px-3 py-2 text-xs">
              <span className="w-10 shrink-0 font-mono font-bold text-cyan-300">{c.celula}</span>
              <span className={c.estado==="erro"?"text-rose-300":c.estado==="pendente"?"text-amber-200":"text-emerald-200"}>{c.estado==="pendente"?"◷ ":null}{c.texto}</span>
            </div>)}
          </div>
          <div className="mt-4 border-t border-white/10 pt-4 text-sm font-bold">
            <span className={conferencia.podeGravar?"text-emerald-300":"text-amber-200"}>
              {testMode?(conferencia.podeGravar?"TESTE: as fórmulas permitiriam gravar — aprovação real bloqueada":"TESTE: revise as premissas; aprovação real bloqueada"):
                conferencia.decisao==="pode_gravar"?"✔ REGRAS K22–K26 ATENDIDAS — PODE GRAVAR":conferencia.decisao==="sem_itens"?"Digite as quantidades":"✖ REVISAR ANTES DE GRAVAR"}
            </span>
          </div>
        </details>}
        {!orderEntry&&mensagens&&<div className="mt-5 space-y-3 rounded-xl border border-cyan-300/20 bg-[#081e2f] p-4">
          <h3 className="text-sm font-bold text-cyan-200">Mensagens do pedido · AO6 / AW6 / AW8</h3>
          <p className="text-[11px] text-amber-200">Textos da negociação conforme os itens e as condições informados; o envio permanece sob controle do comprador.</p>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={()=>copiar(mensagens.whatsapp)} className="rounded-lg border border-cyan-400/30 bg-cyan-400/10 px-4 py-2 text-xs font-bold text-cyan-200">Copiar mensagem WhatsApp</button>
            <button type="button" onClick={()=>copiar(mensagens.email)} className="rounded-lg border border-cyan-400/30 bg-cyan-400/10 px-4 py-2 text-xs font-bold text-cyan-200">Copiar corpo do e-mail</button>
            <button type="button" onClick={()=>copiar(mensagens.subject)} className="rounded-lg border border-white/20 px-4 py-2 text-xs font-bold text-white">Copiar assunto</button>
          </div>
          <details className="text-xs text-slate-300"><summary className="cursor-pointer font-semibold">Ver prévia do WhatsApp e assunto do e-mail</summary><p className="mt-3 font-semibold text-cyan-100">{mensagens.subject}</p><pre className="mt-2 max-h-72 overflow-auto whitespace-pre-wrap rounded-lg bg-[#05101d] p-4 leading-6">{mensagens.whatsapp}</pre></details>
        </div>}
        <div className="mt-5 space-y-3 rounded-xl border border-cyan-300/20 bg-cyan-400/5 p-4">
          {!orderEntry && <label className="block text-xs font-semibold text-slate-300">Observações da negociação
            <textarea value={notes} onChange={e=>setNotes(e.target.value)} maxLength={500} rows={2} placeholder="Fornecedor, frete, carga, descontos ou próximos contatos..." className="erp-field mt-2 w-full resize-y px-3 py-2"/>
          </label>}
          <p className="basis-full text-xs leading-5 text-slate-400">{orderEntry ? "Registrar encaminha o pedido à análise do responsável. A previsão OTB não aprova a compra nem impede o registro." : "Simulação sem gravação. Para salvar um rascunho ou pedido interno, abra Novo pedido de compra."}</p>
          {!orderEntry&&notice&&<p role="status" className="text-xs text-cyan-100">{notice}</p>}
          {orderEntry && <p className="text-[11px] text-slate-400">Salvar rascunho não grava um pedido interno nem atualiza o SISCOM.</p>}
        </div>
        <div className="mt-5 flex items-start gap-2 rounded-xl border border-amber-400/20 bg-amber-400/10 p-4 text-xs leading-6 text-amber-100"><AlertTriangle size={18} className="shrink-0"/> {orderEntry?"A decisão é interna. Aguarde a liberação expressa do responsável antes de emitir ou enviar ao fornecedor.":"As regras K22–K27 verificam giro, caixa nos vencimentos e saldo da linha. Nenhuma conferência envia dados ao SISCOM."}</div>
      </>}
      {!orderEntry&&draftsList}
      {!orderEntry && <p className="mt-4 flex items-center gap-2 text-[11px] text-slate-500"><CheckCircle2 size={14}/> Consulta limitada, somente Master, nenhuma gravação de pedidos ou alterações no SISCOM · {branch}.</p>}
    </div>
  const orderTabs=[
    ["dados","Dados do pedido"],["transporte","Transporte / entrega"],["fiscal","Observações / impostos"],
    ["conferencia","Conferência"],["rascunhos","Rascunhos"],
    ...(branch==="REDE"&&!batchActive ? [["rateio","Rateio"]] : []),
    ...(supplierForProducts ? [["fornecedor","Análise do fornecedor"]] : []),
  ]
  if(orderEntry&&batchSaved.length)return <section className="erp-surface rounded-lg border p-5 text-foreground" aria-label="Pedidos enviados">
    <h2 className="text-lg font-bold">{batchSaved.length} pedidos enviados para revisão do Master</h2>
    <ul className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">{batchSaved.map(o=><li key={o.id} className="rounded-md border p-3"><strong>{batchBranches.find(b=>b.code===o.branch)?.name??o.branch}</strong><PurchasePortalNumber id={o.id}/></li>)}</ul>
    <p className="mt-3 text-xs text-muted-foreground">Nenhum pedido foi lançado no SISCOM.</p>
    <Link href={buyerMode?"/compras/comprador/pedidos":"/compras/pedidos-web"} className="mt-3 inline-block font-semibold underline">Ver pedidos web</Link>
  </section>
  if(orderEntry)return <fieldset disabled={saving||prepBusy} className="novo-pedido-workbench min-w-0">
    {cass&&<p role="status" className="rounded-md border bg-muted/40 px-2 py-1 text-xs">Cassilândia: catálogo da rede; estoque, giro e DDE locais ainda não integrados.</p>}
    <NovoPedidoHeader selection={destination} branches={destinationBranches} onApply={applyDestination}/>
    <section className="erp-surface novo-pedido-editor min-w-0 rounded-lg border" aria-label="Editor do pedido">
      <div role="tablist" aria-label="Seções do pedido" className="mobile-pedido-tabs novo-pedido-tabs flex min-w-0 gap-1 overflow-x-auto rounded-t-lg border-b px-2">
        {orderTabs.map(([id,label],index)=><button type="button" role="tab" key={id} id={orderTabsId+"-tab-"+id}
          aria-selected={orderTab===id} aria-controls={orderTabsId+"-panel-"+id} tabIndex={orderTab===id?0:-1}
          ref={el=>{if(el)tabButtons.current.set(id,el);else tabButtons.current.delete(id)}}
          onClick={()=>setOrderTab(id)} onKeyDown={e=>{
            const last=orderTabs.length-1
            const target=e.key==="Home"?0:e.key==="End"?last:e.key==="ArrowRight"?(index+1)%orderTabs.length:e.key==="ArrowLeft"?(index+last)%orderTabs.length:null
            if(target!==null){e.preventDefault();const next=orderTabs[target][0];setOrderTab(next);tabButtons.current.get(next)?.focus()}
          }}
          data-state={orderTab===id?"active":"inactive"} className="whitespace-nowrap rounded-t-md border border-transparent px-3 py-2 text-xs font-semibold text-muted-foreground data-[state=active]:border-border data-[state=active]:border-b-primary data-[state=active]:bg-background data-[state=active]:text-primary focus-visible:outline-2 focus-visible:outline-primary">{label}</button>)}
      </div>
      <div role="tabpanel" hidden={orderTab!=="dados"} id={orderTabsId+"-panel-dados"} aria-labelledby={orderTabsId+"-tab-dados"} className="novo-pedido-tab outline-offset-[-2px]">
        <div className="novo-pedido-field-grid grid gap-x-3 gap-y-2 sm:grid-cols-2 lg:grid-cols-6">
          <div className="sm:col-span-2">{supplierField}</div>
          <label className="text-xs"><span className="novo-pedido-field-caption">Código do fornecedor no SISCOM</span><input className="erp-field mt-2 w-full px-3"  maxLength={40} value={selectedSupplier?.codigo??supplierCode} readOnly/></label>{buyerField}
          <label className="text-xs"><span className="novo-pedido-field-caption">Vendedor do fornecedor</span><input className="erp-field w-full px-3" required maxLength={120} value={seller} onChange={e=>setSeller(e.target.value)} placeholder="Obrigatório para enviar"/></label>
          <div>{termsField}</div>{installmentsField}{installmentIntervalField}{averagePaymentField}
          {discountField}
          <label className="text-xs"><span className="novo-pedido-field-caption">Finalidade</span>
            <select className="erp-field mt-2 w-full px-3" value={selectedPurpose} onChange={e=>setSelectedPurpose(restorePurchaseOrderPurpose(e.target.value))}>
              <option value="">{batchActive?"Automática por filial":"Automática · "+inferredPurpose}</option>
              {PURCHASE_ORDER_PURPOSES.map(choice=><option key={choice} value={choice}>{choice}</option>)}
            </select>
          </label>
          <label className="text-xs"><span className="novo-pedido-field-caption">Venda casada?</span>
            <select className="erp-field mt-2 w-full px-3" value={tiedSale?"sim":"nao"} onChange={e=>setTiedSale(e.target.value==="sim")}>
              <option value="nao">Não</option><option value="sim">Sim</option>
            </select>
          </label>
          {expenseOrder&&<label className="text-xs sm:col-span-2"><span className="novo-pedido-field-caption">Centro de custo (obrigatório para enviar)</span>
            <select className="erp-field mt-2 w-full px-3" value={costCenter} onChange={e=>setCostCenter(readPurchaseCostCenter(e.target.value))}>
              <option value="">Selecione o centro de custo</option>
              {purchaseCostCenters.map(center=><option key={center} value={center}>{center}</option>)}
            </select>
            <span className="mt-1 block text-xs text-muted-foreground">{batchActive?"Aplicado aos pedidos de despesa do lote. ":""}Lista inicial baseada no histórico do SISCOM.</span>
          </label>}
          <div className="novo-pedido-readout rounded-md px-2 text-xs">
            <p><span className="sr-only">Filial e data: </span><span className="font-semibold">{batchActive?destination.length+" filiais":purchaseBranchLabel(destination[0])} · {baseDate.split("-").reverse().join("/")}</span></p>
            <p className="break-words">Condição aplicada: <span className="font-semibold">{termos || "—"}</span></p>
          </div>
        </div>
      </div>
      <div role="tabpanel" hidden={orderTab!=="transporte"} id={orderTabsId+"-panel-transporte"} aria-labelledby={orderTabsId+"-tab-transporte"} className="novo-pedido-tab">
        <div className="novo-pedido-field-grid grid gap-x-3 gap-y-2 sm:grid-cols-2 lg:grid-cols-4">{shippingField}<label className="text-xs">Transportadora<input className="erp-field mt-2 w-full px-3"  maxLength={150} value={carrier} onChange={e=>setCarrier(e.target.value)}/></label>{declaredCostField("frete")}{deliveryDaysField}
          {deliveryDateField}
          {deliveryAddresses&&(batchActive||branch!=="REDE")?<section aria-label={batchActive?"Endereços por filial":"Endereço de entrega da filial"} className="col-span-full rounded-lg border border-primary/20 bg-primary/[.035] px-3 py-2 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-1">
              <h3 className="font-semibold">{batchActive?"Endereços de entrega por filial":"Endereço de entrega · "+branchName(branch)}</h3>
              <span className="text-muted-foreground">Preenchido automaticamente pelo cadastro da filial</span>
            </div>
            <ul className={batchActive?"mt-1 grid gap-1 sm:grid-cols-2":"mt-1"}>
              {(batchActive?batchSelected:[branch]).map(code=><li key={code} className="break-words">
                {batchActive&&<strong>{branchName(code)}: </strong>}
                {deliveryAddresses[code]??<span role="status" className="text-amber-800">{retryingAddress?"Consultando endereço de entrega…":addressLookupFailed?"Não foi possível consultar o endereço de entrega.":"Endereço oficial não retornado para esta filial."}</span>}
              </li>)}
            </ul>
            {(batchActive?missingBatchAddresses.length>0:missingAddress)&&<button type="button"
              className="mt-2 rounded border border-border bg-background px-3 py-1.5 font-semibold text-primary disabled:opacity-50"
              disabled={retryingAddress} onClick={()=>setAddressAttempt(n=>n+1)}>Consultar endereço novamente</button>}
          </section>:<label className="text-xs sm:col-span-2">Endereço complementar (opcional)
            <input className="erp-field mt-2 w-full px-3" maxLength={250} value={address} onChange={e=>setAddress(e.target.value)}/>
            {branch==="REDE"&&<span className="mt-1 block text-muted-foreground">A rede com rateio não tem um endereço único. Para ver o endereço oficial, selecione uma filial.</span>}
          </label>}
          <div className="novo-pedido-readout rounded-md px-2 text-xs"><p>Entrega prevista</p><p className="font-semibold">{chegadaEstimada?.split("-").reverse().join("/") || "—"}</p></div>
        </div>
      </div>
      <div role="tabpanel" hidden={orderTab!=="fiscal"} id={orderTabsId+"-panel-fiscal"} aria-labelledby={orderTabsId+"-tab-fiscal"} className="novo-pedido-tab">
        <div className="novo-pedido-field-grid grid gap-x-3 gap-y-2 sm:grid-cols-2 lg:grid-cols-4">{(["ipi","icms","st","outros"] as const).map(declaredCostField)}</div>
        <div className="novo-pedido-field-grid mt-2 grid gap-2 sm:grid-cols-2"><label className="text-xs">Observações do pedido<textarea className="erp-field mt-2 w-full px-3" rows={2} maxLength={500} value={notes} onChange={e=>setNotes(e.target.value)}/></label><label className="text-xs">Informações fiscais para conferência<textarea className="erp-field mt-2 w-full px-3" rows={2} maxLength={500} value={taxNotes} onChange={e=>setTaxNotes(e.target.value)}/></label></div>
        <p className="mt-1 text-xs text-muted-foreground">Informe valores da cotação, se houver. Impostos e frete informados não alteram o total negociado.</p>
      </div>
      <div role="tabpanel" hidden={orderTab!=="conferencia"} id={orderTabsId+"-panel-conferencia"} aria-labelledby={orderTabsId+"-tab-conferencia"} className="novo-pedido-tab">
    {orderEntry&&allowDecisionTest&&<section aria-label="Teste da decisão automática" className="erp-surface rounded-xl border p-4">
      <h2 className="font-semibold">Testar aprovação interna</h2>
      <p className="mt-1 text-sm text-muted-foreground">Exemplos fictícios do BOVICALM, no mesmo motor da decisão. Nenhum teste grava pedido.</p>
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" className="rounded-lg border px-3 py-2 text-sm font-semibold" onClick={()=>void runInternalTest("dentro")}>Testar aprovação</button>
        <button type="button" className="rounded-lg border px-3 py-2 text-sm font-semibold" onClick={()=>void runInternalTest("fora")}>Testar reprovação</button>
      </div>
      {testResult&&<p className="mt-3 text-sm font-semibold" role="status">{testResult}</p>}
    </section>}

        {batchActive?<section aria-label="Resumo por filial" className="grid gap-2 p-2 sm:grid-cols-2">
          {batchPlan.ok?batchPlan.orders.map(o=><article key={o.branch} className="rounded border px-3 py-2 text-xs">
            <div className="flex justify-between gap-2 font-bold"><h3>{branchName(o.branch)}</h3><span>{money.format(o.total)}</span></div>
            <p className="mt-1 text-muted-foreground">{deliveryAddresses?.[o.branch]??"Endereço conferido no envio."}</p>
            <ul className="mt-1 divide-y">{o.items.map(i=><li key={i.code} className="flex justify-between gap-2 py-1"><span>{i.code} · {entries.find(e=>e.p.produto_cod===i.code)?.p.descricao??i.code}</span><strong className="shrink-0">Qtd. {qtyFmt.format(i.qty)}</strong></li>)}</ul>
          </article>):<p>{batchPlan.reason}</p>}
        </section>:conferencePanel}
      </div>
      <div role="tabpanel" hidden={orderTab!=="rascunhos"} id={orderTabsId+"-panel-rascunhos"} aria-labelledby={orderTabsId+"-tab-rascunhos"} className="novo-pedido-tab">
        <section aria-label="Rascunhos incompletos" className="space-y-2">
          <p className="text-xs text-muted-foreground">Seus rascunhos incompletos da filial {branchName(branch)}. Eles não têm número de pedido e não entram em análise.</p>
          {prepList?.branch!==branch?<p className="text-xs">Consultando rascunhos…</p>:prepList.rows===null?<p role="alert" className="text-xs">Não foi possível consultar seus rascunhos.</p>:
            prepList.rows.length===0?<p className="text-xs">Nenhum rascunho incompleto nesta filial.</p>:
            <ul className="divide-y">{prepList.rows.map(row=><li key={row.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-xs">
              <div><strong>{row.titulo}</strong><p className="text-muted-foreground">{row.itens} item(ns) · {new Date(row.atualizado_em).toLocaleString("pt-BR",{timeZone:"America/Campo_Grande"})}</p></div>
              <div className="flex gap-3"><button type="button" className="font-semibold text-primary underline" onClick={()=>void operatePrep("carregar",row.id)}>Retomar</button><button type="button" className="text-muted-foreground underline" onClick={()=>void operatePrep("descartar",row.id)}>Descartar</button></div>
            </li>)}</ul>}
        </section>{draftsList}</div>
      {branch==="REDE"&&!batchActive&&<div role="tabpanel" hidden={orderTab!=="rateio"} id={orderTabsId+"-panel-rateio"} aria-labelledby={orderTabsId+"-tab-rateio"} className="novo-pedido-tab">{rateioPanel||<p className="text-xs text-muted-foreground">Adicione itens com quantidade para calcular o rateio.</p>}</div>}
      {supplierForProducts&&<div role="tabpanel" hidden={orderTab!=="fornecedor"} id={orderTabsId+"-panel-fornecedor"} aria-labelledby={orderTabsId+"-tab-fornecedor"} className="novo-pedido-tab">
        {orderTab==="fornecedor"&&<SupplierCatalogSection key={supplierKey!} branch={branch} supplier={supplierForProducts} addedCodes={displayedEntries.map(row=>row.p.produto_cod)} onAdd={addProduct}/>}
      </div>}
    </section>
    {batchActive&&<div role="group" aria-label="Pedidos por filial" className="erp-surface flex shrink-0 flex-wrap items-center gap-1 rounded-md border px-2 py-1">
       <span className="px-1 text-xs font-semibold">Itens por filial</span>
       {batchSelected.map(code=><button type="button" key={code} aria-pressed={entryBranch===code} className="min-h-8 rounded border px-2 text-xs font-semibold aria-pressed:bg-primary aria-pressed:text-primary-foreground" onClick={()=>{setBatchTab(code);setBatchReview(false);setInspectedCode(null)}}>{branchName(code)}</button>)}
       <button type="button" className="min-h-8 rounded border px-2 text-xs font-semibold" onClick={()=>setOrderTab("conferencia")}>Ver resumo</button>
    </div>}
    <div className="novo-pedido-order-grid">
    <section className="erp-surface novo-pedido-product-bar min-w-0 rounded-lg border" aria-labelledby="novo-pedido-adicionar-produto">
      <h2 id="novo-pedido-adicionar-produto" className="novo-pedido-catalog-heading text-sm font-bold">Catálogo de produtos</h2>
      <PurchaseCatalogAutocomplete compact initialQuery={initialCatalogQuery} branch={purchaseCatalogBranch(entryBranch)} buyerMode={buyerMode} addedCodes={displayedEntries.map(row=>row.p.produto_cod)} onAdd={addProduct}/>
    </section>
      <section className="erp-surface novo-pedido-items flex min-h-0 flex-col overflow-hidden rounded-lg border" aria-label="Grade do pedido">
        <div className="novo-pedido-items-heading flex flex-wrap items-center justify-between gap-2 border-b border-border px-3 py-2">
          <h2 className="text-sm font-bold text-foreground">Itens {batchActive?"· "+branchName(entryBranch):"do pedido"} <span className="novo-pedido-count ml-2">{displayedEntries.length}</span></h2>
          <div className="text-right" aria-live="polite">
            <p className="text-xs text-slate-400">Total negociado</p>
            <p className="text-sm font-bold tabular-nums text-primary">{batchActive?money.format(displayedTotal):(invalid?"—":money.format(amount))}</p>
          </div>
        </div>
        <div className={`novo-pedido-item-body grid min-h-0 flex-1 ${inspected ? "lg:grid-cols-[minmax(0,1fr)_14rem]" : "grid-cols-1"}`}>
          <div className="novo-pedido-item-table min-h-0 overflow-auto" tabIndex={0} aria-label="Itens e quantidades">
            <table role="table" className="mobile-pedido-items erp-table w-full min-w-[742px] text-left text-xs">
              <colgroup><col/><col className="novo-pedido-col-brand"/><col className="w-20"/><col className="novo-pedido-col-qty"/><col className="novo-pedido-col-unit"/><col className="novo-pedido-col-total"/><col className="novo-pedido-col-action"/></colgroup>
              <thead role="rowgroup" className="sticky top-0 z-[1] bg-background shadow-sm"><tr role="row">{["Código / Item", "Marca", "Unidade", "Qtde. pedido", "Preço unitário", "Preço total", "Ação"].map(label =>
                <th role="columnheader" key={label} scope="col" className="px-2 py-1.5">{label}</th>)}</tr></thead>
              <tbody role="rowgroup">{displayedEntries.length===0&&<tr role="row" className="novo-pedido-empty-row"><td role="cell" colSpan={7}>
                <div className="novo-pedido-empty">
                  <PackageSearch size={21} aria-hidden="true"/>
                  <div><p className="font-semibold text-foreground">Nenhum item no pedido</p><p>Selecione um produto ou serviço no catálogo.</p></div>
                </div>
              </td></tr>}{displayedEntries.map(({p, qty, quote, cost}) => {
                const code = p.produto_cod
                const branchQty=Number(batchQty[code]?.[entryBranch])
                const batchLineTotal=batchActive&&cost!==null&&cost>0&&Number.isSafeInteger(branchQty)&&branchQty>0&&validDiscount?purchaseBatchLineCents(branchQty,cost,pct)/100:null
                return <tr role="row" key={code} onFocus={() => setInspectedCode(code)} onClick={() => setInspectedCode(code)}>
                  <th role="rowheader" scope="row" className="px-2 py-1.5">
                    <button type="button" onClick={() => setInspectedCode(code)} aria-pressed={inspected?.p.produto_cod === code}
                      className="text-left hover:underline"><span className="block text-cyan-200">{code}</span>{p.descricao}{purchaseCatalogExpenseKind(p)&&<span className="ml-2 whitespace-nowrap text-[10px] font-semibold text-primary">{purchaseCatalogExpenseKind(p)}</span>}</button>
                  </th>
                  <td role="cell" data-mobile-label="Marca" className="px-2 py-1.5">{p.marca || "—"}</td>
                  <td role="cell" data-mobile-label="Unidade" className="px-2 py-1.5 text-muted-foreground"><span title="A unidade oficial ainda não está disponível no cadastro">Sem unidade cadastrada</span></td>
                  <td role="cell" data-mobile-label="Quantidade" className="px-2 py-1.5"><input ref={node => { if (node) qtyInputs.current.set(code,node); else qtyInputs.current.delete(code) }} aria-label={"Quantidade " + code} type="number" min="1" max="100000000" step="1"
                    value={(batchActive?batchQty[code]?.[entryBranch]:quantities[code])??""} onChange={event=>{
                     const v=event.target.value
                     if(batchActive){setBatchQty(previous=>({...previous,[code]:{...previous[code],[entryBranch]:v}}));setBatchReview(false)}
                     else setQuantities(previous=>({...previous,[code]:v}))
                    }} className="erp-field !w-20 px-2" /></td>
                  <td role="cell" data-mobile-label="Preço unitário" className="px-2 py-1.5"><input aria-label={"Custo negociado " + code} type="number" min="0" step="any"
                    value={costs[code] ?? p.ultimo_custo ?? ""} onBlur={()=>setCheckPrices([code])} onChange={event => setCosts(previous => ({...previous, [code]: event.target.value}))} className="erp-field !w-24 px-2" />
                    <PurchasePriceDifference price={costs[code]??p.ultimo_custo} reference={network.references?.[code]?.cost}/>
                    {priceWarning(code,costs[code]??p.ultimo_custo)&&<button type="button" className="block text-[11px] font-bold text-amber-800 underline" onClick={()=>setCheckPrices([code])}>Variação ≥ 10%</button>}</td>
                  <td role="cell" data-mobile-label="Total" className="px-2 py-1.5 text-right font-bold tabular-nums text-primary">{batchActive?(batchLineTotal!==null?money.format(batchLineTotal):"—"):(quote&&qty>0?money.format(quote.total):"—")}</td>
                  <td role="cell" className="px-2 py-1.5"><button type="button" onClick={() => removeProduct(code)} aria-label={"Remover " + code}
                    className="rounded p-2 text-slate-400 hover:bg-red-400/10 hover:text-red-300"><Trash2 size={16} /></button></td>
                </tr>
              })}</tbody>
            </table>
          </div>
          {inspected && <aside className="min-h-0 overflow-auto border-t border-border bg-muted/25 px-3 py-2 lg:border-l lg:border-t-0" aria-label="Consulta do item">
            <h3 className="text-sm font-semibold text-foreground">Consulta do item</h3>
            <p className="mt-1 text-xs text-primary">{inspected.p.produto_cod} · {inspected.p.descricao}</p>
            <dl className="mt-2 space-y-1.5 text-xs">
              <div className="flex justify-between gap-2"><dt>Unidade do cadastro</dt><dd>Não disponível</dd></div>
              <div><dt>Última compra da rede</dt><dd className="font-bold">{(()=>{const info=network.references?.[inspected.p.produto_cod];return info?money.format(info.cost)+" · "+info.date.split("-").reverse().join("/"):network.loading?"Consultando…":network.failed?"Consulta indisponível":"Sem compra registrada"})()}</dd></div>
            </dl>
            {purchaseCatalogExpenseKind(inspected.p)?<p className="mt-2 text-xs text-muted-foreground">Item de despesa, sem controle de estoque nesta tela.</p>:<dl className="mt-2 space-y-1.5 text-xs">
              <div className="flex justify-between gap-2"><dt>Pedidos pendentes</dt><dd>{entryBranch!==branch||inspected.pending === null ? "—" : qtyFmt.format(inspected.pending)}</dd></div>
              <div className="flex justify-between gap-2"><dt>Custo de referência do catálogo</dt><dd>{num(inspected.p.ultimo_custo) === null ? "—" : money.format(safe(inspected.p.ultimo_custo))}</dd></div>
              <div className="flex justify-between gap-2"><dt>Vendas em 30 dias</dt><dd>{itemHistory?.sales != null ? qtyFmt.format(itemHistory.sales) : "—"}</dd></div>
            </dl>}
            {!purchaseCatalogExpenseKind(inspected.p)&&<PurchaseItemInsights showSuggestion code={inspected.p.produto_cod} branch={entryBranch} target={entryBranch===branch?inspected.target:null} quantity={batchActive?num(batchQty[inspected.p.produto_cod]?.[entryBranch]):inspected.qty}/>}
            {!purchaseCatalogExpenseKind(inspected.p)&&itemHistory?.failed && <p className="mt-2 text-xs">Histórico da filial indisponível.</p>}
          </aside>}
          </div>
        {!batchActive && expenseNeedsBranch && <p role="alert" className="shrink-0 border-t border-border px-3 py-1.5 text-xs text-amber-700">Selecione a filial do pedido. Serviços e materiais de despesa não usam o rateio por estoque da Rede.</p>}
        {!batchActive && invalid && <p role="alert" className="shrink-0 border-t border-border px-3 py-1.5 text-xs text-amber-700">Revise a quantidade e o custo dos itens antes de gravar.</p>}
      </section>

    </div>
    {network.failed&&<p role="status" className="rounded-md border border-amber-300 px-3 py-1 text-xs text-amber-900">A última compra da rede não pôde ser consultada. A variação de preço não foi conferida. <button type="button" className="font-semibold underline" onClick={network.retry}>Tentar novamente</button></p>}
    <PurchasePriceWarningDialog rows={priceWarnings} onClose={accept=>{
      if(accept)setAcknowledgedPrices(previous=>new Set([...previous,...priceWarnings.map(row=>row.signature)]))
      setCheckPrices([])
    }}/>
    <footer className="erp-surface novo-pedido-actions sticky bottom-0 z-20 flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-background px-3 py-2 shadow-sm">
      {batchActive?<><div><p className="text-xs">Resumo do envio por filial</p><strong>{batchPlan.ok?batchPlan.orders.length+" pedidos · "+money.format(batchPlan.total):"Confira a distribuição"}</strong></div>
       <div className="flex flex-wrap gap-2">{batchReview?<><button type="button" onClick={()=>setBatchReview(false)} className="rounded-md border px-3 py-2 text-xs font-bold">Voltar</button><button type="button" onClick={()=>void sendBatch()} disabled={!batchCanSubmit||saving} className="rounded-md bg-primary px-3 py-2 text-xs font-bold text-white disabled:opacity-40">{saving?"Enviando…":"Confirmar envio para revisão"}</button></>:
        <button type="button" onClick={()=>{setBatchReview(true);setOrderTab("conferencia")}} disabled={!batchCanSubmit||saving} className="rounded-md bg-primary px-3 py-2 text-xs font-bold text-white disabled:opacity-40">Conferir e enviar {batchPlan.ok?batchPlan.orders.length+" pedidos":"pedidos"}</button>}</div>
       {batchPlan.ok&&<div className="basis-full rounded border bg-muted/40 p-2 text-xs" aria-label={batchReview?"Confirmação dos pedidos":"Totais por filial"}>{batchPlan.orders.map(o=><span key={o.branch} className="mr-4 inline-block"><strong>{batchBranches.find(b=>b.code===o.branch)?.name??o.branch}</strong> · {money.format(o.total)}</span>)}{batchReview&&<><p>Um pedido por filial, todos para revisão do Master.</p>{deliveryAddresses&&<ul aria-label="Endereços do envio" className="mt-1 max-h-24 space-y-1 overflow-y-auto">{batchPlan.orders.map(o=><li key={o.branch}><strong>{branchName(o.branch)}:</strong> {deliveryAddresses[o.branch]}</li>)}</ul>}</>}</div>}
       </>:<><div><p className="text-xs">{chosen.length} produto(s) · Total negociado</p><strong className="tabular-nums">{invalid ? "—" : money.format(amount)}</strong></div>
      <div className="flex flex-wrap gap-2">
          <button type="button" onClick={()=>void operatePrep("salvar")} disabled={saving||prepBusy||testMode} className="rounded-md border px-3 py-2 text-xs font-bold text-foreground disabled:cursor-not-allowed disabled:opacity-40">{prepBusy?"Processando…":"Salvar rascunho"}</button>
          <button type="button" onClick={()=>saveDraft(true)} disabled={!canSubmit||saving||prepBusy} className="rounded-md bg-primary px-3 py-2 text-xs font-bold text-white disabled:opacity-40">{saving?"Gravando...":"Enviar para revisão do Master"}</button></div></>}
      {batchActive&&<button type="button" onClick={()=>void operatePrep("salvar")} disabled={saving||prepBusy||testMode} className="rounded-md border px-3 py-2 text-xs font-bold disabled:opacity-40">Salvar rascunho</button>}
      {submissionIssues.length>0&&<div className="basis-full text-xs text-amber-800" aria-label="Pendências para envio">
        <span className="font-semibold">Falta conferir: </span>
        <ul className="inline-flex flex-wrap items-baseline gap-x-3 gap-y-1">{submissionIssues.map(issue=><li key={issue.text}>
          {issue.tab?<button className="text-left underline underline-offset-2" type="button" onClick={()=>openRequirement(issue.tab!)}>{issue.text}</button>:issue.text}
        </li>)}</ul>
      </div>}
      {notice && <p role="status" className="basis-full text-xs">{notice}</p>}
    </footer>
  </fieldset>
  return <fieldset disabled={saving} className="min-w-0 space-y-5">
    <div className="grid gap-3 sm:grid-cols-3">
      <div className="erp-surface rounded-2xl p-5"><p className="text-xs text-slate-400">Itens encontrados</p><p className="mt-2 text-2xl font-bold text-cyan-200">{products.length}</p><p className="mt-1 text-[11px] text-slate-500">Limite de consulta: 40 produtos</p></div>
      <div className="erp-surface rounded-2xl p-5"><p className="text-xs text-slate-400">Itens selecionados</p><p className="mt-2 text-2xl font-bold text-white">{chosen.length}</p><p className="mt-1 text-[11px] text-slate-500">Quantidade total: {qtyFmt.format(units)}</p></div>
      <div className="erp-surface rounded-2xl p-5"><p className="text-xs text-slate-400">Valor negociado</p><p className="mt-2 text-2xl font-bold text-cyan-200">{money.format(amount)}</p><p className="mt-1 text-[11px] text-slate-500">Não equivale a verba autorizada</p></div>
    </div>
    <div className="erp-surface rounded-2xl p-5">
      <h2 className="flex flex-wrap items-center gap-2 text-sm font-semibold text-foreground"><Calculator size={16} className="text-primary"/> {orderEntry ? "Dados comerciais e entrega" : "Premissas da simulação"}</h2>
<div className="mt-4 grid gap-4 sm:grid-cols-3">
        {supplierField}{buyerField}{discountField}{deliveryDaysField}{installmentsField}{firstInstallmentField}{installmentIntervalField}{termsField}{shippingField}{deliveryDateField}
      </div>
      {!orderEntry && <p className="mt-3 text-[11px] leading-5 text-slate-400">Metas por subgrupo vêm do Plano de Estoque; a versão 2.3.14 prevalece dentro de suas competências. Nos demais produtos, o DDE observado do Supabase converge gradualmente para a meta da linha (45/60/60/50), com os fatores da planilha. Quando não há fonte validada, a sugestão permanece indisponível. Nenhum valor autoriza pedidos. Os saldos da caixa e da OTB permanecem independentes.</p>}
    </div>
    <div className="erp-surface overflow-x-auto rounded-2xl">
      <table className="min-w-[1260px] w-full text-left text-xs">
        <thead className="bg-[#102036] text-[10px] uppercase text-slate-400"><tr>
          {["Produto / marca","Subgrupo","Estoque","Ped. pend.","Venda/dia","DDE alvo","Sugestão","Qtde negociada","Últ. custo","Custo negociado","Valor final","Margem"].map(t=><th key={t} className="p-3">{t}</th>)}
        </tr></thead>
        <tbody className="divide-y divide-white/10">
          {entries.map(({p,target,metaSource,sales,stock,pending,suggest,qty,quote,isMerchandise})=><tr key={p.produto_cod} className="transition hover:bg-cyan-400/[.04]">
            <td className="max-w-64 p-3"><p className="font-bold text-cyan-200">{p.produto_cod}</p><p className="mt-1 font-semibold text-white">{p.descricao||"Sem descrição"}</p><p className="mt-1 text-[11px] text-slate-500">{p.marca||p.fornecedor||"Marca não informada"}</p></td>
            <td className="max-w-44 p-3"><p className={isMerchandise?"text-slate-200":"text-amber-200"}>{p.grupo_subgrupo||"Sem cadastro"}</p></td>
            <td className="p-3 tabular-nums">{stock===null?"—":qtyFmt.format(stock)}</td>
            <td className="p-3 tabular-nums">{pending===null?"—":qtyFmt.format(pending)}</td>
            <td className="p-3 tabular-nums">{sales===null?"—":qtyFmt.format(sales)}</td>
            <td className="p-3 tabular-nums">{target??"—"}<p className="mt-1 max-w-28 text-[10px] leading-4 text-slate-500">{metaSource}</p></td>
            <td className="p-3"><span className="font-semibold text-emerald-300">{suggest??"—"}</span>{suggest!==null&&suggest>0&&<button type="button" onClick={()=>setQuantities(old=>({...old,[p.produto_cod]:String(suggest)}))} className="mt-2 block whitespace-nowrap text-[10px] font-bold text-cyan-300 underline">Usar sugestão</button>}</td>
            <td className="p-3"><input aria-label={"Quantidade "+p.produto_cod} type="number" min="0" max="100000000" step="1" value={quantities[p.produto_cod]??"0"} onChange={e=>setQuantities(old=>({...old,[p.produto_cod]:e.target.value}))} className="erp-field w-24 px-2 py-1.5"/></td>
            <td className="p-3 tabular-nums">{num(p.ultimo_custo)===null?"—":money.format(safe(p.ultimo_custo))}</td>
            <td className="p-3"><input aria-label={"Custo negociado "+p.produto_cod} type="number" min="0" step="0.01" placeholder="Informar" value={costs[p.produto_cod]??(p.ultimo_custo??"")} onChange={e=>setCosts(old=>({...old,[p.produto_cod]:e.target.value}))} className="erp-field w-28 px-2 py-1.5"/></td>
            <td className="p-3 font-bold tabular-nums text-cyan-100">{quote&&qty>0?money.format(quote.total):"—"}</td>
            <td className="p-3 tabular-nums">{quote?.margin===null||!quote?"—":new Intl.NumberFormat("pt-BR",{style:"percent",maximumFractionDigits:1}).format(quote.margin)}</td>
          </tr>)}
        </tbody>
      </table>
      {!products.length&&<div className="p-8 text-center text-sm text-slate-400"><PackageSearch className="mx-auto mb-3 text-cyan-400"/> Nenhum produto encontrado nesta busca.</div>}
    </div>
    {!orderEntry && <section className="erp-surface rounded-2xl p-5 sm:p-6">
      <h2 className="text-lg font-bold text-white">Pré-ranking de fornecedores</h2>
      <p className="mt-2 max-w-4xl text-xs leading-6 text-slate-400">
        Prioridade indicativa entre os SKUs desta busca (máximo 40), por quantidade com cobertura real inferior a 30 dias e sugestão baseada no DDE do plano. O valor é quantidade sugerida × último custo cadastrado: não representa cotação concorrente nem autorização de compra ou verba OTB.
      </p>
      {supplierPriority.length===0?<p className="mt-4 text-xs text-slate-400">Nenhum fornecedor disponível nesta consulta.</p>:<div className="mt-4 overflow-x-auto">
        <table className="w-full min-w-[740px] text-left text-xs">
          <thead className="border-b border-white/10 text-[10px] uppercase tracking-wide text-slate-400"><tr>
            {["Fornecedor da base","SKUs","Críticos <30 dias","Quantidade sugerida","Valor referencial","Conferência da fonte"].map(label=><th key={label} className="p-3">{label}</th>)}
          </tr></thead>
          <tbody className="divide-y divide-white/10">{supplierPriority.map(row=><tr key={row.supplier??"sem-fornecedor"}>
            <td className="p-3 font-semibold text-cyan-200">{row.supplier??"Fornecedor não informado"}</td>
            <td className="p-3 tabular-nums">{row.skuCount}</td>
            <td className="p-3 font-semibold tabular-nums text-amber-200">{row.urgentCount}</td>
            <td className="p-3 tabular-nums">{row.suggestedUnits===null?"Sugestão indisponível":qtyFmt.format(row.suggestedUnits)}</td>
            <td className="p-3 font-bold tabular-nums text-cyan-100">{row.referenceValue===null?"Pendente":money.format(row.referenceValue)}</td>
            <td className={row.unverifiedCount?"p-3 text-amber-200":"p-3 text-emerald-200"}>{row.unverifiedCount?`${row.unverifiedCount} produto(s) com fonte pendente`:"Fontes conferidas para esta estimativa"}</td>
          </tr>)}</tbody>
        </table>
      </div>}
    </section>}
    {!orderEntry&&chosen.length>0&&!invalid&&<SupplierQuoteComparison
      key={chosen.map(x=>`${x.p.produto_cod}:${x.qty}`).join("|")+"/"+fornecedorProposto}
      baseSupplier={fornecedorProposto} singleSupplier={singleSupplier} branch={branch}
      items={chosen.map(x=>({code:x.p.produto_cod,description:x.p.descricao||x.p.produto_cod,
        quantity:x.qty,unitCost:x.cost,discountPercent:pct}))}/>}

    {rateioPanel}
    {conferencePanel}
  </fieldset>
}
