import {expect,it} from "vitest"
import {isArchivedPurchaseTest} from "./purchase-cutover"
it("esconde só os quatro testes confirmados, inclusive na contagem",()=>{
 const list=[15,20,21,22,23,24,25,9701].filter(id=>!isArchivedPurchaseTest(id))
 expect(list).toEqual([23,24,25,9701])
})
