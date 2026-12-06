import { describe, expect, it, vi } from 'vitest'
import { distancia, hora, linkDoMapa, reais } from './formatos'
import { pontosDoTrajeto, posicaoAtual } from './trajeto'

describe('formatos', () => {
  it('formata dinheiro, distância, hora e mapa', () => {
    expect(reais(1250).replace(/\s/g, ' ')).toBe('R$ 12,50')
    expect(reais(null)).toBe('—')
    expect(distancia(850)).toBe('850 m')
    expect(distancia(2345)).toBe('2,3 km')
    expect(distancia(undefined)).toBe('—')
    expect(hora('2026-12-06T13:05:09Z')).toMatch(/^\d{2}:\d{2}:\d{2}$/)
    expect(hora(new Date('2026-12-06T13:05:09Z'))).toMatch(/^\d{2}:\d{2}:\d{2}$/)
    expect(hora('ontem')).toBe('—')
    expect(hora(null)).toBe('—')
    expect(linkDoMapa(-8.0476, -34.877)).toBe(
      'https://www.openstreetmap.org/?mlat=-8.04760&mlon=-34.87700#map=16/-8.04760/-34.87700',
    )
  })
})

describe('pontosDoTrajeto', () => {
  it('vai da origem ao destino em passos iguais, terminando no destino', () => {
    const pontos = pontosDoTrajeto({ latitude: 0, longitude: 0 }, { latitude: 4, longitude: -8 }, 4)
    expect(pontos).toEqual([
      { latitude: 1, longitude: -2 },
      { latitude: 2, longitude: -4 },
      { latitude: 3, longitude: -6 },
      { latitude: 4, longitude: -8 },
    ])
    expect(pontosDoTrajeto({ latitude: 0, longitude: 0 }, { latitude: 1, longitude: 1 }, 0)).toHaveLength(1)
  })
})

describe('posicaoAtual', () => {
  const comGeolocalizacao = (getCurrentPosition: unknown) =>
    Object.defineProperty(navigator, 'geolocation', { value: { getCurrentPosition }, configurable: true })

  it('devolve a posição do GPS', async () => {
    comGeolocalizacao(vi.fn((ok: PositionCallback) => ok({ coords: { latitude: 1, longitude: 2 } } as GeolocationPosition)))
    await expect(posicaoAtual()).resolves.toEqual({ latitude: 1, longitude: 2 })
  })

  it('explica quando o usuário negou a permissão ou o GPS falhou', async () => {
    const falhar = (code: number) =>
      comGeolocalizacao(
        vi.fn((_ok: PositionCallback, erro: PositionErrorCallback) =>
          erro({ code, PERMISSION_DENIED: 1 } as GeolocationPositionError),
        ),
      )
    falhar(1)
    await expect(posicaoAtual()).rejects.toThrow(/Permita o acesso/)
    falhar(2)
    await expect(posicaoAtual()).rejects.toThrow(/Não foi possível obter/)
  })

  it('avisa quando o navegador não tem geolocalização', async () => {
    const original = Object.getOwnPropertyDescriptor(navigator, 'geolocation')
    // @ts-expect-error remove a propriedade para simular navegador sem GPS
    delete navigator.geolocation
    await expect(posicaoAtual()).rejects.toThrow(/não informa/)
    if (original) Object.defineProperty(navigator, 'geolocation', original)
  })
})
