import { act, cleanup, render } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { BuyerAutoRefresh } from "./buyer-auto-refresh"

const refresh = vi.hoisted(() => vi.fn())
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }))

describe("atualização automática do painel gerencial", () => {
  beforeEach(() => { vi.useFakeTimers(); refresh.mockClear() })
  afterEach(() => { cleanup(); vi.useRealTimers() })

  it("consulta novamente sem clique e para assim que o resultado atual chega", () => {
    const { rerender } = render(<BuyerAutoRefresh needed />)
    act(() => vi.advanceTimersByTime(6000))
    expect(refresh).toHaveBeenCalledTimes(1)
    rerender(<BuyerAutoRefresh needed={false} />)
    act(() => vi.advanceTimersByTime(60000))
    expect(refresh).toHaveBeenCalledTimes(1)
  })

  it("não faz polling indefinido se as fontes falharem", () => {
    render(<BuyerAutoRefresh needed />)
    act(() => vi.advanceTimersByTime(6000))
    act(() => vi.advanceTimersByTime(16000))
    act(() => vi.advanceTimersByTime(60000))
    expect(refresh).toHaveBeenCalledTimes(2)
  })

  it("não dispara outra consulta ao mostrar um cálculo recente", () => {
    render(<BuyerAutoRefresh needed={false} />)
    act(() => vi.advanceTimersByTime(60000))
    expect(refresh).not.toHaveBeenCalled()
  })
})
