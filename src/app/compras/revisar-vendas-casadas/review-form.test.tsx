import {render,screen,waitFor} from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import {beforeEach,describe,expect,it,vi} from "vitest"
import {ReviewForm} from "./review-form"

const {review}=vi.hoisted(()=>({review:vi.fn()}))
vi.mock("./actions",()=>({reviewDirectSale:review}))
describe("Revisar uma candidata",()=>{
 beforeEach(()=>review.mockReset())
 it("confirma apenas a quantidade digitada, não o total vendido",async()=>{
  const u=userEvent.setup()
  review.mockResolvedValue({ok:true,message:"Decisão registrada, sem alterar a reposição."})
  render(<ReviewForm filial="CG" codigo="0012" dia="2026-12-01" max={100}/>)
  await u.click(screen.getByRole("button",{name:"Revisar suspeita"}))
  await u.type(screen.getByRole("textbox",{name:"Quantidade casada"}),"55,25")
  await u.click(screen.getByRole("button",{name:"Confirmar venda casada"}))
  await waitFor(()=>expect(review).toHaveBeenCalledOnce())
  const data=review.mock.calls[0][1] as FormData
  expect(data.get("decisao")).toBe("CONFIRMADA")
  expect(data.get("quantidade")).toBe("55,25")
  expect(await screen.findByRole("status")).toHaveTextContent("sem alterar a reposição")
 })
 it("permite descartar sem perguntar quantidade",async()=>{
  const u=userEvent.setup()
  review.mockResolvedValue({ok:true,message:"Decisão registrada."})
  render(<ReviewForm filial="CG" codigo="0012" dia="2026-12-01" max={100}/>)
  await u.click(screen.getByRole("button",{name:"Revisar suspeita"}))
  await u.click(screen.getByRole("button",{name:"Não é venda casada"}))
  await waitFor(()=>expect(review).toHaveBeenCalledOnce())
  const data=review.mock.calls[0][1] as FormData
  expect(data.get("decisao")).toBe("DESCARTADA")
  expect(data.get("quantidade")).toBe("")
 })
})
