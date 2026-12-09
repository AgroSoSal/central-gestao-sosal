import {describe,expect,it,vi} from "vitest"
import {loadOtbSnapshot,otbBuyingWindow,readOtbSubgroupPlansWhenNeeded} from "./load-otb-snapshot"

function mockClient(){
 const result={data:null,error:{code:"57014"}}
 const requests:string[]=[]
 const signal=vi.fn()
 const cursor=():object=>({
  abortSignal(s:AbortSignal){signal(s);return this},
  select(){return this},gte(){return this},lte(){return this},
  then(resolve:(arg:typeof result)=>unknown){return Promise.resolve(result).then(resolve)},
 })
 const client={rpc(name:string){requests.push(name);return cursor()},from(name:string){requests.push(name);return cursor()}}
 return {client:client as unknown as Parameters<typeof loadOtbSnapshot>[0],requests,signal}
}
describe("leitura da OTB no Meu painel",()=>{
 const now=new Date("2027-01-01T01:00:00.000Z")
 it("usa a data civil de Campo Grande na primeira competência",()=>{
  expect(otbBuyingWindow(now)).toEqual({todayISO:"2026-12-31",purchaseStart:"2027-01-01"})
 })
 it("vincula as consultas essenciais ao prazo e não dispara auditorias que o portal não mostra",async()=>{
  const o=mockClient(),controller=new AbortController()
  const onRead=vi.fn()
  const snapshot=await loadOtbSnapshot(o.client,{view:"buyer",now,signal:controller.signal,onRead})
  expect(onRead.mock.calls.slice(0,3)).toEqual([["agenda semanal","start"],["posição de estoque","start"],["premissas observadas","start"]])
  expect(onRead).toHaveBeenCalledWith("agenda semanal","finish")
  expect(snapshot.automaticReference.state).toBe("indisponivel")
  expect(o.requests.slice(0,3)).toEqual(["fn_compras_agenda_26s_2314","fn_otb_posicao_subgrupos","fn_gestao_otb_premissas_observadas"])
  expect(o.requests).toContain("fn_otb_carteira_subgrupos_238")
  expect(o.requests).toContain("fn_otb_abc_previsao_237")
  expect(o.requests).not.toContain("fn_otb_auditoria_pedidos_titulos_239")
  expect(o.requests).not.toContain("fn_otb_projecao_rascunhos_listar")
  expect(o.requests).not.toContain("v_metas_vendas_google_mensal")
  expect(o.signal).toHaveBeenCalledTimes(o.requests.length)
 })
})

describe("quando as metas remotas de DDE são necessárias",()=>{
 it("não consulta metas descartadas para janeiro, fevereiro e março de 2027",async()=>{
  const read=vi.fn()
  await expect(readOtbSubgroupPlansWhenNeeded(["2027-01-01","2027-02-01","2027-03-01"],read)).resolves.toEqual({state:"conectado",plans:[]})
  expect(read).not.toHaveBeenCalled()
 })
 it("preserva a validação completa se houver mês sem regra fixa",async()=>{
  const read=vi.fn(async()=>({data:[],error:null}))
  await expect(readOtbSubgroupPlansWhenNeeded(["2027-03-01","2027-04-01","2027-05-01"],read)).resolves.toMatchObject({state:"indisponivel"})
  expect(read).toHaveBeenCalledTimes(3)
 })
})
