import {expect,it} from "vitest"
import {buyerOrderMayChange,buyerOrderChanges} from "./buyer-order-change"
it("exposes changes only for the owning buyer when the order is pending",()=>{
 const own={estado:"EM_REVISAO",revisao_editavel:18,filial:"CG"}
 expect(buyerOrderMayChange(own)).toBe(true)
 expect(buyerOrderMayChange({...own,estado:"AUTORIZADO_SISCOM"})).toBe(false)
 expect(buyerOrderMayChange({...own,revisao_editavel:null})).toBe(false)
})
it("validates all line amounts and refuses removing every item or repeating an index",()=>{
 const good={index:0,qty:"6",price:"29.95",discount:"0"}
 expect(buyerOrderChanges([good])).toEqual([{index:0,quantidade:6,preco:29.95,desconto:0}])
 expect(buyerOrderChanges([])).toBeNull()
 expect(buyerOrderChanges([good,good])).toBeNull()
 expect(buyerOrderChanges([{...good,qty:"1.5"}])).toBeNull()
 expect(buyerOrderChanges([{...good,price:"0"}])).toBeNull()
})
