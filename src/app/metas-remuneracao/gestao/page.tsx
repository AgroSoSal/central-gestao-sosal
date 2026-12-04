import Link from "next/link"
import { Suspense } from "react"
import { connection } from "next/server"
import { redirect } from "next/navigation"
import { revalidatePath } from "next/cache"
import { createSupabaseServerClient } from "@/lib/supabase/server"

type Row=Record<string,unknown>
type Config={lojas:Row[];lojas_linhas:Row[];linhas:Row[];itens:Row[];regua:Row|null;decisoes:Row[];dde_config:Row|null;origem_meta_venda:string}
type Summary={tipo:string;chave:string;nome:string;venda_real:number|null;venda_ritmo:number|null;margem_pct:number|null;total:number|null;cartoes:{indicador:string;atingimento:number|null}[]}
const names:Record<string,string>={"1":"Nutrição","2":"Saúde","3":"Outros","4":"Pastagem"}
const indicators:Record<string,string>={venda:"Venda",margem:"Margem",dde:"DDE",rotativo:"Rotativo",inad:"Inadimplência",venda_130:"Supermeta"}
const money=(n:number|null)=>n==null?"—":new Intl.NumberFormat("pt-BR",{style:"currency",currency:"BRL"}).format(n)
const percent=(n:number|null)=>n==null?"—":new Intl.NumberFormat("pt-BR",{style:"percent",maximumFractionDigits:2}).format(n)
const cls="rounded-xl border border-slate-200 bg-white p-5 text-slate-900 shadow-sm"
const input="w-full rounded-md border border-slate-300 bg-white p-2 text-sm text-slate-900"
const btn="rounded-md bg-[#0e1e4f] px-4 py-2 text-sm font-semibold text-white"
const str=(v:unknown)=>v==null?"":String(v)
const fieldLabels:Record<string,string>={meta_venda:"Meta de venda (R$)",margem_meta_pct:"Meta de margem (fração)",fixo_mensal:"Fixo mensal (R$)",dde_max:"DDE máximo (dias)",inad_max_pct:"Inadimplência máxima (fração)",margem_ref_pct:"Margem de referência (fração)",margem_base_sb_pct:"Margem base do sistema (fração)",desp_orcamento:"Orçamento despesas (R$)",clientes_ativos_ref:"Meta de clientes ativos",clientes_novos_ref:"Meta de clientes novos",inclui_mp:"Incluir matéria-prima",escopo_venda:"Escopo da venda",modo_pagamento:"Modo de pagamento"}
const storeFields=["fixo_mensal","dde_max","inad_max_pct","margem_ref_pct","margem_base_sb_pct","desp_orcamento","clientes_ativos_ref","clientes_novos_ref","inclui_mp"]
const lineFields=["meta_venda","margem_meta_pct","fixo_mensal","dde_max","inad_max_pct","inclui_mp","escopo_venda","modo_pagamento"]
function currentMonth(){const parts=new Intl.DateTimeFormat("en-US",{timeZone:"America/Cuiaba",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(new Date());const num=(k:string)=>Number(parts.find(p=>p.type===k)?.value);return new Date(Date.UTC(num("year"),num("month")-1+(num("day")>=26?1:0),1)).toISOString().slice(0,10)}
function monthParam(raw:string|undefined){return raw&&/^\d{4}-\d{2}$/.test(raw)?raw+"-01":currentMonth()}
function num(form:FormData,name:string){const s=String(form.get(name)??"").trim();if(!s)return null;if(!/^\d+(\.\d+)?$/.test(s))throw new Error("invalid number");return s}
async function save(form:FormData){
  "use server"
  const mes=String(form.get("mes")??"")
  const tipo=String(form.get("tipo")??"")
  const returnTo="/metas-remuneracao/gestao?aba=metas&mes="+encodeURIComponent(mes.slice(0,7))
  const client=await createSupabaseServerClient()
  if(!client)redirect(returnTo+"&status=erro")
  const {data:{user}}=await client.auth.getUser()
  if(!user)redirect("/metas-remuneracao")
  let failed=true
  try {
    let result
    if(tipo==="dde"){
      result=await client.rpc("erp_remuneracao_salvar_dde",{p_mes:mes,p_corte:String(form.get("corte_chegada")??"")||null,p_min:num(form,"fator_min"),p_max:num(form,"fator_max"),p_sem:String(form.get("sem_previsao"))})
    }else if(tipo==="item"){
      result=await client.rpc("erp_remuneracao_salvar_item",{p_mes:mes,p_linha:Number(form.get("linha")),p_indicador:String(form.get("indicador")),p_valor:num(form,"valor_fixo"),p_pct:num(form,"pct_lucro"),p_min:num(form,"atingimento_min"),p_paga:form.get("paga")==="true"})
    }else if(tipo==="regua"){
      result=await client.rpc("erp_remuneracao_salvar_regua",{p_mes:mes,p_pesos:JSON.parse(String(form.get("pesos"))),p_faixas:JSON.parse(String(form.get("faixas"))),p_base:num(form,"base_pct"),p_teto:num(form,"teto_rotativo")})
    }else if(["loja","linha","loja_linha"].includes(tipo)){
      const keys=tipo==="loja"?storeFields:tipo==="linha"?lineFields:["meta_venda","margem_meta_pct"]
      const patch:Record<string,unknown>={}
      for(const k of keys){patch[k]=k==="inclui_mp"?form.get(k)==="true":k==="escopo_venda"||k==="modo_pagamento"?String(form.get(k)):num(form,k)}
      result=await client.rpc("erp_remuneracao_salvar_meta",{p_tipo:tipo,p_mes:mes,p_chave:String(form.get("chave")??""),p_linha:form.has("linha")?Number(form.get("linha")):null,p_dados:patch})
    }
    failed=!result||Boolean(result.error)
  }catch{failed=true}
  revalidatePath("/metas-remuneracao")
  revalidatePath("/metas-remuneracao/gestao")
  redirect(returnTo+(failed?"&status=erro":"&status=ok"))
}
function Num({name,label,value,required=false}:{name:string;label:string;value:unknown;required?:boolean}){return <label className="grid gap-1 text-xs font-medium text-slate-600">{label}<input className={input} name={name} type="number" min="0" step="any" defaultValue={str(value)} required={required}/></label>}
function Choice({name,label,value,options}:{name:string;label:string;value:unknown;options:[string,string][]}){return <label className="grid gap-1 text-xs font-medium text-slate-600">{label}<select name={name} defaultValue={str(value)} className={input}>{options.map(([key,text])=><option key={key} value={key}>{text}</option>)}</select></label>}
function Field({name,row}:{name:string;row:Row}){if(name==="inclui_mp")return <Choice name={name} label={fieldLabels[name]} value={row[name]} options={[["true","Sim"],["false","Não"]]}/>;if(name==="escopo_venda")return <Choice name={name} label={fieldLabels[name]} value={row[name]} options={[["rede","Rede inteira"],["6_lojas","Seis lojas"]]}/>;if(name==="modo_pagamento")return <Choice name={name} label={fieldLabels[name]} value={row[name]} options={[["fixo","Valores fixos por indicador"],["percentual_lucro","Percentual do lucro"],["acompanhamento","Somente acompanhamento"]]}/>;return <Num name={name} label={fieldLabels[name]??name} value={row[name]}/>}
function MetaForm({tipo,row,fields,mes,locked}:{tipo:string;row:Row;fields:string[];mes:string;locked:boolean}){return <form action={save} className="space-y-3"><input type="hidden" name="tipo" value={tipo}/><input type="hidden" name="mes" value={mes}/><input type="hidden" name="chave" value={str(row.loja)}/>{row.linha!=null&&<input type="hidden" name="linha" value={str(row.linha)}/>}<fieldset disabled={locked} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{fields.map(name=><Field key={name} name={name} row={row}/>)}</fieldset><p className="text-xs text-slate-500">Vigência da referência: {str(row.mes)}</p>{!locked&&<button className={btn}>Salvar competência</button>}</form>}
type Props={searchParams:Promise<{aba?:string;mes?:string;status?:string}>}
export default function ManagementPage(props:Props){return <Suspense fallback={<p role="status">Carregando gestão de metas…</p>}><Content {...props}/></Suspense>}
async function Content({searchParams}:Props){
  await connection()
  const params=await searchParams
  const client=await createSupabaseServerClient()
  if(!client)return <p>Conexão indisponível.</p>
  const {data:{user}}=await client.auth.getUser()
  if(!user)return <p>Entre para continuar.</p>
  const {data:catalog,error:catalogError}=await client.rpc("erp_remuneracao_catalogo")
  if(catalogError||!catalog?.diretoria)return <section className={cls}>Acesso restrito à diretoria.</section>
  const mes=monthParam(params.mes), locked=mes<currentMonth(), configTab=params.aba==="metas"
  const {data,error}=configTab?await client.rpc("erp_remuneracao_configuracao",{p_mes:mes}):await client.rpc("erp_remuneracao_resumo")
  const cfg=configTab?data as Config|null:null
  const summary=!configTab?data as Summary[]|null:null
  return <div className="space-y-5">
  <header className="rounded-2xl bg-[#0e1e4f] p-6 text-white"><Link href="/metas-remuneracao" className="text-sm text-blue-200">← Voltar aos painéis</Link><h1 className="mt-3 text-3xl font-semibold">Gestão da diretoria</h1><p className="mt-2 text-sm text-blue-100">Metas e parâmetros auditáveis · ambiente de homologação</p></header>
  <nav className="flex flex-wrap gap-2"><Link className="rounded-md border bg-white px-4 py-2 text-sm font-semibold text-slate-800" href="/metas-remuneracao/analise">Filtros combináveis</Link><Link className={configTab?"rounded-md border px-4 py-2":"rounded-md bg-[#0e1e4f] px-4 py-2 text-white"} href="/metas-remuneracao/gestao">Visão consolidada</Link><Link className={configTab?"rounded-md bg-[#0e1e4f] px-4 py-2 text-white":"rounded-md border px-4 py-2"} href="/metas-remuneracao/gestao?aba=metas">Metas e parâmetros</Link></nav>
  {error&&<p role="alert" className={cls}>Não foi possível carregar os dados autorizados.</p>}
  {summary&&<section className={cls}><h2 className="mb-4 text-xl font-bold">Rede · prévia do mês comercial</h2><p className="mb-4 text-sm text-amber-800">Valores de remuneração não homologados. Não utilizar para pagamento.</p><div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead className="border-b text-slate-500"><tr>{["Painel","Venda realizada","Venda no ritmo","Margem","Prévia de remuneração"].map(t=><th className="p-3" key={t}>{t}</th>)}</tr></thead><tbody>{summary.map(s=><tr key={s.tipo+s.chave} className="border-b border-slate-100"><td className="p-3 font-semibold"><Link className="text-[#0e1e4f] underline" href={"/metas-remuneracao?tipo="+s.tipo+"&chave="+encodeURIComponent(s.chave)}>{s.nome}</Link><span className="ml-1 text-xs text-slate-500">{s.tipo==="loja"?"Loja":"Linha"}</span></td><td className="p-3">{money(s.venda_real)}</td><td className="p-3">{money(s.venda_ritmo)}</td><td className="p-3">{percent(s.margem_pct)}</td><td className="p-3">{money(s.total)}</td></tr>)}</tbody></table></div></section>}
  {cfg&&<>
  <section className={cls}><form className="flex flex-wrap items-end gap-3"><input type="hidden" name="aba" value="metas"/><label className="grid gap-1 text-sm">Competência<input type="month" className={input} name="mes" defaultValue={mes.slice(0,7)}/></label><button className={btn}>Consultar</button></form><p className="mt-3 text-sm text-slate-600">Mês sem cadastro usa a última vigência anterior. Salvar cria ou atualiza a competência selecionada. Percentuais são frações decimais: 0,10 representa 10%.</p><p className="mt-2 text-sm text-amber-800">{cfg.origem_meta_venda}</p>{locked&&<p className="mt-2 font-semibold text-amber-800">Competência anterior: somente leitura.</p>}{params.status&&<p role="status" className="mt-3 font-medium">{params.status==="ok"?"Parâmetro salvo e auditado.":"Não foi possível salvar. Verifique os campos e a competência."}</p>}</section>
  <section className={cls}><h2 className="text-xl font-bold">Metas das lojas</h2><p className="mb-4 mt-2 text-sm text-slate-600">A venda consolidada e margem ponderada são derivadas das quatro linhas.</p>{cfg.lojas.map(r=><details key={str(r.loja)} className="border-t py-4"><summary className="cursor-pointer font-semibold">{str(r.loja)} · {money(Number(r.meta_venda))} · {percent(Number(r.margem_meta_pct))}</summary><div className="mt-4"><MetaForm tipo="loja" row={r} fields={storeFields} mes={mes} locked={locked}/></div><div className="mt-5 grid gap-3 md:grid-cols-2">{cfg.lojas_linhas.filter(x=>x.loja===r.loja).map(x=><div key={str(x.linha)} className="rounded-lg border p-4"><h3 className="mb-3 font-semibold">{names[str(x.linha)]}</h3><MetaForm tipo="loja_linha" row={x} fields={["meta_venda","margem_meta_pct"]} mes={mes} locked={locked}/></div>)}</div></details>)}</section>
  <section className={cls}><h2 className="mb-4 text-xl font-bold">Metas das linhas</h2>{cfg.linhas.map(r=><details key={str(r.linha)} className="border-t py-4"><summary className="cursor-pointer font-semibold">{names[str(r.linha)]}</summary><div className="mt-4"><MetaForm tipo="linha" row={r} fields={lineFields} mes={mes} locked={locked}/></div><h3 className="mb-3 mt-6 font-semibold">Itens de pagamento</h3><div className="grid gap-3 md:grid-cols-2">{cfg.itens.filter(x=>x.linha===r.linha).map(x=><form key={str(x.indicador)} action={save} className="space-y-3 rounded-lg border p-4"><input type="hidden" name="tipo" value="item"/><input type="hidden" name="mes" value={mes}/><input type="hidden" name="linha" value={str(x.linha)}/><input type="hidden" name="indicador" value={str(x.indicador)}/><strong>{indicators[str(x.indicador)]??str(x.indicador)}</strong><fieldset disabled={locked} className="grid gap-2"><Num name="valor_fixo" label="Valor fixo (R$)" value={x.valor_fixo}/><Num name="pct_lucro" label="Fração do lucro" value={x.pct_lucro}/><Num name="atingimento_min" label="Atingimento mínimo (fração)" value={x.atingimento_min}/><Choice name="paga" label="Remunera" value={x.paga} options={[["true","Sim"],["false","Não"]]}/></fieldset>{!locked&&<button className={btn}>Salvar item</button>}</form>)}</div></details>)}</section>
  {cfg.regua&&<section className={cls}><h2 className="mb-4 text-xl font-bold">Régua de remuneração das lojas</h2><form action={save} className="space-y-3"><input type="hidden" name="tipo" value="regua"/><input type="hidden" name="mes" value={mes}/><fieldset disabled={locked} className="grid gap-3 sm:grid-cols-2"><Num name="base_pct" label="Percentual-base (fração)" value={cfg.regua.base_pct}/><Num name="teto_rotativo" label="Teto rotativo (fração)" value={cfg.regua.teto_rotativo}/><label className="grid gap-1 text-xs text-slate-600">Pesos por indicador (JSON)<textarea required className={input+" font-mono"} name="pesos" rows={8} defaultValue={JSON.stringify(cfg.regua.pesos,null,2)}/></label><label className="grid gap-1 text-xs text-slate-600">Faixas de atingimento e multiplicadores (JSON)<textarea required className={input+" font-mono"} name="faixas" rows={8} defaultValue={JSON.stringify(cfg.regua.faixas,null,2)}/></label></fieldset>{!locked&&<button className={btn}>Salvar régua</button>}</form></section>}
  {cfg.dde_config&&<section className={cls}><h2 className="mb-4 text-xl font-bold">Parâmetros de DDE</h2><form action={save} className="space-y-3"><input type="hidden" name="tipo" value="dde"/><input type="hidden" name="mes" value={mes}/><fieldset disabled={locked} className="grid gap-3 sm:grid-cols-2"><label className="grid gap-1 text-xs text-slate-600">Corte de chegada (data exclusiva)<input type="date" name="corte_chegada" className={input} defaultValue={str(cfg.dde_config.corte_chegada)}/></label><Choice name="sem_previsao" label="Pedidos sem previsão" value={cfg.dde_config.sem_previsao} options={[["incluir","Incluir na prévia"],["excluir","Excluir da prévia"],["bloquear","Bloquear cálculo do DDE"]]}/><Num name="fator_min" label="Fator de crescimento mínimo" value={cfg.dde_config.fator_min}/><Num name="fator_max" label="Fator de crescimento máximo" value={cfg.dde_config.fator_max}/></fieldset>{!locked&&<button className={btn}>Salvar DDE</button>}</form></section>}
  <section className={cls}><h2 className="mb-4 text-xl font-bold">Decisões de homologação</h2><p className="mb-4 text-sm text-slate-600">Os pontos da auditoria devem ser aprovados antes do fechamento oficial.</p><div className="space-y-2">{cfg.decisoes.map(x=><div key={str(x.chave)} className="flex justify-between gap-3 rounded-lg border p-3 text-sm"><span>{str(x.chave)}</span><strong className="text-amber-800">{str(x.status)}</strong></div>)}</div></section>
  </>}
  </div>
}
