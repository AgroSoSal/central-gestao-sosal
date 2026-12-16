import {describe,expect,it} from "vitest"
import {commercialReviewPath,isCommercialReviewPath,reviewCoverage,reviewCurves,reviewStock,reviewTarget} from "./commercial-review"

describe("revisão comercial",()=>{
 it("mantém o mesmo comando ativo na fila e no detalhe, sem alcançar outras rotas",()=>{
  expect(isCommercialReviewPath(commercialReviewPath)).toBe(true)
  expect(isCommercialReviewPath(commercialReviewPath+"/27")).toBe(true)
  expect(isCommercialReviewPath(commercialReviewPath+"/outro")).toBe(false)
  expect(isCommercialReviewPath("/compras/comprador/pedidos")).toBe(false)
 })
 it("marca a cobertura física como verde dentro da meta, amarelo abaixo e vermelho na faixa crítica",()=>{
  expect(reviewCoverage(100,90,90,60)).toMatchObject({days:100,tone:"green"})
  expect(reviewCoverage(21,90,90,60)).toMatchObject({days:21,tone:"yellow"})
  expect(reviewCoverage(15,90,90,60)).toMatchObject({days:15,tone:"red"})
  expect(reviewCoverage(0,90,90,60)).toMatchObject({days:0,tone:"red"})
 })
 it("não inventa cor nem vende ausência de dado como estoque zero",()=>{
  expect(reviewCoverage(null,90,90,60)).toMatchObject({days:null,tone:"neutral"})
  expect(reviewCoverage(10,0,90,60)).toMatchObject({days:null,tone:"neutral"})
  expect(reviewCoverage(20,90,90,null)).toMatchObject({days:20,tone:"neutral"})
  expect(reviewCoverage(20,60,60,15)).toMatchObject({days:20,tone:"green"})
 })
 it("não recalcula ABC só com os itens do pedido",()=>{
  expect(reviewCurves({CG:"A",BDS:"C",CX:"X"},"CG")).toBe("A")
  expect(reviewCurves({CG:"A",BDS:"C",CX:"X"},"REDE")).toBe("BDS C · CG A")
  expect(reviewCurves({BDS:"A"},"CG")).toBe("—")
 })
})

describe("dados parciais na revisão de compras",()=>{
 it("mostra zero da carteira quando a filial tem posição e giro fechados",()=>{
  expect(reviewStock(null,0,true)).toBe(0)
  expect(reviewStock(null,"0",true)).toBe(0)
  expect(reviewStock(null,0,false)).toBeNull()
  expect(reviewStock(null,null,true)).toBeNull()
  expect(reviewStock(12,0,true)).toBe(12)
  expect(reviewStock(0,12,true)).toBe(0)
 })
 it("mostra ruptura física sem exigir meta nem saldo de OTB",()=>{
  expect(reviewCoverage(0,848,90,null)).toMatchObject({days:0,tone:"red",label:"Ruptura"})
  expect(reviewCoverage(null,848,90,null)).toMatchObject({days:null,tone:"neutral"})
 })
 it("usa meta cadastrada apenas se a calculada faltar, sem tomar meta antiga",()=>{
  expect(reviewTarget(80,{days:246,month:"2026-12-01"},"2026-12-01")).toEqual({days:80,reference:false})
  expect(reviewTarget(null,{days:"246",month:"2026-12-01"},"2026-12-01")).toEqual({days:246,reference:true})
  expect(reviewTarget(null,{days:null,month:null},"2026-12-01").days).toBeNull()
  expect(reviewTarget(null,{days:246,month:"2026-11-01"},"2026-12-01").days).toBeNull()
 })
})

it("distingue estoque não recebido, giro inexistente e consulta indisponível",()=>{
 expect(reviewCoverage(null,0,90,null).label).toBe("Sem estoque registrado")
 expect(reviewCoverage(10,null,90,null).label).toBe("Giro indisponível")
 expect(reviewCoverage(10,0,90,null).label).toBe("Sem giro no período")
})
