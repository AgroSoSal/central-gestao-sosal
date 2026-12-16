import {describe,expect,it} from "vitest"
import {changePurchaseDestination,togglePurchaseDestination} from "./purchase-order-destination"
describe("destino do pedido",()=>{
 it("separa rateio de seleção de lojas",()=>{
  expect(togglePurchaseDestination(["REDE"],"BDS")).toEqual(["BDS"])
  expect(togglePurchaseDestination(["BDS"],"CG")).toEqual(["BDS","CG"])
  expect(togglePurchaseDestination(["BDS","CG"],"REDE")).toEqual(["REDE"])
  expect(togglePurchaseDestination(["CG"],"CG")).toEqual([])
 })
 it("leva quantidade só à filial original ao ativar lote, sem duplicá-la",()=>{
  expect(changePurchaseDestination(["BDS"],["BDS","CG"],{P:"4"},{})).toEqual({quantities:{P:"4"},allocations:{P:{BDS:"4"}},discarded:[]})
  expect(changePurchaseDestination(["REDE"],["CG","BDS"],{P:"4"},{}).allocations).toEqual({})
 })
 it("identifica o que seria descartado e mantém a quantidade da filial restante",()=>{
  const byStore={P:{BDS:"4",CG:"6"},Q:{BDS:"0",CG:"2"}}
  expect(changePurchaseDestination(["BDS","CG"],["CG"],{P:"4",Q:"0"},byStore)).toEqual({quantities:{P:"6",Q:"2"},allocations:{},discarded:["BDS"]})
  expect(changePurchaseDestination(["BDS","CG"],["REDE"],{P:"4",Q:"0"},byStore)).toEqual({quantities:{P:"",Q:""},allocations:{},discarded:["BDS","CG"]})
  expect(changePurchaseDestination(["BDS","CG"],["CG","RIO"],{},byStore)).toEqual({quantities:{},allocations:{P:{CG:"6"},Q:{CG:"2"}},discarded:["BDS"]})
 })
})

it("permite Cassilândia em lote sem misturar com Rede e rateio", () => {
 expect(togglePurchaseDestination(["BDS","CG"],"CASSILANDIA")).toEqual(["BDS","CG","CASSILANDIA"])
 expect(togglePurchaseDestination(["CASSILANDIA"],"CG")).toEqual(["CASSILANDIA","CG"])
 expect(togglePurchaseDestination(["CASSILANDIA"],"CASSILANDIA")).toEqual([])
})
