import {cleanup,render,screen,within} from "@testing-library/react"
import {afterEach,expect,it} from "vitest"
import {buildCommercialReviewAdvice} from "@/domains/compras/domain/commercial-review-advice"
import {CommercialReviewAdviceCard} from "./commercial-review-advice-card"
afterEach(cleanup)

it("mostra números, benefício, risco e conferência, sem botões de decisão próprios",()=>{
 const advice=buildCommercialReviewAdvice({scope:"CG",delivery:"2026-12-23",items:[{
  code:"20204019",label:"BERTAC",stock:4,quantity:36,dde:0.49,projected:4.9,target:69,
  price:45.8,lastPrice:null,pending:null,service:false,
 }]})
 render(<CommercialReviewAdviceCard advice={advice} branch="Campo Grande"/>)
 const panel=screen.getByRole("region",{name:"Apoio à decisão"})
 expect(within(panel).getByText("0,5 → 4,9 dias")).toBeVisible()
 expect(within(panel).getByText("40 un.")).toBeVisible()
 expect(within(panel).getByRole("region",{name:"Risco"})).toHaveTextContent(/4,9 dias.*69 dias/)
 expect(within(panel).getByRole("region",{name:"O que conferir"})).toHaveTextContent(/pendentes indisponível/)
 expect(within(panel).queryByRole("button")).not.toBeInTheDocument()
})
