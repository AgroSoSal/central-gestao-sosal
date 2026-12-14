import { describe, expect, it } from 'vitest'
import { readBuyerOrderOutcome } from './buyer-order-outcome'

describe('resultado do envio do comprador', () => {
  it('só trata como aprovado quando a resposta tem uma reserva e um pedido interno', () => {
    expect(readBuyerOrderOutcome({cotacao_id: 42, estado:'RESERVA_FINANCEIRA', motivo:null,pedido_id:8,reserva_id:4})).toMatchObject({cotacao_id:42,estado:'RESERVA_FINANCEIRA',pedido_id:8})
    expect(readBuyerOrderOutcome({cotacao_id:42,estado:'RESERVA_FINANCEIRA',pedido_id:8})).toBeNull()
  })
  it('distingue reprovação de dados incompletos sem expor valores', () => {
    const rejected={cotacao_id:42,estado:'REPROVADO',motivo:'VERBA_INSUFICIENTE',pedido_id:null,reserva_id:null}
    expect(readBuyerOrderOutcome({...rejected,saldo:1000})).toEqual(rejected)
    expect(readBuyerOrderOutcome({...rejected,estado:'EM_ANALISE',motivo:'OTB_INDISPONIVEL'})).toMatchObject({estado:'EM_ANALISE'})
    expect(readBuyerOrderOutcome({...rejected,motivo:'42,00 de saldo'})).toBeNull()
  })
  it('aceita o protocolo legado como análise, nunca como aprovação', () => {
    expect(readBuyerOrderOutcome(42)).toEqual({cotacao_id:42,estado:'EM_ANALISE',motivo:null,pedido_id:null,reserva_id:null})
  })
})
