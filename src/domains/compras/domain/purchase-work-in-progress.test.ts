import {expect,it} from "vitest"
import {purchaseWorkInProgress} from "./purchase-work-in-progress"
const partial={v:1,destinos:["CG"],itens:[],quantidades:{},custos:{},lote:{},dados:{fornecedor:"",codigo:"",comprador:"",pagamento:"",prazo:"7",data:"",frete:"CIF",transportadora:"",endereco:"",observacoes:"Só uma nota",fiscal:"",desconto:"0",finalidade:""}}
it("aceita rascunho sem fornecedor, pagamento, itens ou preço",()=>{
 expect(purchaseWorkInProgress.safeParse(partial).success).toBe(true)
})
it("rejeita payload fora da versão e destino desconhecido",()=>{
 expect(purchaseWorkInProgress.safeParse({...partial,v:2}).success).toBe(false)
 expect(purchaseWorkInProgress.safeParse({...partial,destinos:["OUTRA"]}).success).toBe(false)
})
