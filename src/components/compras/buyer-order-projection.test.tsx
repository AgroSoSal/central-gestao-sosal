import { cleanup, render, screen, within } from "@testing-library/react"
import { afterEach, describe, expect, it } from "vitest"
import { BuyerOrderProjection } from "./buyer-order-projection"

const start = "2026-12-01"
afterEach(cleanup)
describe("projeção de pedidos por competência", () => {
 it("mostra SISCOM, web sem vínculo e total dos mesmos três meses", () => {
  render(<BuyerOrderProjection start={start} data={{siscom_atualizado_em:"2026-12-09T14:37:02Z", rows:[
   {competencia:"2026-12-01", siscom:100.21, web:"20.19", siscom_count:1, siscom_installments:2, siscom_estimated:1, siscom_refs:[{id:"C-123",filial:"CG",valor:100.21}], web_count:1,web_installments:1,web_estimated:0,web_refs:[{id:"30",valor:20.19}]},
   {competencia:"2027-01-01", siscom:150, web:40},
   {competencia:"2027-02-01", siscom:0, web:0, siscom_count:0,web_count:0},
  ]}} />)
  const table=screen.getByRole("table")
  expect(within(table).getAllByRole("columnheader")).toHaveLength(4)
  const cells=within(within(table).getByRole("row", {name:/total previsto/i})).getAllByRole("cell")
  expect(cells.map(c=>c.textContent?.replace(/\u00a0/g," "))).toEqual(["R$ 120,40","R$ 190,00","R$ 0,00"])
  expect(within(table).getByRole("rowheader",{name:/^SISCOM/i})).toBeVisible()
  expect(within(table).getByRole("rowheader",{name:/Pedidos web/i})).toBeVisible()
  expect(within(table).getByText("CG · #C-123")).toBeVisible()
  expect(within(table).getByText("Web #30")).toBeVisible()
  expect(within(table).getByText("1 pedido · 2 parcelas")).toBeVisible()
  expect(within(table).getAllByText("Nenhum vencimento encontrado")).toHaveLength(2)
  expect(screen.getByText(/mês de vencimento/i)).toBeVisible()
 })
 it("não inventa zero nem total quando uma fonte ou mês está ausente", () => {
  render(<BuyerOrderProjection start={start} data={{siscom_atualizado_em:null,rows:[
   {competencia:"2026-12-01",siscom:null,web:30},
  ]}} />)
  const rows=screen.getByRole("table")
  expect(within(within(rows).getByRole("row",{name:/total previsto/i})).getAllByText("Indisponível")).toHaveLength(3)
  expect(within(rows).getByText("R$ 30,00",{normalizer:s=>s.replace(/\u00a0/g," ")})).toBeVisible()
 })
 it("mantém os cabeçalhos dos três meses enquanto carrega", () => {
  render(<BuyerOrderProjection start={start} loading />)
  expect(screen.getAllByRole("columnheader")).toHaveLength(4)
  expect(screen.getByRole("status")).toHaveTextContent("Carregando projeção")
 })
})
