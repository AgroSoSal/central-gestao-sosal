import {describe,expect,it} from "vitest"
import {emptyDeclaredCosts,parseDeclaredCosts,readDeclaredCosts} from "./purchase-declared-costs"

describe("valores fiscais e custo da transportadora informados",()=>{
 it("converte reais em centavos sem confundir vazio com zero",()=>{
  expect(parseDeclaredCosts(emptyDeclaredCosts)).toEqual({ok:true,costs:{}})
  expect(parseDeclaredCosts({ipi:"1.234,56",icms:"0",st:"20.30",outros:"3,21",frete:" 95,99 "})).toEqual({
   ok:true,costs:{ipi:123456,icms:0,st:2030,outros:321,frete:9599},
  })
 })
 it("rejeita negativos, expressões, casas decimais extras e valores acima do limite",()=>{
  for(const v of ["-12","1e3","1,123","12,","1000000000","NaN",",","--12"]){
   expect(parseDeclaredCosts({...emptyDeclaredCosts,ipi:v})).toEqual({ok:false,field:"ipi"})
  }
 })
 it("só lê números inteiros válidos de um cabeçalho salvo",()=>{
  expect(readDeclaredCosts({custos_informados_centavos:{ipi:1234,outros:250,frete:0,icms:"45",st:-1,extra:123}})).toEqual({ipi:1234,outros:250,frete:0})
  expect(readDeclaredCosts({informacoes_fiscais:"legado"})).toEqual({})
 })
})
