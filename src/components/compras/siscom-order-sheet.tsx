import Link from "next/link"
import { declaredCostRows } from "@/domains/compras/domain/purchase-declared-costs"
import { PURCHASE_BRANCHES } from "@/domains/compras/domain/purchase-branch-allocation"

type Item={
 produto_codigo:string;descricao?:string|null;quantidade:number|string;custo_unitario:number|string;desconto_percentual:number|string;
 fornecedor?:string|null;comprador?:string|null;frete?:string|null;condicao_pagamento?:string|null;prazo_entrega_dias?:number|string|null;chegada_prevista?:string|null;
 rateio_filiais?:unknown;cabecalho_web?:unknown;dados_siscom_item?:unknown
}
type Quote={id:number;filial:string;itens:Item[];total:number|string;observacao:string|null;criado_em:string}
const money=new Intl.NumberFormat("pt-BR",{style:"currency",currency:"BRL",maximumFractionDigits:2})
const decimal=new Intl.NumberFormat("pt-BR",{maximumFractionDigits:6})
const field=(v:unknown)=>typeof v==="string"&&v.trim()?v:typeof v==="number"&&Number.isFinite(v)?String(v):null
const record=(v:unknown):Record<string,unknown>=>v&&typeof v==="object"&&!Array.isArray(v)?v as Record<string,unknown>:{}
const currency=(v:number)=>money.format(v)
function Field({label,value}:{label:string;value:unknown}){
 const display=field(value)
 return <div className="min-w-0 rounded-lg border border-border p-3"><dt className="text-xs text-muted-foreground">{label}</dt><dd className={display?"mt-1 whitespace-pre-wrap break-words text-sm font-medium":"mt-1 text-xs text-amber-500"}>{display??"Não registrado · conferir"}</dd></div>
}
function allocatedQty(item:Item,index:number):number|null{
 const parts=item.rateio_filiais
 if(!Array.isArray(parts)||parts.length!==PURCHASE_BRANCHES.length||parts.some(v=>typeof v!=="number"||!Number.isInteger(v)||v<0)||parts.reduce((sum,v)=>sum+v,0)!==Number(item.quantidade))return null
 return parts[index]
}
function Items({items,branchIndex}:{items:Item[];branchIndex?:number}){
 const rows=items.map(item=>({item,qty:branchIndex===undefined?Number(item.quantidade):allocatedQty(item,branchIndex)})).filter(r=>r.qty===null||r.qty>0)
 const total=rows.every(r=>r.qty!==null)?rows.reduce((sum,{item,qty})=>sum+Math.round(qty!*Number(item.custo_unitario)*(1-Number(item.desconto_percentual)/100)*100)/100,0):null
 return <><div className="overflow-x-auto"><table className="erp-table w-full min-w-[1050px] text-left text-xs"><thead><tr>{["Código SISCOM / produto","Quantidade","Preço unitário","Desconto %","Total comercial","IPI","ICMS","Frete item","ICMS ST"].map(h=><th key={h} className="p-3">{h}</th>)}</tr></thead><tbody>{rows.map(({item,qty},i)=>{
 const f=record(item.dados_siscom_item)
 return <tr key={item.produto_codigo+"-"+i}><td className="p-3 font-semibold">{item.produto_codigo}<p className="mt-1 text-muted-foreground">{item.descricao}</p></td><td className="p-3">{qty===null?"Rateio indisponível":decimal.format(qty)}</td><td className="p-3">{decimal.format(Number(item.custo_unitario))}</td><td className="p-3">{decimal.format(Number(item.desconto_percentual))}</td><td className="p-3">{qty===null?"—":currency(qty*Number(item.custo_unitario)*(1-Number(item.desconto_percentual)/100))}</td>{["ipi","icms","frete","icms_st"].map(key=><td className="p-3" key={key}>{field(f[key])??"Conferir"}</td>)}</tr>
 })}</tbody></table></div>{rows.length===0&&<p className="p-3 text-sm text-muted-foreground">Sem itens destinados a esta filial.</p>}<p className="p-3 text-sm font-semibold">Subtotal comercial: {total===null?"Indisponível":currency(total)}</p></>
}
export function SiscomOrderSheet({quote,internalId,linked,active}:{quote:Quote;internalId:number;linked:boolean;active:boolean}){
 const first=quote.itens[0],h=record(first?.cabecalho_web)
 const header=[["Filial",quote.filial],["Data do pedido (informada)",h.data_pedido],["Registro web",new Date(quote.criado_em).toLocaleString("pt-BR",{timeZone:"America/Campo_Grande"})],["Finalidade",h.finalidade],["Código fornecedor",h.fornecedor_codigo],["Fornecedor",first?.fornecedor],["Comprador",first?.comprador],["Código comprador",h.codigo_comprador],["Contato",h.contato],["Referência",h.referencia],["Condição pagamento",first?.condicao_pagamento],["Código condição",h.codigo_condicao],["Prazo entrega (dias)",first?.prazo_entrega_dias],["Chegada prevista",first?.chegada_prevista],["Modalidade frete",first?.frete],["Valor frete (R$)",h.valor_frete],["Encargos (R$)",h.encargos],["Dólar / cotação",h.dolar],["Transportadora",h.transportadora],["Código transportadora",h.codigo_transportadora],["Endereço de entrega",h.endereco_entrega],["Observações",quote.observacao],["Informações fiscais",h.informacoes_fiscais],...declaredCostRows(h).map(cost=>[cost.label+" · informado",cost.value])]
 const missing=header.filter(([,v])=>field(v)===null).length
 return <section id="ficha-siscom" className="erp-surface scroll-mt-24 space-y-5 rounded-2xl p-5 sm:p-6">
 <div className="flex flex-wrap items-start justify-between gap-3"><div><p className="text-xs font-bold uppercase tracking-wide text-cyan-500">Ficha de transcrição · Pedido web #{internalId}</p><h2 className="mt-2 text-xl font-bold">Dados para lançamento manual no SISCOM</h2><p className="mt-2 text-sm text-muted-foreground">Consulte a negociação preservada, não os preços atuais do catálogo. {linked?"Pedido com vínculo registrado.":active?"Confira autorização e dados antes de lançar.":"Pedido interno não ativo: não utilize para lançar."}</p></div><Link href="/compras/pedidos-web" className="text-sm font-semibold underline">Voltar à fila de pedidos web</Link></div>
 <p className="rounded-lg border border-amber-500/30 p-3 text-xs">Campos sem registro: {missing} no cabeçalho. Ausência não equivale a zero nem significa necessariamente campo obrigatório. Confirme no SISCOM o preenchimento exigido, alíquotas, valores fiscais, códigos e encargos antes de emitir. Total web é comercial, não fiscal; impostos/fretes informados não são somados automaticamente.</p>
 <h3 className="font-semibold">1. Cabeçalho e condições comerciais</h3><dl className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">{header.map(([label,value])=><Field key={String(label)} label={String(label)} value={value}/>)}</dl>
 <h3 className="font-semibold">2. Itens do pedido</h3><Items items={quote.itens}/>
 <p className="text-sm font-semibold">Total gravado: {currency(Number(quote.total))}</p>
 {quote.filial==="REDE"&&<><h3 className="font-semibold">3. Quantidades para lançamento por filial</h3><p className="text-xs text-muted-foreground">Cada filial recebe somente suas quantidades do rateio gravado. Não replique o cabeçalho consolidado sem conferir transportadora, endereço, impostos e encargos locais. O vínculo individual de pedidos da rede ainda não está disponível.</p>{PURCHASE_BRANCHES.map((branch,index)=><details key={branch} className="rounded-lg border border-border p-3"><summary className="cursor-pointer font-semibold">{branch}</summary><Items items={quote.itens} branchIndex={index}/></details>)}</>}
 </section>
}
