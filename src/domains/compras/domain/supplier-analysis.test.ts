import {describe,expect,it} from "vitest"
import type {AttendanceProduct} from "@/components/compras/atendimento-fornecedor"
import {buildSupplierAnalysisRows,productsForSupplier,resolveOrderSupplier,resolveSupplier} from "./supplier-analysis"
const p=(code:string,fornecedor="Agro Pé")=>({produto_cod:code,descricao:code,fornecedor,marca:null,grupo_subgrupo:"2.SAUDE / TESTE",linha:2,estoque_qtde:999,pedido_pendente_qtde:99,venda_qtde_90d:1,venda_valor_90d:1,cmv_90d:0,ultimo_custo:4,preco_venda_medio:1}) satisfies AttendanceProduct
const suppliers=[{codigo:"13",nome:"AGRO PÉ"},{codigo:"25",nome:"AGRO PÉ ALIMENTOS"}]
describe("análise por fornecedor",()=>{
 it("reconhece código ou nome completo e não mistura nomes parecidos",()=>{
  expect(resolveSupplier("13 · AGRO PÉ",suppliers)).toEqual(suppliers[0])
  expect(resolveSupplier("agro pe",suppliers)).toEqual(suppliers[0])
  expect(resolveSupplier("Agro",suppliers)).toBeNull()
  expect(resolveSupplier("13",[...suppliers,{codigo:"42",nome:"Agro Pe"}])).toBeNull()
  expect(productsForSupplier([p("1"),p("2","Agro Pé Alimentos")],"AGRO PE")).toEqual([p("1")])
 })
 it("seleciona por código na compra sem misturar a consulta de dois fornecedores com o mesmo nome",()=>{
  const similar=[...suppliers,{codigo:"42",nome:"Agro Pe"}]
  expect(resolveOrderSupplier("13",similar)).toEqual(similar[0])
  expect(resolveOrderSupplier("42 · agro pé",similar)).toEqual(similar[2])
  expect(resolveOrderSupplier("agro pé",similar)).toBeNull()
  expect(resolveOrderSupplier("13",[...similar,{codigo:"13",nome:"OUTRO"}])).toBeNull()
  expect(resolveSupplier("13",similar)).toBeNull()
 })
 it("mantém estoque e sugestão indisponíveis quando a base da rede não valida",()=>{
  const products=[p("1"),p("2")]
  const raw={base:"2026-12-09",filial:"REDE",estoque_filiais:4,abc_filiais:6,pedidos_base:"2026-12-09",itens:[
   {...products[0],estoque_qtde:5,pedido_pendente_qtde:0,venda_qtde_90d:15,venda_valor_90d:100,cmv_90d:80},
   {...products[1],venda_qtde_90d:0,venda_valor_90d:0,cmv_90d:0},
  ]}
  const r=buildSupplierAnalysisRows(products,raw,"2026-12-09","REDE",[])
  expect(r[0]).toMatchObject({stock:null,pending:0,sold90:15,marginPercent:20,curve:"A",suggestedQuantity:null})
  expect(r[1]).toMatchObject({marginPercent:null,curve:null,sold90:0})
 })
})
