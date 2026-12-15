import {describe,expect,it} from "vitest"
import {commercialReviewPath,isCommercialReviewPath,reviewCoverage,reviewCurves} from "./commercial-review"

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
