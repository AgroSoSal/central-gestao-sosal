import {webHistoryFilters,webHistoryFilterQuery} from "./shared-web-history"
import {expect,it} from "vitest"
import {sharedSiscomStatus,canMarkSiscomEntry,historyCursor} from "./shared-web-history"
it("só dá o controle para a conta autorizada e em pedido já aprovado sem vínculo",()=>{
 expect(canMarkSiscomEntry(true,"AUTORIZADO_SISCOM",null)).toBe(true)
 for(const state of ["EM_REVISAO","CANCELADO","VINCULADO_SISCOM","REPROVADO"])expect(canMarkSiscomEntry(true,state,null)).toBe(false)
 expect(canMarkSiscomEntry(false,"AUTORIZADO_SISCOM",null)).toBe(false)
 expect(canMarkSiscomEntry(true,"AUTORIZADO_SISCOM","9704")).toBe(false)
})
it("separa conferência manual do vínculo confirmado",()=>{
 expect(sharedSiscomStatus("AUTORIZADO_SISCOM",null,null)).toBe("Não conferido")
 expect(sharedSiscomStatus("AUTORIZADO_SISCOM",false,null)).toBe("Não digitado")
 expect(sharedSiscomStatus("AUTORIZADO_SISCOM",true,null)).toBe("Digitado (manual)")
 expect(sharedSiscomStatus("VINCULADO_SISCOM",false,"9704")).toBe("Vinculado ao SISCOM")
 expect(sharedSiscomStatus("EM_REVISAO",null,null)).toBe("Aguardando aprovação")
 expect(historyCursor("34")).toBe(34)
 expect(historyCursor("-34")).toBeNull()
})

it("destaca decisão sem misturar digitação ou cancelamento com aprovação",async()=>{
 const {sharedDecisionBadge}=await import("./shared-web-history")
 expect(sharedDecisionBadge("AUTORIZADO_SISCOM")).toEqual({label:"Aprovado",tone:"green"})
 expect(sharedDecisionBadge("REPROVADO")).toEqual({label:"Reprovado",tone:"red"})
 expect(sharedDecisionBadge("EM_REVISAO")).toEqual({label:"Em análise",tone:"yellow"})
 expect(sharedDecisionBadge("EM_ANALISE")).toEqual({label:"Em análise",tone:"yellow"})
 expect(sharedDecisionBadge("VINCULADO_SISCOM")).toEqual({label:"Vinculado ao SISCOM",tone:"green"})
 expect(sharedDecisionBadge("CANCELADO")).toEqual({label:"Cancelado",tone:"neutral"})
 expect(sharedDecisionBadge("QUALQUER_VALOR")).toEqual({label:"Conferir situação",tone:"neutral"})
})

it("aceita as quatro linhas do cadastro e conserva o filtro de comprador na paginação",()=>{
 const filtered=webHistoryFilters({linha:"4",comprador:" Leandro "})
 expect(filtered).toEqual({linha:4,comprador:"Leandro"})
 const params=webHistoryFilterQuery(filtered)
 expect(params.get("linha")).toBe("4")
 expect(params.get("comprador")).toBe("Leandro")
 expect(webHistoryFilters({linha:"5",comprador:["Leandro"]})).toEqual({linha:null,comprador:""})
})
