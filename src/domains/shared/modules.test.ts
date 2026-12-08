import {describe,it,expect} from "vitest"
import {MODULES,MODULE_SECTORS,sectorModules,moduleHref,activeModule,isModuleAvailable} from "./modules"
describe("navegação central por setor",()=>{
 it("exibe cada módulo disponível uma única vez",()=>{
 const all=MODULE_SECTORS.flatMap(s=>sectorModules(s.modules).map(m=>m.id))
 expect(new Set(all).size).toBe(all.length)
 expect([...all].sort()).toEqual(MODULES.filter(isModuleAvailable).map(m=>m.id).sort())
 })
 it("usa a entrada oficial de compras",()=>{
 expect(moduleHref(MODULES.find(m=>m.id==="compras")!)).toBe("/compras/portal/comprador")
 expect(activeModule("/compras/comprador/transferencias")?.id).toBe("compras")
 })
 it("identifica rotas por segmento",()=>{
 expect(activeModule("/")?.id).toBeUndefined()
 expect(activeModule("/compras-antigas")?.id).toBeUndefined()
 expect(activeModule("/administracao")?.id).toBeUndefined()
 })
})
