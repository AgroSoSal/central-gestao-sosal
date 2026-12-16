import {expect,it} from "vitest"
import {purchaseOrderDeliveryCity} from "./purchase-order-png"
it("destaca o destino da filial em vez da cidade do fornecedor",()=>{
 expect(purchaseOrderDeliveryCity({filial:"CG",itens:[]})).toBe("Campo Grande / MS")
 expect(purchaseOrderDeliveryCity({filial:"CASSILANDIA",itens:[]})).toBe("Cassilândia / MS")
})
it("não inventa uma cidade para o rateio e lista só os destinos de fato",()=>{
 expect(purchaseOrderDeliveryCity({filial:"REDE",itens:[]})).toBe("Rede com rateio · sem cidade única")
 expect(purchaseOrderDeliveryCity({filial:"REDE",itens:[{codigo:"1",descricao:null,marca:null,quantidade:3,preco:2,desconto:0,rateio:[1,2,0,0,0,0]}]})).toBe("Bandeirantes, Campo Grande / MS")
})
