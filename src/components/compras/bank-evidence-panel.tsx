"use client"
import {useActionState,useState} from "react"
import {registerBankEvidence,type BankEvidenceState} from "@/app/compras/otb/fluxo-caixa/conferencia-actions"
import {bankEvidenceStatus,type BankEvidence,type BankEvidenceAccount} from "@/domains/compras/domain/bank-evidence"
const initial:BankEvidenceState={status:"idle",message:""}
const currency=new Intl.NumberFormat("pt-BR",{style:"currency",currency:"BRL"})
const statusLabel={pendente:"Sem evidência",confere:"Valores conferem",divergente:"Divergência",revisar:"Saldo SISCOM mudou"}
export type CurrentBankAttestation={data_base:string;contas:number;confirmadas:number;auditadas:number;certificado:boolean;registros:{conta_ref:string;confere:boolean;auditado:boolean;saldo_banco:number|string|null}[]}
export function BankEvidencePanel({accounts,records,enabled,current}:{accounts:BankEvidenceAccount[];records:BankEvidence[];enabled:boolean;current?:CurrentBankAttestation|null}){
 const [state,action,pending]=useActionState(registerBankEvidence,initial)
 const [selected,setSelected]=useState("")
 const [attestToday,setAttestToday]=useState(true)
 const account=accounts.find(a=>a.conta_ref===selected)
 const matching=accounts.filter(a=>bankEvidenceStatus(a,records)==="confere").length
 return <section className="erp-surface space-y-5 rounded-2xl p-5 sm:p-7" aria-label="Registro de evidência bancária">
 <header><p className="text-xs font-bold uppercase tracking-widest text-cyan-300">Conciliação documental</p><h2 className="mt-2 text-xl font-bold">Conferir saldo com o banco</h2><p className="mt-2 text-sm text-slate-400">Informe o saldo do banco consultado de forma independente. Uma conta sem novos movimentos pode ser atestada hoje usando seu último saldo SISCOM, sem alterar a data histórica.</p></header>
 {!enabled?<p role="alert" className="text-amber-200">Consulta indisponível. Registro bloqueado.</p>:<>
 <p className="text-sm font-semibold text-cyan-200">{matching}/{accounts.length} saldos identificados com evidência coincidente na mesma data</p>
 {current&&<div className="rounded-xl border border-slate-700 p-4 text-sm"><p className="font-semibold text-cyan-200">Ateste de hoje · {current.data_base}</p><p className="mt-2">{current.confirmadas}/{current.contas} saldos coincidentes · {current.auditadas}/{current.contas} arquivos atuais auditados</p><p className="mt-2 text-xs text-amber-200">{current.certificado?"Cobertura documental atual completa. A OTB ainda exige projeção e limites aprovados.":"Ateste e auditoria dos arquivos atuais incompletos."}</p></div>}
 <form action={action} className="grid gap-3 rounded-xl border border-slate-700 p-4 md:grid-cols-2">
 <label className="grid gap-1 text-sm">Conta e data do saldo<select name="conta" className="erp-field w-full px-3" required disabled={pending} value={selected} onChange={e=>setSelected(e.target.value)}><option value="">Selecione uma conta</option>{accounts.map(a=><option key={a.conta_ref} value={a.conta_ref}>{a.label} · {a.data_saldo}</option>)}</select></label>
 <div><p className="text-sm">Saldo SISCOM na data</p><p className="mt-2 font-bold text-cyan-200">{account?currency.format(Number(account.saldo)):"—"}</p><input type="hidden" name="data" value={account?.data_saldo??""}/></div>
 <label className="grid gap-1 text-sm">Saldo no extrato oficial (R$)<input key={selected} name="saldo" inputMode="decimal" placeholder="Ex.: 12345,67" required className="erp-field w-full px-3" disabled={!account||pending}/></label>
 <label className="grid gap-1 text-sm">Referência da evidência<input name="evidencia" required minLength={10} maxLength={500} placeholder="Documento e data da conferência" className="erp-field w-full px-3" disabled={!account||pending}/></label>
 <label className="flex items-start gap-2 text-xs text-slate-300 md:col-span-2"><input type="checkbox" name="ateste_atual" checked={attestToday} onChange={e=>setAttestToday(e.target.checked)} disabled={pending}/> Atestar o saldo bancário na data de hoje (inclusive sem movimentação).</label>
 <label className="flex items-start gap-2 text-xs text-slate-300 md:col-span-2"><input type="checkbox" name="confirmacao" required disabled={!account||pending}/> {attestToday?"Consultei hoje o saldo oficial do banco; confirmo a data atual e a referência documental.":"Consultei o extrato oficial da conta na mesma data histórica; não copiei apenas o saldo SISCOM."}</label>
 <button type="submit" className="rounded-xl bg-cyan-700 px-4 py-3 text-sm font-bold text-white disabled:opacity-40" disabled={!account||pending}>{pending?"Registrando...":"Registrar conferência"}</button>
 {state.status!=="idle"&&<p role="status" className={state.status==="error"?"text-rose-200":"text-emerald-200"}>{state.message}</p>}
 </form>
 <div className="overflow-x-auto"><table className="erp-table w-full min-w-[600px] text-xs"><thead><tr>{["Conta","Data do saldo","Valor SISCOM","Evidência atual"].map(h=><th key={h} className="p-3 text-left">{h}</th>)}</tr></thead><tbody>{accounts.map(a=>{const status=bankEvidenceStatus(a,records);return <tr key={a.conta_ref}><td className="p-3">{a.label}</td><td className="p-3">{a.data_saldo}</td><td className="p-3">{currency.format(Number(a.saldo))}</td><td className={status==="confere"?"p-3 text-emerald-200":"p-3 text-amber-200"}>{statusLabel[status]}</td></tr>})}</tbody></table></div>
 <details className="rounded-xl border border-slate-700 p-4"><summary className="cursor-pointer font-bold">Histórico de evidências · últimos {records.length}</summary>{records.length===0?<p className="mt-3 text-sm text-slate-400">Nenhum registro.</p>:<div className="mt-3 space-y-2">{records.map(r=><article key={r.id} className="rounded-lg border border-slate-700 p-3 text-xs"><p className="font-semibold">#{r.id} · {accounts.find(a=>a.conta_ref===r.conta_ref)?.label??r.conta_ref} · {r.data_saldo}</p><p className="mt-1">SISCOM {currency.format(Number(r.saldo_siscom))} · Banco {currency.format(Number(r.saldo_banco))}</p><p className="mt-1 text-slate-400">{r.evidencia} · {new Date(r.registrado_em).toLocaleString("pt-BR",{timeZone:"America/Campo_Grande"})}</p></article>)}</div>}</details>
 </>}
 <p className="text-xs text-amber-200">A homologação do caixa consolidado e a OTB continuam independentes. Atestes vencidos, de arquivo substituído ou divergentes não contam como saldos atuais.</p>
 </section>
}
