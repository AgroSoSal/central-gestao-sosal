import {expect,it} from "vitest"
import {auditCommercialReason,projectedReviewDde} from "./commercial-review"
import {networkPriceDeviation} from "./purchase-network-reference"
it("não exige justificativa e preserva uma observação curta no registro",()=>{
 expect(auditCommercialReason(" ")).toBe("Sem observação informada.")
 expect(auditCommercialReason("ok")).toContain("ok")
 expect(auditCommercialReason("ok")?.length).toBeGreaterThanOrEqual(5)
 expect(auditCommercialReason("x".repeat(501))).toBeNull()
})
it("calcula só com estoque, giro e quantidade conhecidos",()=>{
 expect(projectedReviewDde(4,729,90,36)).toBeCloseTo(4.94,2)
 expect(projectedReviewDde(null,729,90,36)).toBeNull()
 expect(projectedReviewDde(4,0,90,36)).toBeNull()
})
it("detecta as duas quedas de custo reportadas",()=>{
 expect(networkPriceDeviation("10",15.73)).toBeCloseTo(-36.43,2)
 expect(networkPriceDeviation("30",41.6654)).toBeCloseTo(-28,1)
})
