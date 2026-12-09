import {renderToStaticMarkup} from "react-dom/server"
import {describe,expect,it} from "vitest"
import {calculateOtb} from "@/domains/compras/domain/otb-calculation"
import {BuyerThreeMonths} from "./buyer-three-months"

const months=calculateOtb({source:"QA",baseDate:"2026-12-08",months:["2027-01-01","2027-02-01","2027-03-01"],cashCaps:[10000,10000,10000],mpNeeds:[0,0,0],buyerShare:0.85,subgroups:[1,2,3,4].map(i=>({line:"Linha "+i,name:"Grupo "+i,kind:"S",openingStock:1000,priorOrders:0,forecastCost:[1000,1000,1000],targetStock:[1000,1000,1000],curveAShare:1,alreadyRecorded:[0,0,0],tiedSalesApproved:[0,0,0]}))}).months

describe("projeção de verba no portal do comprador",()=>{
 it("mostra as três competências pelos nomes comerciais sem sugerir autorização",()=>{
  const html=renderToStaticMarkup(<BuyerThreeMonths months={months}/>)
  for(const text of ["jan. de 2027","fev. de 2027","mar. de 2027","Nutrição","Saúde","Outros","Pastagem","Não é saldo disponível nem autorização"])expect(html).toContain(text)
  expect(html).not.toMatch(/Linha [1-4]/)
 })
 it("marca competências ausentes sem preencher com zero",()=>{
  const html=renderToStaticMarkup(<BuyerThreeMonths months={[months[0],months[2]]}/>)
  expect(html).toContain("fev. de 2027")
  expect(html).toMatch(/Indisponível/)
  expect(html).not.toContain("R$ 0,00")
 })
 it("mantém os nomes e os meses visíveis quando a verba está indisponível",()=>{
  const html=renderToStaticMarkup(<BuyerThreeMonths months={[]} start="2027-01-01" status="unavailable" notice="A carteira precisa ser conferida."/>)
  for(const text of ["jan. de 2027","fev. de 2027","mar. de 2027","Nutrição","Saúde","Outros","Pastagem","A carteira precisa ser conferida."])expect(html).toContain(text)
  expect(html).toContain("Indisponível")
  expect(html).not.toContain("R$")
 })
 it("mostra a tabela durante a consulta sem chamar ausência de valor de zero",()=>{
  const html=renderToStaticMarkup(<BuyerThreeMonths months={[]} start="2027-01-01" status="loading"/>)
  expect(html).toContain("Calculando verba indicativa…")
  expect(html).toContain("Saúde")
  expect(html).not.toContain("R$")
 })
})
