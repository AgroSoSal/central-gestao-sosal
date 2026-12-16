import {cleanup,render,screen} from "@testing-library/react"
import {afterEach,describe,expect,it} from "vitest"
import {SosalGestaoLogo} from "./sosal-gestao-logo"
afterEach(cleanup)
describe("Marca Só Sal Gestão",()=>{
 it("usa as três apresentações da arte original com nome acessível",()=>{
  render(<><SosalGestaoLogo variant="principal"/><SosalGestaoLogo variant="horizontal"/><SosalGestaoLogo variant="símbolo"/></>)
  const logos=screen.getAllByRole("img",{name:"Só Sal Gestão"})
  expect(logos).toHaveLength(3)
  for(const logo of logos)expect(logo).toHaveAttribute("src","/brand/sosal-gestao-identidade.webp")
  expect(new Set(logos.map(l=>l.parentElement?.style.aspectRatio)).size).toBe(3)
 })
})
