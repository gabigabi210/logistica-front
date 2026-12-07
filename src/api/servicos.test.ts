import { describe, expect, it } from 'vitest'
import { naoEncontrado, simularFetch } from '../test/utilitarios'
import { despacho } from './despacho'
import { frota } from './frota'
import { tracking } from './tracking'

describe('Frota', () => {
  it('chama as rotas de entregadores com o token', async () => {
    const chamadas = simularFetch(() => ({ corpo: {} }))
    await frota.buscar('id 1', 't')
    await frota.listar(undefined, 't')
    await frota.listar('disponivel', 't')
    await frota.cadastrar({ nome: 'Ana', telefone: '81', veiculo: 'moto' }, 't')
    await frota.alterarStatus('e1', 'inativo', 't')
    await frota.desativar('e1', 't')
    expect(chamadas.map((c) => `${c.metodo} ${c.url}`)).toEqual([
      'GET /api/frota/api/v1/entregadores/id%201',
      'GET /api/frota/api/v1/entregadores',
      'GET /api/frota/api/v1/entregadores?status=disponivel',
      'POST /api/frota/api/v1/entregadores',
      'PATCH /api/frota/api/v1/entregadores/e1/status',
      'DELETE /api/frota/api/v1/entregadores/e1',
    ])
    expect(chamadas.every((c) => c.headers.Authorization === 'Bearer t')).toBe(true)
    expect(chamadas[3].corpo).toEqual({ nome: 'Ana', telefone: '81', veiculo: 'moto' })
    expect(chamadas[4].corpo).toEqual({ status: 'inativo' })
  })
})

describe('Despacho', () => {
  it('entrega atual: 404 quer dizer que o entregador está livre', async () => {
    const chamadas = simularFetch(() => naoEncontrado('Nenhuma entrega em andamento para este entregador'))
    await expect(despacho.entregaAtual('e1')).resolves.toBeNull()
    expect(chamadas[0].url).toBe('/api/despacho/api/v1/despachos/atual?entregador_id=e1')
    expect(chamadas[0].headers.Authorization).toBeUndefined()
  })

  it('entrega atual: outros erros sobem', async () => {
    simularFetch(() => ({ status: 503, corpo: { erro: true, mensagem: 'Frota indisponivel' } }))
    await expect(despacho.entregaAtual('e1')).rejects.toMatchObject({ status: 503 })
  })

  it('rastreio e avanço de status', async () => {
    const chamadas = simularFetch(() => ({ corpo: {} }))
    await despacho.rastrear('PED 1', 't')
    await despacho.avancar('d1', 'coletado')
    expect(chamadas[0].url).toBe('/api/despacho/api/v1/despachos/rastreio?pedido_id=PED%201')
    expect(chamadas[0].headers.Authorization).toBe('Bearer t')
    expect(chamadas[1].headers.Authorization).toBeUndefined()
    expect(chamadas[1]).toMatchObject({
      metodo: 'PATCH',
      url: '/api/despacho/api/v1/despachos/d1/status',
      corpo: { status: 'coletado' },
    })
  })
})

describe('Tracking', () => {
  it('envia a posição com o token do entregador e sem horário (o servidor marca)', async () => {
    const chamadas = simularFetch(() => ({ status: 201, corpo: {} }))
    await tracking.enviarLocalizacao('d1', -8.05, -34.9, 't')
    expect(chamadas[0].headers.Authorization).toBe('Bearer t')
    expect(chamadas[0]).toMatchObject({
      metodo: 'POST',
      url: '/api/tracking/api/v1/entregas/d1/localizacoes',
      corpo: { latitude: -8.05, longitude: -34.9 },
    })
  })
})
