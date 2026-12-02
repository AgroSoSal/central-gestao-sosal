import { describe, expect, it } from "vitest"
import { csvCell } from "./export-dashboard-csv"
describe("exportação gerencial segura",()=>{
 it("escapa aspas e delimitadores",()=>expect(csvCell('a;"b"')).toBe('"a;""b"""'))
 it("neutraliza fórmulas",()=>expect(csvCell("=SUM(A1:A2)")).toBe("\"'=SUM(A1:A2)\""))
 it("preserva números negativos",()=>expect(csvCell("-123,45")).toBe('"-123,45"'))
})
