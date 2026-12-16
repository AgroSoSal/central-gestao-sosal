import {expect,it} from "vitest"
import {networkPriceDifference,networkPriceDeviation} from "./purchase-network-reference"
it("compara valores mesmo fora do alerta sem presumir referência desconhecida",()=>{
 expect(networkPriceDifference(102,100)).toBe(2)
 expect(networkPriceDifference(98,100)).toBe(-2)
 expect(networkPriceDifference(100,100)).toBe(0)
 expect(networkPriceDifference(100,null)).toBeNull()
 expect(networkPriceDeviation(102,100)).toBeNull()
 expect(networkPriceDeviation(110,100)).toBe(10)
 expect(networkPriceDeviation(90,100)).toBe(-10)
})
