import { describe, expect, it } from 'vitest'
import { lerConfig } from './config'

describe('lerConfig', () => {
  it('usa os padrões do desenvolvimento local', () => {
    expect(lerConfig({})).toEqual({
      frotaUrl: '/api/frota',
      trackingUrl: '/api/tracking',
      despachoUrl: '/api/despacho',
      authUrl: 'https://identidade-auth-staging.onrender.com',
      clientId: 'delivery-app',
      cadastroUrl: 'https://front-delivery-identidade.pages.dev/cadastro',
      intervaloAtualizacaoMs: 5000,
    })
  })

  it('lê as variáveis e tira a barra do fim das URLs', () => {
    const config = lerConfig({
      VITE_FROTA_URL: 'https://logistica-frota.onrender.com/',
      VITE_TRACKING_URL: ' https://logistica-tracking.onrender.com ',
      VITE_DESPACHO_URL: 'https://logistica-despacho.onrender.com//',
      VITE_IDENTIDADE_AUTH_URL: 'https://auth.exemplo/',
      VITE_IDENTIDADE_CLIENT_ID: 'outro-app',
      VITE_IDENTIDADE_CADASTRO_URL: 'https://cadastro.exemplo/cadastro',
      VITE_INTERVALO_ATUALIZACAO_MS: '3000',
    })
    expect(config.frotaUrl).toBe('https://logistica-frota.onrender.com')
    expect(config.trackingUrl).toBe('https://logistica-tracking.onrender.com')
    expect(config.despachoUrl).toBe('https://logistica-despacho.onrender.com')
    expect(config.authUrl).toBe('https://auth.exemplo')
    expect(config.clientId).toBe('outro-app')
    expect(config.cadastroUrl).toBe('https://cadastro.exemplo/cadastro')
    expect(config.intervaloAtualizacaoMs).toBe(3000)
  })

  it('ignora valores vazios e intervalos inválidos ou curtos demais', () => {
    expect(lerConfig({ VITE_FROTA_URL: '  ', VITE_INTERVALO_ATUALIZACAO_MS: 'abc' })).toMatchObject({
      frotaUrl: '/api/frota',
      intervaloAtualizacaoMs: 5000,
    })
    expect(lerConfig({ VITE_INTERVALO_ATUALIZACAO_MS: '200' }).intervaloAtualizacaoMs).toBe(5000)
  })
})
