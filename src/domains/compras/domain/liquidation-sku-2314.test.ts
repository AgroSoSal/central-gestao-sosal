import {describe,it,expect} from "vitest"
import {liquidationSku2314,type LiquidationPosition2314} from "./liquidation-sku-2314"
const r=(filial:string,q:number,stock:number,demand:number,frozen:number,situacao:string):LiquidationPosition2314=>({filial,produto_cod:"100",qtde_estoque:q,valor_estoque:stock,previsto_90d:demand,valor_parado:frozen,situacao,motivo_exclusao:null})
describe("Liquidação 2.3.14",()=>{
 it("calcula rede e soma por loja separadamente e seleciona maior demanda regular",()=>{
  const x=liquidationSku2314([r("BDS",100,1000,0,1000,"sem_giro"),r("CG",10,100,20,0,"regular"),r("RIO",30,300,60,0,"regular")],60)!
  expect(x.storeFrozen).toBe(1000)
  expect(x.networkFrozen).toBeCloseTo(866.66666667)
  expect(x.transferDifference).toBeCloseTo(133.33333333)
  expect(x.actions[0]).toMatchObject({origem:"BDS",destino:"RIO",demandaDestino:60})
  expect(x.authorizesTransfer).toBe(false)
 })
 it("não indica filial excedente e permite destino sem estoque, com demanda",()=>{
  expect(liquidationSku2314([r("BDS",100,1000,0,1000,"sem_giro"),r("CG",1000,10000,300,8000,"excesso"),r("RIO",0,0,20,0,"sem_estoque")],60)?.actions[0].destino).toBe("RIO")
 })
 it("rejeita valores ausentes, exclusões e duplicidade",()=>{
 const a=r("BDS",100,1000,0,1000,"sem_giro")
 expect(liquidationSku2314([a,a],60)).toBeNull()
 expect(liquidationSku2314([{...a,previsto_90d:null}],60)).toBeNull()
 expect(liquidationSku2314([{...a,motivo_exclusao:"Consignado"}],60)).toBeNull()
 })
})
