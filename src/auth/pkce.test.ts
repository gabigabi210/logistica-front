import { describe, expect, it } from 'vitest'
import { aleatorio, base64url, gerarChallenge } from './pkce'

describe('PKCE', () => {
  it('gera o challenge S256 do exemplo da RFC 7636', async () => {
    expect(await gerarChallenge('dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk')).toBe(
      'E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM',
    )
  })

  it('gera verifiers de 43 caracteres base64url, diferentes a cada vez', () => {
    const a = aleatorio()
    const b = aleatorio()
    expect(a).toMatch(/^[A-Za-z0-9_-]{43}$/)
    expect(a).not.toBe(b)
    expect(aleatorio(16)).toHaveLength(22)
  })

  it('base64url troca + e / e tira o preenchimento', () => {
    expect(base64url(new Uint8Array([251, 255, 191]))).toBe('-_-_')
    expect(base64url(new Uint8Array([1]))).toBe('AQ')
  })
})
