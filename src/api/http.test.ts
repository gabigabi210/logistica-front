import { describe, expect, it, vi } from 'vitest'
import { simularFetch } from '../test/utilitarios'
import { ErroApi, idDeCorrelacao, mensagemDeErro, requisitar, SEM_RESPOSTA } from './http'

describe('requisitar', () => {
  it('manda token, id de correlação e corpo JSON', async () => {
    const chamadas = simularFetch(() => ({ status: 201, corpo: { ok: true } }))
    const resposta = await requisitar<{ ok: boolean }>('/api/x', { metodo: 'POST', corpo: { a: 1 }, token: 't0k' })
    expect(resposta).toEqual({ ok: true })
    const [req] = chamadas
    expect(req.metodo).toBe('POST')
    expect(req.corpo).toEqual({ a: 1 })
    expect(req.headers.Authorization).toBe('Bearer t0k')
    expect(req.headers['Content-Type']).toBe('application/json')
    expect(req.headers['X-Correlation-Id']).toMatch(/\S{8,}/)
  })

  it('GET sem token não manda Authorization nem Content-Type', async () => {
    const chamadas = simularFetch(() => ({ corpo: [] }))
    await requisitar('/api/x')
    expect(chamadas[0].metodo).toBe('GET')
    expect(chamadas[0].headers.Authorization).toBeUndefined()
    expect(chamadas[0].headers['Content-Type']).toBeUndefined()
  })

  it('resposta vazia (204) vira null', async () => {
    simularFetch(() => ({ status: 204 }))
    await expect(requisitar('/api/x', { metodo: 'DELETE' })).resolves.toBeNull()
  })

  it('erro traz a mensagem do serviço e o status', async () => {
    simularFetch(() => ({ status: 409, corpo: { erro: true, mensagem: 'Telefone já cadastrado' } }))
    const erro = await requisitar('/api/x').catch((e: unknown) => e)
    expect(erro).toBeInstanceOf(ErroApi)
    expect(erro).toMatchObject({ status: 409, message: 'Telefone já cadastrado' })
  })

  it('erro sem corpo JSON usa uma mensagem pelo status', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('<html>erro</html>', { status: 503 })))
    await expect(requisitar('/api/x')).rejects.toMatchObject({ status: 503, message: expect.stringMatching(/indisponível/) })
  })

  it('serviço que não responde vira status 0', async () => {
    simularFetch(() => Promise.reject(new TypeError('Failed to fetch')))
    await expect(requisitar('/api/x')).rejects.toMatchObject({ status: 0, message: SEM_RESPOSTA })
  })
})

describe('mensagemDeErro', () => {
  it('procura a mensagem nos campos usuais', () => {
    expect(mensagemDeErro({ message: 'm' }, 400)).toBe('m')
    expect(mensagemDeErro({ detail: 'd' }, 400)).toBe('d')
    expect(mensagemDeErro({ mensagem: ' ' }, 403)).toMatch(/permissão/)
    expect(mensagemDeErro(null, 418)).toBe('O serviço respondeu com erro (HTTP 418).')
  })
})

describe('idDeCorrelacao', () => {
  it('funciona mesmo sem crypto.randomUUID', () => {
    vi.spyOn(crypto, 'randomUUID').mockImplementation(undefined as never)
    Object.defineProperty(crypto, 'randomUUID', { value: undefined, configurable: true })
    expect(idDeCorrelacao()).toMatch(/^front-/)
  })
})
