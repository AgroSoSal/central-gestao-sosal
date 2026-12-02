import {describe,expect,it} from "vitest"
import {versionedCashScenario} from "./versioned-cash-scenario"
import type {CashForecastResult} from "./zacarini-cash-forecast"
const version={id:1,competencia_inicio:"2026-12-01",saldo_inicial_caixa:"120",colchao_caixa:"60",observacao:"Teste",criado_em:"2026-12-02"}
const forecast={state:"simulado",monthLabels:Array.from({length:12},(_,i)=>new Date(Date.UTC(2026,11+i,1)).toISOString().slice(0,10)),monthlyLedger:{noventa:[{saldoInicial:100}]},monthly:{noventa:Array(12).fill(90)},monthlyWorst:Array(12).fill(50),weekly:{noventa:{withPurchases:Array(26).fill(75)}}} as unknown as CashForecastResult
describe("Cenário com versão financeira",()=>{
 it("usa o saldo e piso gravados sem modificar a projeção original ou autorizar compras",()=>{
  const x=versionedCashScenario([version],forecast,"2026-12-01")
  expect(x.state).toBe("simulado")
  if(x.state!=="simulado")return
  expect(x.opening).toBe(120);expect(x.floor).toBe(60);expect(x.minimum13).toBe(95);expect(x.minimumWorst12).toBe(70)
  expect(x.rows[0].normal).toBe(110);expect(x.authorizesPurchases).toBe(false)
  if(forecast.state==="simulado")expect(forecast.monthly.noventa[0]).toBe(90)
 })
 it("não presume versão ausente, inválida ou de outra competência",()=>{
  for(const raw of [[],[{...version,saldo_inicial_caixa:""}],[{...version,colchao_caixa:-1}],[{...version,competencia_inicio:"2026-11-01"}]])expect(versionedCashScenario(raw,forecast,"2026-12-01").state).toBe("indisponivel")
 })
 it("não mascara ausência de fontes",()=>expect(versionedCashScenario([version],{state:"indisponivel",reasons:["Sem estoque"],authorizesPurchases:false},"2026-12-01")).toEqual({state:"indisponivel",reason:"Sem estoque"}))
})
