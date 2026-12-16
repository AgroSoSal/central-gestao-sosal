import {describe,expect,it} from "vitest"
import {canInviteOperationalUsers} from "./operational-user-enrollment"
describe("convite operacional",()=>{
 it("permite Master ativo e Diretoria aprovada",()=>{
  expect(canInviteOperationalUsers({master:true,cadastro_compras_disponivel:true})).toBe(true)
  expect(canInviteOperationalUsers({cadastro_compras_disponivel:true,solicitacao:{status:"aprovado",cargo_aprovado:"diretoria"}})).toBe(true)
 })
 it("nega candidato, revogado, comprador, gerente e rollout desativado",()=>{
  for(const state of [{master:true},{cadastro_compras_disponivel:true},{cadastro_compras_disponivel:true,solicitacao:{status:"pendente",cargo:"diretoria"}},{cadastro_compras_disponivel:true,solicitacao:{status:"revogado",cargo_aprovado:"diretoria"}},{cadastro_compras_disponivel:true,solicitacao:{status:"aprovado",cargo_aprovado:"gerente_filial"}}]){
    expect(canInviteOperationalUsers(state)).toBe(false)
  }
 })
})
