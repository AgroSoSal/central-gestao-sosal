import { describe, expect, it } from "vitest"
import { allocatePurchaseByBranch2314, coverageWithPending2314, readAttendanceDemand2314 } from "./attendance-demand-2314"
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

// Casos de referência: arquivo Gestão Zacarini - Painel 2.3.14(1).xlsx,
// Atendimento Fornecedor!F63:Y64. Valores da foto original, não do banco atual.
describe("Zacarini 2.3.14: regressão com células do arquivo original", () => {
  it.each([
    { stock: 136, pending: 150, daily: 16.31111111111111, target: 43, suggestion: 416, dde: 17.534059945504087, cost: 632, price: 810.80097004279594, margin: 0.22052387287272046 },
    { stock: 25, pending: 0, daily: 37.731875740521332, target: 32, suggestion: 1183, dde: 0.66256976387611155, cost: 240, price: 274.55197255574615, margin: 0.12584856788355647 },
  ])("reproduz L, J, Y e X da linha da planilha", ({stock,pending,daily,target,suggestion,dde,cost,price,margin}) => {
    expect(suggestedPurchaseQuantity(daily,target,stock,pending)).toBe(suggestion)
    expect(coverageWithPending2314(stock,pending,daily)).toBeCloseTo(dde,10)
    expect(coverageWithPending2314(stock,pending,daily,suggestion)).toBeGreaterThanOrEqual(target)
    expect(negotiatedPurchase(1,cost,0,price).margin).toBeCloseTo(margin,10)
  })
  it("X63 deixa margem vazia quando o preço usado é zero", () => {
    expect(negotiatedPurchase(1,0,0,100).margin).toBeNull()
    expect(negotiatedPurchase(1,80,100,100).margin).toBe(1)
  })
  it("replica C8:E8 da Verba Comprador com a foto original", () => {
    expect(buyerCashCutFactor(9549210.764951557,8594289.688456403,2103852.953547263)).toBe(1)
    expect(buyerCashCutFactor(6467124.292286193,5820411.863057574,0)).toBe(1)
    expect(buyerCashCutFactor(6021168.654264946,5419051.788838452,1435922.428721215)).toBe(1)
  })
  it("reproduz E14 e M15 da Verba Comprador, inclusive proteção de mínimos", () => {
    expect(buyerLineBudget(705049.6366032279,213133.3988743667,-182545.1716361912)).toBeCloseTo(213133.3988743667,6)
    expect(buyerLineBudget(1617818.0650664347,1435922.4287212151,1342847.4989923541)).toBeCloseTo(1435922.4287212151,6)
  })
  it("rateio de 1 unidade respeita a ordem Excel CG, BDS, PG, RIO, CX, AN e remapeia para o ERP", () => {
    const rows=["BDS","CG","RIO","CX","PG","AN"].map(filial=>({filial,stock:0,pending:0,sales90d:90}))
    expect(allocatePurchaseByBranch2314({quantity:1,targetDde:30,networkDaily:6,rows})).toEqual([0,0,0,0,1,0])
    expect(allocatePurchaseByBranch2314({quantity:1,targetDde:30,networkDaily:null,rows})).toBeNull()
    expect(allocatePurchaseByBranch2314({quantity:1,targetDde:30,networkDaily:6,rows:rows.slice(0,5)})).toBeNull()
  })
  it("usa previsão sazonal e não histórico como demanda diária no rateio", () => {
    const rows=["BDS","CG","RIO","CX","PG","AN"].map(filial=>({filial,stock:filial==="BDS"?20:0,pending:0,sales90d:90}))
    // Com previsão rede=12, cada filial tem venda prevista 2/dia; necessidades são 40 e 60.
    expect(allocatePurchaseByBranch2314({quantity:340,targetDde:30,networkDaily:12,rows})).toEqual([40,60,60,60,60,60])
  })
  it("não substitui previsão ausente por zero ou média histórica", () => {
    expect(readAttendanceDemand2314([],new Error("RPC indisponível"))).toEqual([])
    expect(readAttendanceDemand2314([{produto_codigo:"a",grupo_subgrupo:"g",data_fim:"2026-12-05",venda_dia_prevista_rede:3,venda_dia_prevista_filial:null}],null)).toEqual([])
    expect(coverageWithPending2314(1,0,null)).toBeNull()
    expect(coverageWithPending2314(1,0,0)).toBeNull()
  })
})
