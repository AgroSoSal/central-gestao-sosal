import {describe,expect,it} from "vitest"
import {readPartialPurchaseRuptures} from "./partial-purchase-ruptures"

const raw={base:"2026-12-09",filial:"REDE",itens:[
 {produto_cod:"A1",descricao:"Produto A",linha:2,grupo_subgrupo:"2.SAUDE / TESTE",detalhe_filiais:[["CG",0,100,0,0,20],["AN",null,0,0,null,null],["CX",4,0,0,0,30]]},
 {produto_cod:"A2",descricao:"Produto B",linha:2,grupo_subgrupo:"2.SAUDE / TESTE",detalhe_filiais:[["CG",null,0,0,0,40],["AN","",0,0,0,80],["CX","0",0,0,0,"0"]]},
]}
describe("rupturas físicas com base parcial",()=>{
 it("mostra estoque físico zero com giro confirmado, sem inferir quantidade a comprar",()=>{
  const result=readPartialPurchaseRuptures(raw,null,"2026-12-09","REDE")
  expect(result).toMatchObject({total:1,branches:["CG","CX"],rows:[{code:"A1",branch:"CG",sold90:20}]})
  expect(result?.rows[0]).not.toHaveProperty("quantity")
 })
 it("não converte estoque ausente em zero e respeita a filial selecionada",()=>{
  const result=readPartialPurchaseRuptures({...raw,filial:"CX"},null,"2026-12-09","CX")
  expect(result).toMatchObject({total:0,branches:["CX"]})
  expect(readPartialPurchaseRuptures({...raw,filial:"AN"},null,"2026-12-09","AN")).toBeNull()
 })
 it("rejeita erro, recorte antigo ou produto duplicado",()=>{
  expect(readPartialPurchaseRuptures(raw,{code:"57014"},"2026-12-09","REDE")).toBeNull()
  expect(readPartialPurchaseRuptures(raw,null,"2026-12-10","REDE")).toBeNull()
  expect(readPartialPurchaseRuptures({...raw,itens:[raw.itens[0],raw.itens[0]]},null,"2026-12-09","REDE")).toBeNull()
 })
})
