import {expect,it} from "vitest"
import {networkPriceDeviation,readPurchaseUnit,parseNetworkPurchaseReferences} from "./purchase-network-reference"

it("avisa nos dois sentidos a partir de 10%, inclusive",()=>{
 expect(networkPriceDeviation(110,100)).toBe(10)
 expect(networkPriceDeviation(90,100)).toBe(-10)
 expect(networkPriceDeviation(109.99,100)).toBeNull()
 expect(networkPriceDeviation(90.01,100)).toBeNull()
 expect(networkPriceDeviation("1.1","1")).toBe(10)
 expect(networkPriceDeviation(10,null)).toBeNull()
 expect(networkPriceDeviation("",10)).toBeNull()
})
it("não inventa unidade e só aceita o formato de unidade informado",()=>{
 expect(readPurchaseUnit(" kg ")).toBe("KG")
 expect(readPurchaseUnit(null)).toBe("")
 expect(readPurchaseUnit("<kg>")).toBe("")
})
it("valida itens e separa sem histórico de dados inconsistentes",()=>{
 expect(parseNetworkPurchaseReferences([{produto_codigo:"102488",data_compra:"2025-09-29",custo_unitario:"9.6508"},{produto_codigo:"404",data_compra:null,custo_unitario:null}],["102488","404"])).toEqual({102488:{date:"2025-09-29",cost:9.6508},404:null})
 expect(parseNetworkPurchaseReferences([{produto_codigo:"102488",data_compra:"2025-09-29",custo_unitario:0}],["102488"])).toBeNull()
})
