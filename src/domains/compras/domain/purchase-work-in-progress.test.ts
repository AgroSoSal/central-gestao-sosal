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
it("preserva vendedor do fornecedor em um campo próprio",()=>{
 const {dados}=purchaseWorkInProgress.parse({...partial,dados:{...partial.dados,vendedor_fornecedor:"  Ana Martins  "}})
 expect(dados).toHaveProperty("vendedor_fornecedor","Ana Martins")
 expect(purchaseWorkInProgress.safeParse({...partial,dados:{...partial.dados,vendedor_fornecedor:"A\nB"}}).success).toBe(false)
})
