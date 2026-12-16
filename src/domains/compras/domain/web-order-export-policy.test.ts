import {expect,it} from "vitest"
import {canExportWebOrderPng} from "./web-order-detail"
it("exige autorização confirmada, situação aprovada e número oficial",()=>{
 expect(canExportWebOrderPng({estado:"AUTORIZADO_SISCOM",numero:9701,png_liberado:true})).toBe(true)
 expect(canExportWebOrderPng({estado:"VINCULADO_SISCOM",numero:9701,png_liberado:true})).toBe(true)
 for(const estado of ["EM_REVISAO","REPROVADO","CANCELADO","DEVOLVIDO"])expect(canExportWebOrderPng({estado,numero:9701,png_liberado:true})).toBe(false)
 expect(canExportWebOrderPng({estado:"AUTORIZADO_SISCOM",numero:9701})).toBe(false)
 expect(canExportWebOrderPng({estado:"AUTORIZADO_SISCOM",numero:null,png_liberado:true})).toBe(false)
})
