import { describe,expect,it } from "vitest"
import { parseDirectReview,DIRECT_REVIEW_PATH } from "./direct-sales-review"
import { buyerPortalAllowsPath } from "./buyer-onboarding"
describe("Revisão de vendas casadas",()=>{
 it("aceita quantidade confirmada menor que a venda, sem inferir que foi o dia inteiro",()=>{
  expect(parseDirectReview({filial:"CG",codigo:"0012",data:"2026-12-01",decisao:"CONFIRMADA",quantidade:"5,125",motivo:" por encomenda "}))
   .toEqual({filial:"CG",codigo:"0012",data:"2026-12-01",decisao:"CONFIRMADA",quantidade:5.125,motivo:"por encomenda"})
 })
 it.each(["","0","1e2","-2","2,0001","Infinity"])("confirmação exige quantidade explícita válida: %s",quantidade=>{
  expect(parseDirectReview({filial:"CG",codigo:"0012",data:"2026-12-01",decisao:"CONFIRMADA",quantidade})).toBeNull()
 })
 it("descarte não guarda quantidade casada",()=>{
  expect(parseDirectReview({filial:"CG",codigo:"0012",data:"2026-12-01",decisao:"DESCARTADA",quantidade:"10"})?.quantidade).toBeNull()
 })
 it("mantém o acesso do comprador restrito à rota, não a subpáginas",()=>{
  expect(buyerPortalAllowsPath(DIRECT_REVIEW_PATH)).toBe(true)
  expect(buyerPortalAllowsPath(DIRECT_REVIEW_PATH+"/admin")).toBe(false)
 })
})
