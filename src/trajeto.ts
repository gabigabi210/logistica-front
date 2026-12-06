export type Ponto = { latitude: number; longitude: number }

/**
 * Pontos em linha reta da origem ao destino, sem a origem e terminando no destino.
 * Serve para simular o trajeto do entregador na demonstração.
 */
export function pontosDoTrajeto(origem: Ponto, destino: Ponto, passos: number): Ponto[] {
  const total = Math.max(1, Math.floor(passos))
  return Array.from({ length: total }, (_, i) => {
    const fracao = (i + 1) / total
    return {
      latitude: origem.latitude + (destino.latitude - origem.latitude) * fracao,
      longitude: origem.longitude + (destino.longitude - origem.longitude) * fracao,
    }
  })
}

/** Posição atual pelo GPS do aparelho. */
export function posicaoAtual(): Promise<Ponto> {
  return new Promise((resolver, rejeitar) => {
    if (!('geolocation' in navigator)) {
      rejeitar(new Error('Este navegador não informa a localização.'))
      return
    }
    navigator.geolocation.getCurrentPosition(
      (posicao) => resolver({ latitude: posicao.coords.latitude, longitude: posicao.coords.longitude }),
      (erro) =>
        rejeitar(
          new Error(
            erro.code === erro.PERMISSION_DENIED
              ? 'Permita o acesso à localização para enviar a sua posição.'
              : 'Não foi possível obter a sua localização.',
          ),
        ),
      { enableHighAccuracy: true, timeout: 15_000, maximumAge: 10_000 },
    )
  })
}
