import {describe,expect,it} from "vitest"
import {selectDashboardScope,queueLabel,deliveryBranch,needsDashboardLink} from "./buyer-dashboard"
describe("escopo do painel de compras",()=>{
 it("não aceita filial fora do escopo do comprador",()=>{
  expect(selectDashboardScope(["CG"],"RIO")).toEqual({branch:"CG",choices:["CG"],network:false})
  expect(selectDashboardScope([],"REDE")).toBeNull()
 })
 it("só mostra rede consolidada quando autorizada",()=>{
  expect(selectDashboardScope(["REDE"],"RIO")).toMatchObject({network:true,branch:"RIO"})
  expect(selectDashboardScope(["AN","BDS","CG","CX","PG","RIO"],"")).toMatchObject({network:true,branch:"REDE"})
 })
 it("não confunde erro de dados, amostra e número exato",()=>{
  expect(queueLabel(null,30)).toBe("Indisponível")
  expect(queueLabel(31,30)).toBe("30+")
  expect(queueLabel(0,30)).toBe("0")
 })
 it("direciona a linha de ação para o recorte de compra",()=>{
  expect(needsDashboardLink("CG","critica","0012")).toContain("filial=CG")
  expect(needsDashboardLink("CG","critica","0012")).toContain("situacao=critica")
  expect(deliveryBranch("CG","Rio Verde")).toBe("CG")
  expect(deliveryBranch(null,"Rio Verde")).toBe("RIO")
 })
})
