import {expect,it} from "vitest"
import {stockSignal,ddeSignal,marginSignal,abcSignal} from "./purchase-indicator-tone"
it("não confunde saldo ausente com saldo zero",()=>{
 expect(stockSignal(null,10)).toMatchObject({tone:"neutral",label:"Não informado"})
 expect(stockSignal(0,0)).toMatchObject({tone:"red",label:"Zerado"})
 expect(stockSignal(2025,72.6)).toMatchObject({tone:"green",label:"Com saldo"})
})
it("usa a meta conhecida para separar atenção e normal, sem inventar meta",()=>{
 expect(ddeSignal(8,30).tone).toBe("red")
 expect(ddeSignal(23,30).tone).toBe("yellow")
 expect(ddeSignal(72.6,30).tone).toBe("green")
 expect(ddeSignal(72.6,null)).toMatchObject({tone:"neutral",label:"Sem meta cadastrada"})
})
it("colore margem pelo sinal e ABC pela classificação",()=>{
 expect([marginSignal(1),marginSignal(0),marginSignal(-1),marginSignal(null)]).toEqual(["green","yellow","red","neutral"])
 expect(["A","B","C","—"].map(abcSignal)).toEqual(["green","yellow","red","neutral"])
})
