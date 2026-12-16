import {expect,it} from "vitest"
import {purchaseOrderInvoiceNotice} from "./purchase-order-png"
it("informa o número comercial exato, nunca o protocolo interno",()=>{
 expect(purchaseOrderInvoiceNotice({numero:9701})).toBe("É obrigatório informar o número do pedido de compra 9701 na nota fiscal.")
})
it("orienta a não faturar se ainda não há número",()=>{
 expect(purchaseOrderInvoiceNotice({numero:null})).toBe("Este pedido ainda não tem número oficial. Aguarde a ordem numerada antes de faturar.")
})
