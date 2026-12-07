import { describe, expect, it } from "vitest"
import { buyerCashCutFactor, buyerLineBudget, distributePurchase, negotiatedPurchase, suggestedPurchaseQuantity } from "./purchase-zacarini-237"
import { ddePlanejado, PROGRESSO_DDE_ZACARINI_237, validarAtendimento, type AtendimentoInput } from "./purchase-attendance-validation"

// Casos sintéticos de caracterização: não são evidência de igualdade com
// a última pasta de trabalho. Repetir com as mesmas entradas e saídas do Excel.
describe("Compras: regressão sintética das regras Zacarini", () => {
  it("deduz estoque e pedidos pendentes; arredonda para cima sem sugestão negativa", () => {
    expect(suggestedPurchaseQuantity(2.5, 45, 80, 10)).toBe(23)
    expect(suggestedPurchaseQuantity(2, 30, 70, 10)).toBe(0)
    expect(() => suggestedPurchaseQuantity(2, 30, -1, 0)).toThrow()
  })

  it("calcula desconto, total e margem sobre preço de venda; não inventa margem", () => {
    const quote = negotiatedPurchase(100, 80, 10, 100)
    expect(quote.netCost).toBeCloseTo(72)
    expect(quote.total).toBeCloseTo(7200)
    expect(quote.margin).toBeCloseTo(0.28)
    expect(negotiatedPurchase(100, 80, 10, null).margin).toBeNull()
  })

  it("distribui exatamente a quantidade entre seis filiais sem sobras", () => {
    const parts = distributePurchase(101, [1, 1, 1, 1, 1, 1])
    expect(parts).toEqual([17, 17, 17, 16, 17, 17])
    expect(parts.reduce((a, b) => a + b, 0)).toBe(101)
    expect(distributePurchase(101, [0, 0, 0, 0, 0, 0])).toEqual([0, 0, 0, 0, 0, 0])
  })

  it("protege a necessidade mínima antes de cortar o restante da verba", () => {
    expect(buyerCashCutFactor(80, 100, 40)).toBeCloseTo(2 / 3)
    expect(buyerCashCutFactor(100, 100, 40)).toBe(1)
    expect(buyerCashCutFactor(30, 100, 40)).toBe(0)
    expect(buyerLineBudget(80, 40, 60)).toBe(60)
    // Caracteriza a proteção do mínimo mesmo se o saldo da linha for menor;
    // a autorização financeira continua independente.
    expect(buyerLineBudget(80, 40, 20)).toBe(40)
  })

  it("aplica a convergência do DDE e preserva a meta combinada", () => {
    expect(PROGRESSO_DDE_ZACARINI_237.map(p => ddePlanejado(100, 40, p)))
      .toEqual([82, 67, 55, 48, 43, 40])
    expect(ddePlanejado(366, 40, 0.3)).toBe(40)
    expect(ddePlanejado(100, 40, 0.3, 55)).toBe(55)
  })

  const base: AtendimentoInput = {
    tipo: "Mercadoria", valor: 1000, diasPMP: 60, custoDiarioPrevisto: 50,
    primeiroVencimento: "2027-01-10", primeiraDataLiberada: "2027-01-01",
    parcelas: [{ vencimento: "2027-01-10", valor: 500 }, { vencimento: "2027-02-10", valor: 500 }],
    limitesAcumulados: [{ data: "2027-01-01", limite: 600 }, { data: "2027-02-01", limite: 1000 }],
    verbasPorLinha: [{ linha: "1", valor: 1000, saldo: 1000 }],
    quantidadeOrfa: false, itensInvalidos: false,
  }
  it("conferência K22-K27 aceita cenário sintético válido; não é autorização oficial", () => {
    const result = validarAtendimento(base)
    expect(result.diasGiro).toBe(20)
    expect(result.podeGravar).toBe(true)
  })

  it("não transforma fontes financeiras ausentes em aprovação", () => {
    const result = validarAtendimento({ ...base, custoDiarioPrevisto: null, limitesAcumulados: null, verbasPorLinha: null })
    expect(result.podeGravar).toBe(false)
    expect(result.validacoes.filter(v => v.estado === "pendente").map(v => v.celula)).toEqual(["K22", "K24", "K25"])
  })

  it("detecta giro, vencimento, caixa, verba e quantidade órfã", () => {
    const result = validarAtendimento({ ...base, diasPMP: 10, primeiraDataLiberada: "2027-02-01",
      limitesAcumulados: [{ data: "2027-01-01", limite: 400 }], verbasPorLinha: [{ linha: "1", valor: 1000, saldo: 900 }], quantidadeOrfa: true })
    expect(result.podeGravar).toBe(false)
    expect(result.validacoes.filter(v => v.estado === "erro").map(v => v.celula)).toEqual(["K22", "K23", "K24", "K25", "K26"])
  })
})
