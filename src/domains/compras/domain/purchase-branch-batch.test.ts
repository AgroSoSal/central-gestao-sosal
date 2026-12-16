import {describe,expect,it} from "vitest"
import {buildPurchaseBranchBatch,purchaseBatchLineCents} from "./purchase-branch-batch"

describe("pedido separado por filial",()=>{
 it("arredonda cada linha como o banco, inclusive em meio centavo",()=>{
  expect(purchaseBatchLineCents(1,10.075,0)).toBe(1008)
  expect(purchaseBatchLineCents(1,10.05,10)).toBe(905)
  expect(purchaseBatchLineCents(4,100,0)).toBe(40000)
 })
 const rows=[{code:"1",unitCost:100,quantities:{BDS:"4",CG:"6"}},{code:"2",unitCost:32.5,quantities:{BDS:"2",CG:"3"}},{code:"106399",unitCost:250,quantities:{CG:"1"}}]
 it("monta pedidos independentes com total por loja, sem repetir itens zerados",()=>{
  expect(buildPurchaseBranchBatch(["CG","BDS"],rows,0)).toEqual({ok:true,orders:[
    {branch:"BDS",total:465,items:[{code:"1",qty:4},{code:"2",qty:2}]},
    {branch:"CG",total:947.5,items:[{code:"1",qty:6},{code:"2",qty:3},{code:"106399",qty:1}]},
  ],total:1412.5})
 })
 it("bloqueia lojas sem item, linhas sem distribuição, fração e filial duplicada",()=>{
  for(const [branches,items] of [
   [["BDS","CG"],[{code:"1",unitCost:10,quantities:{BDS:"1"}}]],
   [["BDS","CG"],[...rows,{code:"3",unitCost:10,quantities:{}}]],
   [["BDS","CG"],[{code:"1",unitCost:10,quantities:{BDS:"1.5",CG:"2"}}]],
   [["BDS","BDS"],rows],
   [["BDS","REDE"],rows],
  ] as [string[],typeof rows][]){
   expect(buildPurchaseBranchBatch(branches,items,0).ok).toBe(false)
  }
 })
 it("inclui Cassilândia como pedido separado, sem usar rateio de estoque",()=>{
  expect(buildPurchaseBranchBatch(["CG","CASSILANDIA"],[{code:"X",unitCost:100,quantities:{CG:"1"}},{code:"Y",unitCost:75,quantities:{CASSILANDIA:"2"}}],0)).toEqual({
   ok:true,total:250,orders:[{branch:"CG",total:100,items:[{code:"X",qty:1}]},{branch:"CASSILANDIA",total:150,items:[{code:"Y",qty:2}]}],
  })
 })
 it("não replica a quantidade ao marcar outra filial e não cobra custo de linhas zeradas",()=>{
  expect(buildPurchaseBranchBatch(["BDS","CG"],[{code:"X",unitCost:10,quantities:{BDS:"0",CG:"1"}},{code:"Y",unitCost:2,quantities:{BDS:"3"}}],0))
    .toMatchObject({ok:true,total:16})
 })
})
