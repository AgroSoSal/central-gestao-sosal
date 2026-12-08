import {describe,it,expect} from "vitest"
import {buildNeedRows,needSummary,readNeedSource,readSelection,type NeedProduct} from "./purchase-needs"
const product=(code:string,changes:Partial<NeedProduct>={}):NeedProduct=>({produto_cod:code,descricao:"Produto "+code,marca:"Marca",fornecedor:"Fornecedor",grupo_subgrupo:"2.SAUDE / TESTE",linha:2,estoque_qtde:0,pedido_pendente_qtde:0,pedido_segurado:0,pedido_interno:0,venda_qtde_90d:900,venda_valor_90d:10000,cmv_90d:7000,ultimo_custo:10,preco_venda_medio:15,...changes})
describe("carteira automática de necessidades",()=>{
 it("calcula necessidade sem pesquisar: estoque, pedidos e internos",()=>{
  const {rows}=buildNeedRows([product("A",{estoque_qtde:100,pedido_pendente_qtde:50,pedido_interno:20})],()=>45)
  expect(rows[0].quantity).toBe(280)
  expect(rows[0].estimate).toBe(2800)
  expect(rows[0].dde).toBe(10)
  expect(rows[0].ddeIncoming).toBe(15)
 })
 it("prioriza ruptura antes de crítica",()=>{
  const {rows}=buildNeedRows([product("B",{estoque_qtde:50}),product("A")],()=>45)
  expect(rows.map(r=>r.priority)).toEqual(["ruptura","critica"])
 })
 it("não recomenda compra adicional se pedidos já cobrem necessidade",()=>{
  const {rows}=buildNeedRows([product("A",{pedido_pendente_qtde:450})],()=>45)
  expect(rows[0].priority).toBe("acompanhar")
  expect(rows[0].quantity).toBe(0)
 })
 it("não desconta pedido segurado como entrada disponível",()=>{
  const {rows}=buildNeedRows([product("A",{pedido_segurado:450})],()=>45)
  expect(rows[0].quantity).toBe(450)
 })
 it("não presume meta ausente ou estoque negativo como zero",()=>{
  const {rows}=buildNeedRows([product("A",{estoque_qtde:-1}),product("B")],p=>p.produto_cod==="A"?45:null)
  expect(rows.every(r=>r.priority==="pendente"&&r.quantity===null)).toBe(true)
 })
 it("separa matéria-prima e produção própria",()=>{
  const {rows,excluded,material}=buildNeedRows([product("P",{linha:1,grupo_subgrupo:"1.LINHA NUTRIÇÃO / RAÇÃO"}),product("M",{linha:1,grupo_subgrupo:"1.LINHA NUTRIÇÃO / MATERIA PRIMA"}),product("S")],()=>45)
  expect(rows.map(r=>r.product.produto_cod)).toEqual(["S"])
  expect(excluded).toBe(1)
  expect(material).toBe(1)
 })
 it("não estima custos ausentes",()=>{
  const {rows}=buildNeedRows([product("A",{ultimo_custo:null})],()=>45)
  expect(needSummary(rows)).toMatchObject({count:1,estimate:0,withoutCost:1})
 })
 it("rejeita fontes defasadas e seleção inválida",()=>{
  const raw={base:"2026-12-08",filial:"REDE",estoque_atualizado:"2026-12-08T06:00:00Z",estoque_filiais:6,abc_filiais:6,pedidos_base:"2026-12-08",pedidos_atualizado:"2026-12-08T06:00:00Z",itens:[product("A")]}
  expect(readNeedSource(raw,null,raw.base,raw.filial)).not.toBeNull()
  expect(readNeedSource({...raw,abc_filiais:5},null,raw.base,raw.filial)).toBeNull()
  expect(readNeedSource({...raw,pedidos_base:"2026-12-07"},null,raw.base,raw.filial)).toBeNull()
  expect(readSelection("A,B")).toEqual(["A","B"])
  expect(readSelection("A,A")).toEqual([])
  expect(readSelection("A,%")).toEqual([])
 })
})
