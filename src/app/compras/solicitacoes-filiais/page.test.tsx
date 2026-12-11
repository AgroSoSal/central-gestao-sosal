import { renderToStaticMarkup } from "react-dom/server"
import { beforeEach, describe, expect, it, vi } from "vitest"
import Page from "./page"

const {rpc} = vi.hoisted(() => ({rpc:vi.fn()}))
vi.mock("next/server",()=>({connection:async()=>undefined}))
vi.mock("@/lib/supabase/server",()=>({createSupabaseServerClient:async()=>({rpc})}))

async function html(params:Record<string,string>={}) {
 const outer=Page({searchParams:Promise.resolve(params)})
 const child=outer.props.children
 return renderToStaticMarkup(await child.type(child.props))
}
describe("tela de solicitações de filial",()=>{
 beforeEach(()=>rpc.mockReset())
 it("mostra o formulário de solicitação só ao gerente da própria filial",async()=>{
  rpc.mockResolvedValueOnce({data:{perfil:"gerente",filiais:["CG"]},error:null})
   .mockResolvedValueOnce({data:[],error:null})
   .mockResolvedValueOnce({data:[{codigo:"0001",nome:"Bovicalm de teste"}],error:null})
  const view=await html({q:"Bovicalm",filial:"RIO"})
  expect(rpc).toHaveBeenCalledWith("compras_solicitacoes_listar",{p_filial:null,p_pagina:0})
  expect(view).toContain("Campo Grande")
  expect(view).toContain("Enviar ao comprador")
  expect(view).toContain("Bovicalm de teste")
  expect(view).not.toContain("Marcar atendida")
 })
 it("mostra a fila filtrável ao comprador, sem formulário ou botão de pedidos",async()=>{
  rpc.mockResolvedValueOnce({data:{perfil:"comprador",filiais:["CG","RIO"]},error:null})
   .mockResolvedValueOnce({data:[{id:"id-teste",filial:"RIO",criado_em:"2026-12-11T12:00:00Z",produto_cod:"0001",produto:"Bovicalm de teste",quantidade:2,motivo:"Reposição",situacao:"NOVA"}],error:null})
  const view=await html({filial:"RIO"})
  expect(rpc).toHaveBeenCalledWith("compras_solicitacoes_listar",{p_filial:"RIO",p_pagina:0})
  expect(view).toContain("Marcar atendida")
  expect(view).toContain("Bovicalm de teste")
  expect(view).not.toContain("Enviar ao comprador")
 })
 it("permite ao Master consultar a fila sem controles de alteração",async()=>{
  rpc.mockResolvedValueOnce({data:{perfil:"master",filiais:["CG","RIO"]},error:null})
   .mockResolvedValueOnce({data:[{id:"id-teste",filial:"RIO",criado_em:"2026-12-11T12:00:00Z",produto_cod:"0001",produto:"Bovicalm de teste",quantidade:2,motivo:"Reposição",situacao:"NOVA"}],error:null})
  const view=await html({filial:"RIO"})
  expect(rpc).toHaveBeenCalledWith("compras_solicitacoes_listar",{p_filial:"RIO",p_pagina:0})
  expect(view).toContain("Painel Gerencial")
  expect(view).toContain("Bovicalm de teste")
  expect(view).not.toContain("Marcar atendida")
  expect(view).not.toContain("Enviar ao comprador")
 })
 it("não lê a fila sem acesso autorizado",async()=>{
  rpc.mockResolvedValueOnce({data:null,error:null})
  expect(await html()).toContain("apenas para gerentes de filial")
  expect(rpc).toHaveBeenCalledTimes(1)
 })
})
