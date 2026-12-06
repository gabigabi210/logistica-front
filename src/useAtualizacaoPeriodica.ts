import { useEffect } from 'react'

/**
 * Chama `carregar` agora e depois a cada `intervaloMs`, enquanto `ativo`. Recomeça quando
 * `carregar` muda (use useCallback). Não sobrepõe chamadas: a próxima espera a anterior terminar.
 */
export function useAtualizacaoPeriodica(carregar: () => Promise<void>, intervaloMs: number, ativo = true): void {
  useEffect(() => {
    if (!ativo) return
    let parado = false
    let temporizador: number | undefined
    const rodada = async () => {
      try {
        await carregar()
      } finally {
        if (!parado) temporizador = window.setTimeout(rodada, intervaloMs)
      }
    }
    void rodada()
    return () => {
      parado = true
      window.clearTimeout(temporizador)
    }
  }, [carregar, intervaloMs, ativo])
}
