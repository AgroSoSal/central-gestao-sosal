export type BankEvidence = {id:number;conta_ref:string;data_saldo:string;saldo_siscom:number|string;saldo_banco:number|string;evidencia:string;registrado_em:string}
export type BankEvidenceAccount = {conta_ref:string;label:string;data_saldo:string;saldo:number|string}
export function validateBankEvidence(conta:string,date:string,raw:string,evidence:string,today:string){
 const amount=raw.trim().replace(",",".")
 if(!conta.trim()||conta.length>200||!/^\d{4}-\d{2}-\d{2}$/.test(date)||date>today||!Number.isFinite(Date.parse(date+"T12:00:00Z"))||new Date(date+"T12:00:00Z").toISOString().slice(0,10)!==date)throw new Error("Selecione a conta e a data válida do saldo SISCOM.")
 if(!/^-?\d+(?:\.\d{1,2})?$/.test(amount)||!Number.isFinite(Number(amount))||Math.abs(Number(amount))>1e12)throw new Error("Informe o saldo do extrato oficial, com até dois centavos decimais e sem separador de milhar.")
 const note=evidence.trim()
 if(note.length<10||note.length>500)throw new Error("Informe a referência da evidência (10 a 500 caracteres).")
 return {conta,date,amount:Number(amount),evidence:note}
}
export function bankEvidenceStatus(account:BankEvidenceAccount,records:readonly BankEvidence[]){
 const latest=records.filter(r=>r.conta_ref===account.conta_ref&&r.data_saldo===account.data_saldo).sort((a,b)=>b.id-a.id)[0]
 if(!latest)return "pendente" as const
 const expected=Number(account.saldo),recorded=Number(latest.saldo_siscom),bank=Number(latest.saldo_banco)
 if(![expected,recorded,bank].every(Number.isFinite)||Math.round(expected*100)!==Math.round(recorded*100))return "revisar" as const
 return Math.round(bank*100)===Math.round(recorded*100)?"confere" as const:"divergente" as const
}
