import { describe, expect, it } from "vitest"
import { buyerPortalAllowsPath } from "./buyer-onboarding"
import { isBuyerPreviewPath } from "./purchase-portals"
import { BRANCH_REQUESTS_PATH, parseBranchRequest, isManagerRequestPath } from "./branch-requests"

describe("solicitações de filiais", () => {
 it("abre a fila no portal sem liberar caminhos adicionais", () => {
  expect(BRANCH_REQUESTS_PATH).toBe("/compras/solicitacoes-filiais")
  expect(buyerPortalAllowsPath(BRANCH_REQUESTS_PATH)).toBe(true)
  expect(isBuyerPreviewPath(BRANCH_REQUESTS_PATH)).toBe(true)
  expect(buyerPortalAllowsPath(BRANCH_REQUESTS_PATH+"/administracao")).toBe(false)
  expect(isManagerRequestPath(BRANCH_REQUESTS_PATH+"/financeiro")).toBe(false)
 })
 it("aceita quantidade decimal e descarta qualquer filial enviada", () => {
  expect(parseBranchRequest({code:" 00123 ", quantity:"1,50", reason:" Reposição ", filial:"REDE"})).toEqual({code:"00123",quantity:1.5,reason:"Reposição"})
 })
 it.each(["0","-1","1e6","Infinity","0.0001","2000000",""])("recusa quantidade inválida %s", (quantity) => {
  expect(parseBranchRequest({code:"00123",quantity,reason:"Reposição"})).toBeNull()
 })
 it("exige código e motivo", () => {
  expect(parseBranchRequest({code:"",quantity:"1",reason:"Reposição"})).toBeNull()
  expect(parseBranchRequest({code:"1",quantity:"1",reason:"  "})).toBeNull()
 })
})
