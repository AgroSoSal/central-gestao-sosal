import {describe,expect,it} from "vitest"
import {needWorklistAction} from "./need-worklist"
describe("Próximos passos da carteira de compras",()=>{
 it("não recomenda nova compra quando já há pedido",()=>{
  expect(needWorklistAction("acompanhar",false)).toBe("Acompanhar a entrega")
 })
 it("não transforma ausência de dados em sugestão de compra",()=>{
  expect(needWorklistAction("pendente",false)).toBe("Conferir dados da filial")
 })
 it("sinaliza checagem de transferência antes da reposição",()=>{
  expect(needWorklistAction("critica",true)).toBe("Conferir transferência primeiro")
  expect(needWorklistAction("ruptura",false)).toBe("Revisar reposição")
 })
 it("separa ruptura local de uma necessidade de compra da rede",()=>{
  expect(needWorklistAction("adequado",false,true)).toBe("Conferir estoque por filial")
 })
})
