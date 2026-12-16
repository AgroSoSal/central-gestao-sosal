import {cleanup,render,screen,within} from "@testing-library/react"
import {afterEach,describe,expect,it} from "vitest"
import Home from "./page"

afterEach(cleanup)

describe("Início institucional da Só Sal",()=>{
 it("substitui os cartões pela arte original otimizada e com proporção preservada",()=>{
  const {container}=render(<Home/>)
  const picture=container.querySelector("picture")
  expect(picture).toHaveClass("central-home-art")
  expect(picture).not.toHaveClass("border")
  expect(picture?.querySelector("source")).toHaveAttribute("srcset",expect.stringContaining("960w"))
  expect(picture?.querySelector("img")).toHaveAttribute("src","/brand/sosal-missao-visao-valores-1917.webp")
  expect(picture?.querySelector("img")).toHaveAttribute("width","1917")
  expect(picture?.querySelector("img")).toHaveAttribute("height","1015")
  expect(screen.queryByRole("heading",{name:"Áreas de trabalho"})).toBeNull()
  expect(screen.queryByRole("region",{name:"Setores da empresa"})).toBeNull()
 })
 it("preserva todo o texto da arte em formato que pode ser lido no celular",()=>{
  render(<Home/>)
  expect(screen.getByRole("heading",{level:1,name:"Missão, Visão e Valores"})).toBeInTheDocument()
  const text=screen.getByRole("region",{name:"Texto institucional da Só Sal"})
  for(const title of ["Missão","Visão","Valores"])expect(within(text).getByRole("heading",{name:title})).toBeInTheDocument()
  for(const value of ["Respeito:","Resultado:","Tradição:","Satisfação do cliente:"])expect(within(text).getByText(value,{exact:true})).toBeInTheDocument()
 })
})
