import {describe,expect,it} from "vitest"
import {buildCommercialReviewAdvice,type ReviewAdviceItem} from "./commercial-review-advice"

const bertac:ReviewAdviceItem={code:"20204019",label:"BERTAC LIQUIDO 1 L",stock:4,quantity:36,dde:0.49,projected:4.9,target:69,pending:null,price:45.8,lastPrice:null,service:false}
const run=(items:ReviewAdviceItem[],options:{scope?:string;purpose?:string;costCenter?:string;delivery?:string}={})=>buildCommercialReviewAdvice({items,scope:"CG",...options})
describe("apoio comercial informativo",()=>{
 it("explica pequena reposição, cobertura de 4,9 dias e pendências desconhecidas",()=>{
  const a=run([bertac])
  expect(a).toMatchObject({tone:"caution",title:"Ajuda a repor, mas a cobertura continua baixa"})
  expect(a.focus).toMatchObject({code:"20204019",stock:4,afterStock:40,projected:4.9,target:69})
  expect(a.checks.join(" ")).toMatch(/pendentes.*indisponível/i)
  expect(a.checks.join(" ")).toMatch(/última compra/i)
 })
 it("não trata dado ausente ou giro zero como cobertura favorável",()=>{
  const a=run([{...bertac,stock:null,dde:null,projected:null}])
  expect(a).toMatchObject({tone:"neutral",title:"Não foi possível avaliar a cobertura"})
  expect(a.focus?.afterStock).toBeNull()
  expect(a.checks.join(" ")).toContain("Estoque ou giro")
 })
 it("usa zero registrado e informa quando a quantidade leva até a meta",()=>{
  const a=run([{...bertac,stock:0,dde:0,projected:69,pending:0,lastPrice:45.8}],{delivery:"2026-12-23"})
  expect(a).toMatchObject({tone:"positive",focus:{stock:0,afterStock:36}})
  expect(a.benefits.join(" ")).toMatch(/atinge a meta/i)
 })
 it("não chama um pedido misto de verde quando o preço de um item subiu 10%",()=>{
  const a=run([{...bertac,projected:69,pending:0,price:110,lastPrice:100}],{delivery:"2026-12-23"})
  expect(a.tone).toBe("caution")
  expect(a.risks.join(" ")).toContain("10% acima")
 })
 it("distingue possível excesso de compra útil e mostra pedido em aberto",()=>{
  const a=run([{...bertac,dde:80,projected:100,lastPrice:45.8,pending:12}],{delivery:"2026-12-23"})
  expect(a.title).toMatch(/acima da meta/i)
  expect(a.checks.join(" ")).toMatch(/12 un\..*pendentes/i)
 })
 it("não infere cobertura da filial para o rateio da Rede",()=>{
  const a=run([bertac],{scope:"REDE"})
  expect(a).toMatchObject({tone:"neutral",focus:null,title:"Confira a cobertura de cada filial do rateio"})
 })
 it("dispensa estoque em despesas e aponta ausência do centro de custo",()=>{
  const a=run([bertac],{purpose:"Despesas"})
  expect(a).toMatchObject({tone:"caution",focus:null,title:"Despesa: confira finalidade e centro de custo"})
  expect(a.risks.join(" ")).toMatch(/Centro de custo não informado/i)
 })
})
