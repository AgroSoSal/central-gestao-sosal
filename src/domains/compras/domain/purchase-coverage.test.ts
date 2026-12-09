import {describe,expect,it} from "vitest"
import {describePurchaseCoverage} from "./purchase-coverage"

describe("diagnóstico de cobertura da carteira",()=>{
 const current={base:"2026-12-09",filial:"REDE",estoque_filiais:5,abc_filiais:6,pedidos_base:"2026-12-08"}
 it("separa as fontes reconhecidas sem inventar resultado da rede",()=>{
  expect(describePurchaseCoverage(current,null,"2026-12-09","REDE").map(s=>s.status)).toEqual(["5 de 6 filiais na data-base","6 de 6 filiais na data-base","Última atualização: 08/12/2026"])
 })
 it("não apresenta dados fora do recorte ou quando a consulta excede o tempo",()=>{
  for(const rows of [
   describePurchaseCoverage(current,null,"2026-12-09","CG"),
   describePurchaseCoverage(current,{code:"57014"},"2026-12-09","REDE")
  ])expect(rows.map(r=>r.status)).toEqual(["Não confirmado","Não confirmado","Não confirmado"])
 })
})
