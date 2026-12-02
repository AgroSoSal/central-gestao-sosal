import {describe,it,expect} from "vitest"
import {validateBankEvidence,bankEvidenceStatus,type BankEvidence} from "./bank-evidence"
describe("conferência bancária documental",()=>{
 const account={conta_ref:"A",label:"Conta A",data_saldo:"2026-12-01",saldo:100.25}
 const record:BankEvidence={id:1,conta_ref:"A",data_saldo:"2026-12-01",saldo_siscom:100.25,saldo_banco:100.25,evidencia:"Extrato de teste",registrado_em:"2026-12-02T10:00:00Z"}
 it("aceita saldo negativo e decimal brasileiro",()=>expect(validateBankEvidence("A","2026-12-01","-100,25","Extrato oficial","2026-12-02").amount).toBe(-100.25))
 it("recusa campos vazios, datas inválidas e precisão excessiva",()=>{
  for(const raw of ["","1.000,20","1e3","100.123"])expect(()=>validateBankEvidence("A","2026-12-01",raw,"Extrato oficial","2026-12-02")).toThrow()
  for(const date of ["2026-11-31","2026-12-03"])expect(()=>validateBankEvidence("A",date,"100","Extrato oficial","2026-12-02")).toThrow()
 })
 it("não confunde ausência ou saldo anterior com confirmação",()=>{expect(bankEvidenceStatus(account,[])).toBe("pendente");expect(bankEvidenceStatus(account,[{...record,data_saldo:"2026-11-30"}])).toBe("pendente")})
 it("distingue divergência, revisão de saldo e evidência atual",()=>{
  expect(bankEvidenceStatus(account,[record])).toBe("confere")
  expect(bankEvidenceStatus(account,[record,{...record,id:2,saldo_banco:100.24}])).toBe("divergente")
  expect(bankEvidenceStatus({...account,saldo:200},[record])).toBe("revisar")
 })
})
