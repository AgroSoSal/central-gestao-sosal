"use client"

import Link from "next/link"
import { buyerOrderNotice, readBuyerOrderOutcome } from "@/domains/compras/domain/buyer-order-outcome"
import { buyerQuery } from "@/app/compras/novo-pedido/buyer-query"
import { useEffect, useRef, useState, type FormEvent } from "react"
import { createSupabaseBrowserClient } from "@/lib/supabase/client"

type Option = { codigo: string; nome: string }
type OrderItem = Option & { quantidade: string; custo: string }
type Options = { fornecedores: Option[]; produtos: Option[] }
type Row = { pedido: string; codigo: string; produto: string; fornecedor: string; recebido: number; pendente: number }
type OwnOrder = { id: number; fornecedor: string; estado: string; total: number }
const portal = "/compras/portal/comprador"
const field = "w-full rounded-lg border bg-background px-3 py-2 text-sm"
const button = "rounded-lg border px-4 py-2 text-sm font-semibold disabled:opacity-50"
const primary = button+" bg-primary text-primary-foreground"
const panel = "erp-surface space-y-4 rounded-xl border p-5"
const money = new Intl.NumberFormat("pt-BR",{style:"currency",currency:"BRL"})

function useQuery<T>(name: string, args: Record<string,string|number>, revision=0) {
 const key=JSON.stringify(args)
 const [result,setResult]=useState<{key:string; data:T|null; error:string}>()
 const request=name+key+revision
 useEffect(()=>{
  let current=true
  async function read(){
   try {
    const {data,error}=await buyerQuery(name,JSON.parse(key))
    if(error)throw error
    if(current)setResult({key:request,data:data as T,error:""})
   } catch {if(current)setResult({key:request,data:null,error:"Falha ao consultar. Atualize a página e tente novamente."})}
  }
  void read()
  return ()=>{current=false}
 },[key,name,request])
 return result?.key===request?result:{data:null,error:""}
}

export function BuyerWorkstation({order=false,email,initialBranches}:{order?:boolean;email?:string;initialBranches?:string[]}){
 const branches=initialBranches??[]
 const error=branches.length?"":"Nenhuma filial disponível para esta conta."
 const [selected,setSelected]=useState("")
 const branch=branches?.includes(selected)?selected:branches?.includes("BDS")?"BDS":branches?.[0]
 return <main className="mx-auto max-w-[1240px] space-y-4 pb-10">
  <header className={panel}><div className="flex flex-wrap items-center justify-between gap-3"><div>
  <h1 className="text-2xl font-bold">{order?"Novo pedido de compra":"Portal do Comprador"}</h1>
  <p className="text-sm text-muted-foreground">{email}</p></div>
  <Link className={order?button:primary} href={order?portal:"/compras/novo-pedido"}>{order?"Voltar a Compras":"Novo pedido"}</Link></div>
  <label className="block max-w-xs text-sm">Filial<select value={branch??""} onChange={e=>setSelected(e.target.value)} className={field}>{branches?.map(b=><option key={b}>{b}</option>)}</select></label></header>
  {error?<p role="alert">{error}</p>:branch?(order?<OrderForm key={branch} branch={branch}/>:<Portfolio key={branch} branch={branch}/>):<p role="status">{branches?"Solicite ao Master a atribuição de uma filial.":"Carregando filiais…"}</p>}
 </main>
}

function Portfolio({branch}:{branch:string}){
 const [search,setSearch]=useState(""),[filter,setFilter]=useState(""),[page,setPage]=useState(1),[revision,setRevision]=useState(0)
 const [message,setMessage]=useState(""),[busy,setBusy]=useState(false)
 const [edit,setEdit]=useState<Row|null>(null),[date,setDate]=useState(""),[stock,setStock]=useState(false)
 async function delivery(){if(!edit||!date||busy)return;setBusy(true);try{const res=await createSupabaseBrowserClient()?.rpc("compras_comprador_previsao",{p_filial:branch,p_pedido:edit.pedido,p_codigo:edit.codigo,p_data:date});if(!res||res.error)throw Error();setMessage("Previsão de entrega registrada.");setEdit(null)}catch{setMessage("Previsão não registrada. Confira se o pedido está aprovado e pendente.")}finally{setBusy(false)}}
 const orders=useQuery<OwnOrder[]>("compras_comprador_meus_pedidos",{p_filial:branch},revision)
 const rows=useQuery<Row[]>("compras_comprador_carteira",{p_filial:branch,p_busca:filter,p_pagina:page})
 async function submitDraft(id:number){
  setBusy(true)
  try{
   const result=await buyerQuery("compras_comprador_enviar_avaliar",{p_id:id})
   const outcome=readBuyerOrderOutcome(result.data)
   if(result.error||!outcome)throw Error()
   setMessage(buyerOrderNotice(outcome));setRevision(v=>v+1)
  }catch{setMessage("Falha ao enviar o rascunho. Tente novamente.")}finally{setBusy(false)}
 }
 return <><section className={panel}><h2 className="font-bold">Meus pedidos</h2>
 {orders.error||(!orders.data?"Carregando pedidos…":orders.data.length===0?"Nenhum pedido registrado nesta filial.":null)}
 {orders.data?.map(o=><div key={o.id} className="flex flex-wrap items-center justify-between gap-2 border-b py-2 text-sm">
 <strong>#{o.id} · {o.fornecedor}</strong><span>{money.format(o.total)} · {o.estado.replaceAll("_"," ")}</span>
 {o.estado==="RASCUNHO"&&<button disabled={busy} className={button} onClick={()=>submitDraft(o.id)}>Enviar e avaliar pelo OTB</button>}</div>)}<p role="status">{message}</p></section>
 <section className={panel}><h2 className="font-bold">Carteira de pedidos da filial</h2>
 <form className="flex gap-2" onSubmit={e=>{e.preventDefault();setFilter(search.trim());setPage(1)}}><input aria-label="Buscar pedido, fornecedor ou produto" className={field} placeholder="Pedido, fornecedor ou produto" maxLength={100} value={search} onChange={e=>setSearch(e.target.value)}/><button className={button}>Buscar</button></form>
 {rows.error||(!rows.data?"Carregando carteira…":rows.data.length===0?"Nenhum item encontrado.":null)}
 {!!rows.data?.length&&<div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead><tr>{["Pedido","Fornecedor","Produto","Recebido","Pendente","Entrega"].map(h=><th className="p-2" key={h}>{h}</th>)}</tr></thead><tbody>{rows.data.map((r,i)=><tr key={i} className="border-t"><td className="p-2">{r.pedido}</td><td>{r.fornecedor}</td><td>{r.codigo} · {r.produto}</td><td>{r.recebido}</td><td>{r.pendente}</td><td><button className={button} disabled={Number(r.pendente)<=0} onClick={()=>{setEdit(r);setDate("")}}>Previsão</button></td></tr>)}</tbody></table></div>}
 <div className="flex items-center gap-3"><button className={button} disabled={page===1} onClick={()=>setPage(v=>v-1)}>Anterior</button><span>{page}</span><button className={button} disabled={rows.data?.length!==50} onClick={()=>setPage(v=>v+1)}>Próxima</button></div>{edit&&<div className="flex flex-wrap items-end gap-2"><label>Previsão · {edit.pedido} / {edit.codigo}<input className={field} type="date" value={date} onChange={e=>setDate(e.target.value)}/></label><button className={button} disabled={!date||busy} onClick={delivery}>Salvar previsão</button></div>}</section><section className={panel}><button className={button} onClick={()=>setStock(!stock)}>{stock?"Fechar consulta de estoque":"Consultar rupturas e estoque nas outras filiais"}</button>{stock&&<StockReview branch={branch}/>}</section></>
}

function OrderForm({branch}:{branch:string}){
 const [query,setQuery]=useState(""),[term,setTerm]=useState("")
 const options=useQuery<Options>("compras_comprador_opcoes",{p_filial:branch,p_busca:term})
 const [supplier,setSupplier]=useState(""),[items,setItems]=useState<OrderItem[]>([])
 const [freight,setFreight]=useState("CIF"),[terms,setTerms]=useState(""),[delivery,setDelivery]=useState(""),[notes,setNotes]=useState("")
 const [busy,setBusy]=useState(false),[message,setMessage]=useState(""),[done,setDone]=useState(false)
 const request=useRef({payload:"",id:""})
 async function save(e:FormEvent<HTMLFormElement>){
  e.preventDefault()
  if(busy||done||!items.length)return
  const send=((e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement|null)?.value==="send"
  const args={p_filial:branch,p_fornecedor:supplier,p_frete:freight,p_condicao:terms,p_entrega:delivery,p_observacao:notes,p_itens:items.map(i=>({codigo:i.codigo,quantidade:Number(i.quantidade),custo:Number(i.custo)}))}
  const payload=JSON.stringify(args)
  if(request.current.payload!==payload)request.current={payload,id:crypto.randomUUID()}
  setBusy(true)
  try{
   const result=await buyerQuery(send?"compras_comprador_gravar_avaliar":"compras_comprador_gravar",{...args,p_requisicao:request.current.id,p_enviar:send})
   if(!result||result.error)throw Error(result?.error?.message)
   const outcome=send?readBuyerOrderOutcome(result.data):null
   if(send&&!outcome)throw Error()
   setMessage(outcome?buyerOrderNotice(outcome):"Rascunho salvo. Nº "+result.data);setDone(true)
  }catch{setMessage("Não foi possível confirmar a gravação. Confira os campos e tente novamente.")}finally{setBusy(false)}
 }
 function add(p:Option){if(items.length<40&&!items.some(i=>i.codigo===p.codigo))setItems([...items,{...p,quantidade:"1",custo:""}])}
 if(done)return <section className={panel}><p role="status">{message}</p><Link href="/compras/comprador/pedidos" className={button}>Ver meus pedidos</Link></section>
 return <form onSubmit={save} className={panel}><fieldset disabled={busy} className="space-y-4">
 <div className="grid gap-3 sm:grid-cols-2"><label>Fornecedor<select className={field} required value={supplier} onChange={e=>setSupplier(e.target.value)}><option value="">Selecione</option>{options.data?.fornecedores.map(f=><option key={f.codigo} value={f.codigo}>{f.nome}</option>)}</select></label>
 <label>Frete<select className={field} value={freight} onChange={e=>setFreight(e.target.value)}><option>CIF</option><option>FOB</option></select></label>
 <label>Condição de pagamento<input required maxLength={120} className={field} value={terms} onChange={e=>setTerms(e.target.value)}/></label>
 <label>Entrega prevista<input type="date" required className={field} value={delivery} onChange={e=>setDelivery(e.target.value)}/></label></div>
 <label className="block">Produto</label><div className="flex gap-2"><input className={field} aria-label="Código ou descrição" placeholder="Código ou descrição" value={query} maxLength={100} onChange={e=>setQuery(e.target.value)} onKeyDown={e=>{if(e.key==="Enter"){e.preventDefault();setTerm(query.trim())}}}/><button type="button" className={button} disabled={query.trim().length<2} onClick={()=>setTerm(query.trim())}>Pesquisar</button></div>
 {options.error&&<p role="alert">{options.error}</p>}{term&&options.data?.produtos.length===0&&<p>Nenhum produto encontrado.</p>}
 <div className="max-h-48 overflow-auto">{options.data?.produtos.map(p=><button type="button" className="block w-full border-b py-2 text-left text-sm" disabled={items.some(i=>i.codigo===p.codigo)||items.length>=40} key={p.codigo} onClick={()=>add(p)}>Adicionar · {p.codigo} · {p.nome}</button>)}</div>
 {items.map((i,index)=><div className="grid items-end gap-2 border-t py-2 sm:grid-cols-4" key={i.codigo}><strong>{i.nome}</strong>
 {(["quantidade","custo"] as const).map(k=><label key={k}>{k==="custo"?"Preço unitário (R$)":"Quantidade"}<input type="number" required min={k==="custo"?"0.01":"1"} step={k==="custo"?"0.01":"1"} max="100000000" className={field} value={i[k]} onChange={e=>setItems(items.map((v,j)=>index===j?{...v,[k]:e.target.value}:v))}/></label>)}<button type="button" className={button} onClick={()=>setItems(items.filter(v=>v.codigo!==i.codigo))}>Remover</button></div>)}
 <label className="block">Observação<textarea className={field} maxLength={500} value={notes} onChange={e=>setNotes(e.target.value)}/></label>
 <strong>Total · {money.format(items.reduce((n,i)=>n+Number(i.quantidade)*Number(i.custo),0))}</strong>
 <div className="flex flex-wrap gap-2"><button className={button} disabled={!items.length} value="draft">Salvar rascunho</button><button className={primary} disabled={!items.length} value="send">Enviar para análise</button></div></fieldset><p role="status">{message}</p></form>
}

type Review = {cotacao:number; revisao:number; filial:string; comprador:string; fornecedor:string; total:number; itens:{produto_codigo:string;descricao:string;quantidade:number;custo_unitario:number}[]}
export function MasterBuyerQueue(){
 const [revision,setRevision]=useState(0),[busy,setBusy]=useState(false),[message,setMessage]=useState("")
 const [notes,setNotes]=useState<Record<number,string>>({})
 const reviews=useQuery<Review[]>("compras_master_fila",{},revision)
 async function decide(row:Review,action:"VALIDAR"|"DEVOLVER"){
   const reason=notes[row.cotacao]?.trim()
   if(!reason||reason.length<5){setMessage("Informe um motivo de ao menos cinco caracteres.");return}
   setBusy(true)
   try{
    const result=await createSupabaseBrowserClient()?.rpc("fn_gestao_pedido_revisao_registrar",{p_id:row.cotacao,p_esperado:row.revisao,p_acao:action,p_motivo:reason})
    if(!result||result.error) throw Error()
    setMessage("Decisão registrada no pedido #"+row.cotacao+".")
   }catch{setMessage("Decisão não confirmada. Confira a situação do pedido.")}finally{setRevision(v=>v+1);setBusy(false)}
 }
 return <section className={panel}><div className="flex items-center justify-between"><h2 className="text-lg font-bold">Pedidos da equipe para análise</h2><button className={button} onClick={()=>setRevision(v=>v+1)}>Atualizar</button></div>
 {reviews.error||(!reviews.data?"Consultando fila…":!reviews.data.length?"Nenhum pedido aguardando análise.":null)}
 {reviews.data?.map(row=><details key={row.cotacao} className="rounded-lg border p-3"><summary className="cursor-pointer font-semibold">#{row.cotacao} · {row.filial} · {row.fornecedor} · {money.format(row.total)}</summary>
 <p className="my-2 text-sm">Comprador · {row.comprador}</p>{row.itens.map(i=><p className="border-t py-1 text-sm" key={i.produto_codigo}>{i.produto_codigo} · {i.descricao} · {i.quantidade} × {money.format(i.custo_unitario)}</p>)}
 <label>Motivo da decisão<input className={field} maxLength={500} value={notes[row.cotacao]??""} onChange={e=>setNotes({...notes,[row.cotacao]:e.target.value})}/></label>
 <div className="mt-2 flex gap-2"><button disabled={busy} className={primary} onClick={()=>decide(row,"VALIDAR")}>Validar para verba</button><button disabled={busy} className={button} onClick={()=>decide(row,"DEVOLVER")}>Devolver</button></div></details>)}<p role="status">{message}</p></section>
}

function StockReview({branch}:{branch:string}){
 const [page,setPage]=useState(1)
 const rows=useQuery<{codigo:string;produto:string;vendas_90d:number;estoque:number;outras_filiais:Record<string,number>}[]>("compras_comprador_rupturas",{p_filial:branch,p_pagina:page})
 return <div className="space-y-2"><h3 className="font-bold">Itens com venda em 90 dias e estoque zerado ou negativo</h3>{rows.error||(!rows.data?"Carregando estoque…":!rows.data.length?"Nenhum item nesta página.":null)}
 {rows.data?.map(r=><div key={r.codigo} className="border-b py-2 text-sm"><strong>{r.codigo} · {r.produto}</strong><p>Estoque: {r.estoque} · Venda em 90 dias: {r.vendas_90d}</p><p>Saldo físico em outras filiais: {Object.entries(r.outras_filiais).map(([b,n])=>b+" ("+n+")").join(", ")||"nenhum"}</p></div>)}
 <button className={button} disabled={page===1} onClick={()=>setPage(page-1)}>Anterior</button> <button className={button} disabled={rows.data?.length!==50} onClick={()=>setPage(page+1)}>Próxima</button></div>
}
