import {Suspense} from "react"
import {CASSILANDIA_PURCHASE_BRANCH,purchaseBranchLabel} from "@/domains/compras/domain/purchase-order-destination"
import {purchasePortalNumbers} from "@/domains/compras/domain/purchase-portal-number"
import Link from "next/link"
import {connection} from "next/server"
import {ArrowLeft} from "lucide-react"
import {ComprasLogin} from "@/components/compras/compras-auth"
import {readSupplierSalesperson} from "@/domains/compras/domain/purchase-supplier-salesperson"
import {purchaseNeedsCostCenter} from "@/domains/compras/domain/purchase-cost-centers"
import {purchaseTiedSaleLabel} from "@/domains/compras/domain/purchase-tied-sale"
import {PurchasePriceDifference} from "@/components/compras/purchase-price-difference"
import {parseNetworkPurchaseReferences} from "@/domains/compras/domain/purchase-network-reference"
import {ReviewItemConsultation} from "@/components/compras/review-item-consultation"
import {CommercialReviewAdviceCard} from "@/components/compras/commercial-review-advice-card"
import {buildCommercialReviewAdvice,type ReviewAdviceItem} from "@/domains/compras/domain/commercial-review-advice"
import {CommercialDecisionForm} from "@/components/compras/commercial-decision-form"
import {PurchasePageLoading} from "@/components/compras/purchase-page-loading"
import {createSupabaseServerClient} from "@/lib/supabase/server"
import {declaredCostRows} from "@/domains/compras/domain/purchase-declared-costs"
import {loadPurchaseNeeds,needDates,readPurchaseNeedsRaw} from "@/domains/compras/server/load-purchase-needs"
import type {NeedProduct} from "@/domains/compras/domain/purchase-needs"
import {commercialReviewPath,commercialReviewQueueQuery,commercialStatus,projectedReviewDde,reviewCoverage,reviewCurves,reviewNumber,reviewStock,reviewTarget,reviewTone} from "@/domains/compras/domain/commercial-review"

import {searchPurchaseSuppliers} from "@/app/compras/novo-pedido/supplier-search"
import {matchesRecordedSupplier,supplierDetails} from "@/domains/compras/domain/supplier-analysis"

type Item={produto_codigo:string;unidade_medida?:string;descricao?:string;quantidade:number|string;custo_unitario:number|string;desconto_percentual:number|string;fornecedor?:string;condicao_pagamento?:string;frete?:string;chegada_prevista?:string;comprador?:string;rateio_filiais?:unknown;cabecalho_web?:unknown}
type Quote={id:number;filial:string;total:number|string;observacao?:string;itens:Item[]}
type Revision={id:number;estado:string;motivo:string;registrado_em:string}
const format=new Intl.NumberFormat("pt-BR",{maximumFractionDigits:2})
const money=new Intl.NumberFormat("pt-BR",{style:"currency",currency:"BRL"})
const num=(v:number|null)=>v===null?"—":format.format(v)
const price=(v:unknown)=>{const n=reviewNumber(v);return n===null?"—":money.format(n)}
const date=(v:string)=>new Date(v).toLocaleString("pt-BR",{timeZone:"America/Campo_Grande"})
type ReviewQuery={situacao?:string;filial?:string;busca?:string}
type PageProps={params:Promise<{id:string}>;searchParams:Promise<ReviewQuery>}

export default function Page({params,searchParams}:PageProps){
 return <Suspense fallback={<PurchasePageLoading label="Carregando revisão do pedido…"/>}><Content params={params} searchParams={searchParams}/></Suspense>
}
async function Content({params,searchParams}:PageProps){
 await connection()
 const client=await createSupabaseServerClient()
 if(!client)return <ComprasLogin configured={false}/>
 const {data:{user},error:authError}=await client.auth.getUser()
 if(authError||!user)return <ComprasLogin configured/>
 const {id}=await params
 if(!/^[1-9]\d{0,14}$/.test(id))return <p role="alert">Número de pedido inválido.</p>
 const filterQuery=commercialReviewQueueQuery(await searchParams)
 const queue=commercialReviewPath+"?"+filterQuery
 const p_id=Number(id)
 const access=await client.rpc("erp_acesso_estado")
 if(access.error||access.data?.master!==true)return <p role="alert">Acesso restrito ao Master ativo.</p>
 const [detail,history,numbers]=await Promise.all([
  client.rpc("fn_compras_cotacao_rascunho_detalhar_238",{p_id}),
  client.rpc("fn_gestao_pedido_revisoes_listar",{p_id}),
  client.rpc("compras_numeros_portal",{p_ids:[p_id]}),
 ])
 const q=detail.data as Partial<Quote>|null
 if(detail.error||q?.id!==p_id||typeof q.filial!=="string"||!Array.isArray(q.itens)||q.itens.length<1||q.itens.length>40)
  return <main className="erp-surface rounded-xl p-5"><Link href={queue}>Voltar à fila de revisão</Link><p role="alert">Pedido não encontrado ou indisponível.</p></main>
 const quote=q as Quote
 const historyOk=!history.error&&Array.isArray(history.data)
 const revisions=historyOk?history.data as Revision[]:[]
 const latest=revisions[0]
 const pendingReview=historyOk&&latest?.estado==="EM_REVISAO"
 const portalNumber=purchasePortalNumbers(!numbers.error?numbers.data:null).get(p_id)
 const first=quote.itens[0]
 const reportedCosts=declaredCostRows(first.cabecalho_web)
 const head=first.cabecalho_web&&typeof first.cabecalho_web==="object"?first.cabecalho_web as Record<string,unknown>:{}
 const supplierCode=typeof head.fornecedor_codigo==="string"?head.fornecedor_codigo:null
 const supplier=supplierCode?(await searchPurchaseSuppliers(quote.filial,supplierCode,true).catch(()=>null))?.[0]:undefined
 const supplierInfo=supplier&&supplierCode&&matchesRecordedSupplier(supplier,supplierCode,first.fornecedor)?supplierDetails(supplier):null
 const finalidade=typeof head.finalidade==="string"?head.finalidade.trim():""
 const facts=[["Fornecedor",[supplierCode,first.fornecedor].filter(Boolean).join(" · ")||"—"],["Comprador",first.comprador||"—"],["Filial",purchaseBranchLabel(quote.filial)],["Finalidade",finalidade||"Não informada"],["Pagamento",first.condicao_pagamento||"—"],["Entrega",first.chegada_prevista||"—"],["Frete",first.frete||"—"],["Total",price(quote.total)]]
 return <main className="mx-auto grid max-w-[1380px] gap-2 pb-4">
  <header className="erp-surface rounded-lg border px-3 py-2">
   <Link href={queue} className="inline-flex items-center gap-2 text-sm font-semibold text-primary"><ArrowLeft size={16}/> Voltar à fila</Link>
   <div className="mt-2 flex flex-wrap items-center justify-between gap-2"><h1 className="text-xl font-bold">{portalNumber===undefined?"Revisão do pedido":"Revisão do pedido nº "+portalNumber}</h1><span className="rounded-full border bg-muted/40 px-3 py-1 text-xs font-semibold">{!historyOk?"Histórico indisponível":commercialStatus[latest?.estado]??latest?.estado??"Sem envio para revisão"}</span></div>
   <p className="mt-2 text-xs text-muted-foreground">Protocolo interno #{p_id}</p>
   <dl className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1 sm:grid-cols-4 xl:grid-cols-8">{facts.map(([label,value])=><div key={label}><dt className="text-xs text-muted-foreground">{label}</dt><dd className="text-sm font-semibold">{value}</dd>{label==="Fornecedor"&&supplierInfo&&<dd className="text-xs text-muted-foreground">{supplierInfo}</dd>}</div>)}</dl>
   {readSupplierSalesperson(head.vendedor_fornecedor)&&<p className="mt-1 text-xs"><strong>Vendedor do fornecedor:</strong> {readSupplierSalesperson(head.vendedor_fornecedor)}</p>}
   <p className="mt-1 text-xs"><strong>Venda casada:</strong> {purchaseTiedSaleLabel(head.venda_casada)}</p>
   {(purchaseNeedsCostCenter(finalidade)||typeof head.centro_custo==="string"&&head.centro_custo)&&<p className="mt-1 text-xs"><strong>Centro de custo:</strong> {typeof head.centro_custo==="string"&&head.centro_custo.trim()?head.centro_custo:"Não informado no pedido"}</p>}
   {typeof head.endereco_entrega==="string"&&head.endereco_entrega.trim()&&<p className="mt-1 text-xs"><strong>Endereço de entrega:</strong> {head.endereco_entrega}</p>}
   {!!reportedCosts.length&&<dl className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs" aria-label="Impostos e frete informados">{reportedCosts.map(cost=><div key={cost.key}><dt className="inline text-muted-foreground">{cost.label}: </dt><dd className="inline font-semibold">{cost.value}</dd></div>)}</dl>}
   {quote.observacao&&<p className="mt-1 text-xs"><strong>Observação:</strong> {quote.observacao}</p>}
  </header>
  <Suspense fallback={<PurchasePageLoading label="Consultando estoque, curva e cobertura…"/>}><ReviewItems client={client} quote={quote} showAdvice={pendingReview} purpose={finalidade} costCenter={typeof head.centro_custo==="string"?head.centro_custo:undefined}/></Suspense>
  {quote.filial==="REDE"&&<section className="erp-surface rounded-lg border px-3 py-2">
   <h2 className="font-bold">Rateio por filial</h2>
   <ul className="mt-2 space-y-1 text-sm">{quote.itens.map((item,i)=><li key={item.produto_codigo+"-"+i}><strong>{item.produto_codigo}</strong>: {Array.isArray(item.rateio_filiais)&&item.rateio_filiais.length===6?item.rateio_filiais.map((v,index)=>{const qtd=reviewNumber(v);return qtd!==null&&qtd>0?["BDS","CG","RIO","CX","PG","AN"][index]+" "+num(qtd):null}).filter(Boolean).join(" · ")||"Não informado":"Não informado"}</li>)}</ul>
  </section>}
  {latest?.estado==="EM_REVISAO"&&historyOk&&<CommercialDecisionForm id={p_id} revision={latest.id} returnQuery={filterQuery}/>}
  {latest?.estado==="AUTORIZADO_SISCOM"&&<section className="rounded-xl border border-emerald-300 bg-emerald-50 p-4 text-sm text-emerald-900">
   <h2 className="font-bold">Lançamento manual autorizado</h2>
   <p className="mt-1">{quote.filial==="REDE"?"Lance separadamente nas filiais e quantidades do rateio abaixo. Não faça um único lançamento para a Rede.":"Use os dados deste pedido para conferir e lançar na filial "+purchaseBranchLabel(quote.filial)+"."} A autorização não é um lançamento concluído.</p>
  </section>}
  {latest?.estado==="AGUARDANDO_VERBA"&&<p className="erp-surface rounded-lg border px-3 py-2 text-sm">Registro da etapa financeira anterior. <Link className="font-semibold underline" href={"/compras/atendimento/rascunho/"+p_id}>Consultar registro</Link></p>}
  {!historyOk&&<p role="alert">Histórico indisponível. Decisões bloqueadas.</p>}
  {!!revisions.length&&<details className="erp-surface rounded-lg border px-3 py-2"><summary className="cursor-pointer font-semibold">Histórico de revisão</summary><ol className="mt-2 space-y-2">{revisions.map(r=><li key={r.id} className="border-t pt-2 text-sm"><strong>{commercialStatus[r.estado]??r.estado}</strong> · {date(r.registrado_em)}<p>{r.motivo}</p></li>)}</ol></details>}
 </main>
}
type Client=NonNullable<Awaited<ReturnType<typeof createSupabaseServerClient>>>
async function ReviewItems({client,quote,showAdvice,purpose,costCenter}:{client:Client;quote:Quote;showAdvice:boolean;purpose:string;costCenter?:string}){
 const advicePanel=(items:ReviewAdviceItem[])=>showAdvice?<CommercialReviewAdviceCard
  advice={buildCommercialReviewAdvice({items,scope:quote.filial,purpose,costCenter,delivery:quote.itens[0]?.chegada_prevista})}
  branch={purchaseBranchLabel(quote.filial)} multiple={items.length>1}/>:null
 const adviceItem=(item:Item,lastPrice:number|null,metrics:Partial<ReviewAdviceItem>={}):ReviewAdviceItem=>({
  code:item.produto_codigo,label:item.descricao||item.produto_codigo,quantity:reviewNumber(item.quantidade),
  price:reviewNumber(item.custo_unitario),lastPrice,stock:null,dde:null,projected:null,target:null,pending:null,service:false,...metrics,
 })
 const codes=[...new Set(quote.itens.map(i=>i.produto_codigo))].filter(s=>/^[A-Za-z0-9._-]{1,60}$/.test(s))
 const referenceRequest=codes.length?client.rpc("compras_ultimas_compras_rede",{p_filial:quote.filial,p_codigos:codes}):Promise.resolve(null)
 if(quote.filial===CASSILANDIA_PURCHASE_BRANCH){
 const result=await referenceRequest
 const prices=result&&!result.error?parseNetworkPurchaseReferences(result.data,codes):null
 return <><section className="erp-surface rounded-lg border px-3 py-2">
  <h2 className="font-bold">Itens do pedido</h2><p className="mt-1 text-xs text-muted-foreground">Cassilândia ainda não tem estoque, curva ABC ou DDE integrados.</p>
  <ul className="mt-3 divide-y">{quote.itens.map((i,j)=><li key={i.produto_codigo+"-"+j} className="flex flex-wrap justify-between gap-2 py-2 text-sm"><span><ReviewItemConsultation code={i.produto_codigo} description={i.descricao||i.produto_codigo} branch={quote.filial} target={null} unitCost={reviewNumber(i.custo_unitario)} quantity={reviewNumber(i.quantidade)} unit={i.unidade_medida}/> <span className="text-muted-foreground">· {i.produto_codigo}</span></span><span>{num(reviewNumber(i.quantidade))}{i.unidade_medida?" "+i.unidade_medida:""} · {price(i.custo_unitario)} / un. · Desc.: {num(reviewNumber(i.desconto_percentual))}%<PurchasePriceDifference price={i.custo_unitario} reference={prices?.[i.produto_codigo]?.cost}/></span></li>)}</ul>
 </section>
 {advicePanel(quote.itens.map(i=>adviceItem(i,prices?.[i.produto_codigo]?.cost??null)))}
 </>
 }
 const {base,month}=needDates()
 const [raw,stocks,configured,referencePrices]=await Promise.all([
  codes.length?readPurchaseNeedsRaw(client,quote.filial,base,codes):null,
  client.rpc("fn_gestao_revisao_estoque_itens",{p_id:quote.id}),
  codes.length?client.rpc("fn_compras_dde_plano_237",{p_codigos:codes,p_mes:month}):null,
  referenceRequest,
 ])
 const prices=referencePrices&&!referencePrices.error?parseNetworkPurchaseReferences(referencePrices.data,codes):null
 const byStock=new Map<string,number|null>((!stocks.error&&Array.isArray(stocks.data)?stocks.data:[]).map(r=>[String(r.produto_codigo),reviewNumber(r.estoque)]))
 const source=!raw?.error&&raw?.data?.base===base&&raw.data.filial===quote.filial?raw.data:null
 const branches=quote.filial==="REDE"?6:1
 const abcOk=source?.abc_filiais===branches
 const comparable=abcOk&&source?.estoque_filiais===branches
 const byCode=new Map<string,NeedProduct>((Array.isArray(source?.itens)?source.itens as NeedProduct[]:[]).map(r=>[r.produto_cod,r]))
 const need=raw&&source&&byCode.size?await loadPurchaseNeeds(client,quote.filial,base,month,codes,raw,AbortSignal.timeout(4500)).catch(()=>null):null
 const targets=new Map(need?.state==="ready"?need.rows.map(r=>[r.product.produto_cod,r.target]):[])
 const configuredByCode=new Map<string,{days:unknown;month:unknown}>(!configured?.error&&Array.isArray(configured?.data)?configured.data.map(r=>[String(r.produto_codigo),{days:r.dde_meta,month:r.competencia}]):[])
 const rows=quote.itens.map(item=>{
    const r=byCode.get(item.produto_codigo)
    const sales=abcOk?reviewNumber(r?.venda_qtde_90d):null
    const stock=reviewStock(byStock.get(item.produto_codigo),r?.estoque_qtde,comparable&&sales!==null&&sales>0)
    const target=reviewTarget(targets.get(item.produto_codigo),configuredByCode.get(item.produto_codigo),month)
    const dde=reviewCoverage(stock,sales,90,target.days)
    const projected=projectedReviewDde(stock,sales,90,reviewNumber(item.quantidade))
    const curve=abcOk?reviewCurves(r?.curvas_filiais,quote.filial):"—"
    return {item,r,sales,stock,target,dde,projected,curve}
 })
 return <><section className="erp-surface overflow-hidden rounded-xl border">
  <header className="px-3 py-2"><h2 className="font-bold">Itens e cobertura de estoque</h2><p className="mt-1 text-xs text-muted-foreground">Posição da filial do pedido · DDE físico pelo giro dos últimos 90 dias · Curva ABC histórica por filial · Base {base.split("-").reverse().join("/")}</p></header>
  <div className="overflow-x-auto"><table role="table" className="mobile-review-table mobile-review-items erp-table w-full min-w-[780px] text-left text-sm">
   <thead role="rowgroup"><tr role="row">{["Produto / serviço","Qtd. pedida","Preço unitário","Desc.","Estoque atual","Curva ABC","DDE atual → após receber","Cobertura"].map(v=><th key={v} scope="col" className="px-3 py-2">{v}</th>)}</tr></thead>
   <tbody role="rowgroup">{rows.map(({item,r,sales,stock,target,dde,projected,curve},i)=>{
    return <tr role="row" key={item.produto_codigo+"-"+i} className="border-t"><th role="rowheader" scope="row" className="px-3 py-2"><ReviewItemConsultation code={item.produto_codigo} description={item.descricao||item.produto_codigo} branch={quote.filial} target={target.days} unitCost={reviewNumber(item.custo_unitario)} referenceCost={reviewNumber(r?.ultimo_custo)} pending={reviewNumber(r?.pedido_pendente_qtde)} quantity={reviewNumber(item.quantidade)} unit={item.unidade_medida}/><span className="block text-xs font-normal text-muted-foreground">{item.produto_codigo}</span></th>
     <td role="cell" data-mobile-label="Quantidade" className="px-3 py-2 tabular-nums">{num(reviewNumber(item.quantidade))}{item.unidade_medida?" "+item.unidade_medida:""}</td><td role="cell" data-mobile-label="Preço unitário" className="px-3 py-2 tabular-nums">{price(item.custo_unitario)}<PurchasePriceDifference price={item.custo_unitario} reference={prices?.[item.produto_codigo]?.cost}/></td><td role="cell" data-mobile-label="Desconto" className="px-3 py-2 tabular-nums">{item.desconto_percentual==null?"—":num(reviewNumber(item.desconto_percentual))+"%"}</td>
     <td role="cell" data-mobile-label="Estoque" className="px-3 py-2 tabular-nums">{stock===null?<span className="text-xs text-muted-foreground">{stocks.error&&!comparable?"Consulta indisponível":"Sem registro na coleta"}</span>:num(stock)}</td><td role="cell" data-mobile-label="Curva ABC" className="px-3 py-2">{curve==="—"?<span className="text-xs text-muted-foreground">{abcOk?"Sem classificação":"Base ABC indisponível"}</span>:curve}</td>
     <td role="cell" data-mobile-label="DDE atual → após receber" className="whitespace-nowrap px-3 py-2 tabular-nums">{dde.days===null?<span className="text-xs text-muted-foreground">{sales===0?"Sem giro no período":"DDE indisponível"}</span>:num(dde.days)+" dias"}<span className="font-semibold"> → {projected===null?"—":num(projected)+" dias"}</span><span className="block text-xs text-muted-foreground">{target.days===null?"Sem meta cadastrada":(target.reference?"Meta cadastrada: ":"Meta do plano: ")+num(target.days)+" dias"}</span></td><td role="cell" data-mobile-label="Cobertura" className="px-3 py-2"><span className={"inline-block rounded-full border px-2 py-1 text-xs font-semibold "+reviewTone[dde.tone]}>{dde.label}</span></td></tr>
   })}</tbody>
  </table></div>
  <details className="border-t px-3 py-2 text-xs text-muted-foreground"><summary className="cursor-pointer">Como a cobertura é calculada</summary><p>O DDE após receber considera apenas a quantidade deste pedido. Verde: meta atendida. Amarelo: abaixo da meta. Vermelho: ruptura ou cobertura de até 15 dias quando abaixo da meta. Sem giro apurado ou sem meta (exceto ruptura) não recebe cor. A meta cadastrada é a referência mensal, usada quando o plano não retorna um valor. Serviços não têm cobertura de estoque.</p></details>
 </section>
 {advicePanel(rows.map(({item,r,stock,target,dde,projected})=>adviceItem(item,prices?.[item.produto_codigo]?.cost??null,{
  stock,target:target.days,dde:dde.days,projected,
  pending:reviewNumber(r?.pedido_pendente_qtde),
  service:r?.grupo_subgrupo==="SERVIÇOS"||r?.grupo_subgrupo==="MATERIAIS DE DESPESA",
 })))}
 </>
}
