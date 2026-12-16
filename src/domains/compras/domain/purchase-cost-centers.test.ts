import {expect,it} from "vitest"
import {purchaseCostCenters,purchaseNeedsCostCenter,readPurchaseCostCenter} from "./purchase-cost-centers"
import {purchaseWorkInProgress} from "./purchase-work-in-progress"

it("restringe a escolha a nomes observados no histórico, sem impor a finalidade aos pedidos de estoque",()=>{
 expect(purchaseCostCenters).toHaveLength(17)
 expect(new Set(purchaseCostCenters).size).toBe(17)
 expect(readPurchaseCostCenter("CENTRO DE CUSTO MARKETING")).toBe("CENTRO DE CUSTO MARKETING")
 expect(readPurchaseCostCenter("Outro")).toBe("")
 expect(purchaseNeedsCostCenter("Estoque")).toBe(false)
 expect(["Despesa","Despesas","Misto"].every(purchaseNeedsCostCenter)).toBe(true)
})
it("preserva a escolha em rascunhos e ainda lê rascunhos anteriores",()=>{
 const dados={fornecedor:"",codigo:"",comprador:"",pagamento:"",prazo:"",data:"",frete:"CIF",transportadora:"",endereco:"",observacoes:"",fiscal:"",desconto:"0",finalidade:"Despesas"}
 const snapshot={v:1,destinos:["CG"],itens:[],quantidades:{},custos:{},lote:{},dados}
 expect(purchaseWorkInProgress.parse(snapshot).dados.centro_custo).toBe("")
 const centro_custo="CENTRO DE CUSTO MARKETING"
 expect(purchaseWorkInProgress.parse({...snapshot,dados:{...dados,centro_custo}}).dados.centro_custo).toBe(centro_custo)
})
it("distingue venda casada informada, negada e pedido antigo",async()=>{
 const {purchaseTiedSaleLabel}=await import("./purchase-tied-sale")
 expect(purchaseTiedSaleLabel(true)).toBe("Sim")
 expect(purchaseTiedSaleLabel(false)).toBe("Não")
 expect(purchaseTiedSaleLabel(undefined)).toBe("Não informado")
 expect(purchaseTiedSaleLabel("false")).toBe("Não informado")
})
