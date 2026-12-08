import {describe,it,expect} from "vitest"
import {buildNeedRows,type NeedProduct} from "./purchase-needs"
import {suggestTransfers,transferSummary} from "./transfer-suggestions"
const product=(detail:unknown,curves:unknown):NeedProduct=>({produto_cod:"SKU1",descricao:"Mercadoria",marca:"Marca",fornecedor:"Fornecedor",grupo_subgrupo:"2.SAUDE / TESTE",linha:2,estoque_qtde:60,pedido_pendente_qtde:0,pedido_segurado:0,pedido_interno:0,venda_qtde_90d:540,venda_valor_90d:10000,cmv_90d:7000,ultimo_custo:10,preco_venda_medio:15,detalhe_filiais:detail,curvas_filiais:curves})
const detail=[["BDS",60,0,0,0,90],["CG",0,0,0,0,90],["RIO",0,0,0,0,90],["CX",45,0,0,0,90],["PG",45,0,0,0,90],["AN",45,0,0,0,90]]
const curves={BDS:"C",CG:"A",RIO:"B",CX:"B",PG:"C",AN:"A"}
function run(d:unknown=detail,c:unknown=curves){return suggestTransfers(buildNeedRows([product(d,c)],()=>45).rows)}
describe("sugestão de transferências por ABC local",()=>{
 it("prioriza curva A no destino e preserva DDE da origem",()=>{
  const s=run()
  expect(s).toHaveLength(1)
  expect(s[0]).toMatchObject({origin:"BDS",destination:"CG",originCurve:"C",destinationCurve:"A",quantity:15,originAfter:45,destinationRemaining:30,value:150})
 })
 it("usa o mesmo excedente uma única vez para múltiplos destinos",()=>{
  const d=detail.map(r=>r[0]==="BDS"?["BDS",100,0,0,0,90]:r)
  const s=run(d)
  expect(s.map(x=>[x.destination,x.quantity])).toEqual([["CG",45],["RIO",10]])
  expect(s.reduce((sum,x)=>sum+x.quantity,0)).toBe(55)
  expect(s.every(x=>x.originAfter>=x.target)).toBe(true)
  expect(transferSummary(s)).toMatchObject({skus:1,movements:2,quantity:55,ruptures:2,value:550})
 })
 it("prioriza origem C antes de B e A",()=>{
  const d=detail.map(r=>r[0]==="AN"?["AN",100,0,0,0,90]:r)
  const s=run(d)
  expect(s.find(x=>x.origin==="BDS")?.quantity).toBe(15)
  expect(s.reduce((sum,x)=>sum+x.quantity,0)).toBe(70)
 })
 it("não usa pedidos futuros para alimentar transferências",()=>{
  const d=detail.map(r=>r[0]==="BDS"?["BDS",45,200,0,0,90]:r)
  expect(run(d)).toEqual([])
 })
 it("deduz compromissos do destino e não gera reposição duplicada",()=>{
  const d=detail.map(r=>r[0]==="CG"?["CG",0,30,0,15,90]:r)
  expect(run(d)[0]?.destination).toBe("RIO")
 })
 it("não presume margem, meta, giro ou estoque ausentes",()=>{
  expect(run(detail,{})).toEqual([])
  expect(run(detail.map(r=>r[0]==="BDS"?["BDS",60,0,0,0,0]:r))).toEqual([])
  expect(run(detail.map(r=>r[0]==="AN"?["AN",null,0,0,0,90]:r))).toEqual([])
 })
 it("filtra sem duplicar SKUs e mantém ausência de custo",()=>{
  const s=suggestTransfers(buildNeedRows([{...product(detail,curves),ultimo_custo:null}],()=>45).rows)
  expect(transferSummary(s)).toMatchObject({skus:1,quantity:15,value:0,missingCost:1})
 })
})
