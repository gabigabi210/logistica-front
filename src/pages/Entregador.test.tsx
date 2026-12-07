import { act, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Despacho } from '../api/despacho'
import type { Entregador } from '../api/frota'
import { saudacao } from '../formatos'
import { ID_ENTREGADOR, logarComo, renderizarApp, simularFetch, type Requisicao, type Resposta } from '../test/utilitarios'

const perfilBase: Entregador = {
  id: ID_ENTREGADOR,
  nome: 'Rafa Lima',
  telefone: '81999990000',
  veiculo: 'moto',
  placa: 'ABC1D23',
  status: 'inativo',
  criadoEm: '2026-12-01T10:00:00Z',
}

const entregaBase: Despacho = {
  id: 'desp-1',
  pedidoId: 'PED-10',
  entregadorId: ID_ENTREGADOR,
  latitudeOrigem: -8.0,
  longitudeOrigem: -34.0,
  latitudeDestino: -8.8,
  longitudeDestino: -34.8,
  distanciaMetros: 2400,
  freteCentavos: 860,
  status: 'alocado',
  criadoEm: '2026-12-06T10:00:00Z',
  atualizadoEm: '2026-12-06T10:00:00Z',
  clienteId: 'cli-1',
}

type Estado = { perfil: Entregador; entrega: Despacho | null; outras?: (req: Requisicao) => Resposta | undefined }

function backend(estado: Estado) {
  return simularFetch((req) => {
    const extra = estado.outras?.(req)
    if (extra) return extra
    if (req.url.includes('/entregadores/') && req.metodo === 'GET') return { corpo: estado.perfil }
    if (req.url.endsWith('/status') && req.url.includes('/entregadores/')) {
      estado.perfil = { ...estado.perfil, status: (req.corpo as { status: Entregador['status'] }).status }
      return { corpo: estado.perfil }
    }
    if (req.url.includes('/despachos/atual')) {
      return estado.entrega ? { corpo: estado.entrega } : { status: 404, corpo: { erro: true, mensagem: 'Nenhuma entrega' } }
    }
    if (req.url.includes('/despachos/') && req.metodo === 'PATCH') {
      const status = (req.corpo as { status: Despacho['status'] }).status
      const atualizada = { ...estado.entrega!, status }
      estado.entrega = status === 'entregue' ? null : atualizada
      if (status === 'entregue') estado.perfil = { ...estado.perfil, status: 'disponivel' }
      return { corpo: atualizada }
    }
    if (req.url.includes('/localizacoes')) return { status: 201, corpo: { id: 'l1' } }
    return { status: 500, corpo: { erro: true, mensagem: `rota inesperada ${req.url}` } }
  })
}

beforeEach(() => {
  logarComo('ENTREGADOR')
})

describe('área do entregador', () => {
  it('usa o id do token (sub) e mostra o cadastro sem pedir id', async () => {
    const chamadas = backend({ perfil: perfilBase, entrega: null })
    renderizarApp('/entregador')
    expect(await screen.findByRole('heading', { name: 'Olá, Rafa' })).toBeInTheDocument()
    expect(screen.getByText('moto · ABC1D23')).toBeInTheDocument()
    expect(screen.getByText('Inativo')).toBeInTheDocument()
    expect(await screen.findByText('Nenhuma entrega no momento.')).toBeInTheDocument()
    const frota = chamadas.find((c) => c.url.includes('/entregadores/'))!
    expect(frota.url).toBe(`/api/frota/api/v1/entregadores/${ID_ENTREGADOR}`)
    expect(frota.headers.Authorization).toMatch(/^Bearer /)
    expect(chamadas.find((c) => c.url.includes('/despachos/atual'))!.url).toContain(`entregador_id=${ID_ENTREGADOR}`)
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument()
  })

  it('fica disponível e depois pausa', async () => {
    const chamadas = backend({ perfil: perfilBase, entrega: null })
    renderizarApp('/entregador')
    await userEvent.click(await screen.findByRole('button', { name: 'Ficar disponível' }))
    expect(await screen.findByText('Você está disponível para receber entregas.')).toBeInTheDocument()
    expect(screen.getByText('Disponível')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Pausar (ficar inativo)' }))
    expect(await screen.findByText('Você saiu da fila de entregas.')).toBeInTheDocument()
    const patches = chamadas.filter((c) => c.metodo === 'PATCH')
    expect(patches.map((c) => c.corpo)).toEqual([{ status: 'disponivel' }, { status: 'inativo' }])
  })

  it('mostra o erro quando a Frota recusa a mudança de status', async () => {
    backend({
      perfil: perfilBase,
      entrega: null,
      outras: (req) => (req.metodo === 'PATCH' ? { status: 409, corpo: { erro: true, mensagem: 'Conflito de status' } } : undefined),
    })
    renderizarApp('/entregador')
    await userEvent.click(await screen.findByRole('button', { name: 'Ficar disponível' }))
    expect(await screen.findByText('Conflito de status')).toBeInTheDocument()
  })

  it('leva a entrega da coleta até a entrega', async () => {
    const estado: Estado = { perfil: { ...perfilBase, status: 'ocupado' }, entrega: { ...entregaBase } }
    const chamadas = backend(estado)
    renderizarApp('/entregador')
    expect(await screen.findByText('PED-10')).toBeInTheDocument()
    expect(screen.getByText('Você está em uma entrega.')).toBeInTheDocument()
    expect(screen.getByText('2,4 km')).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Confirmar coleta' }))
    await userEvent.click(await screen.findByRole('button', { name: 'Saí para a entrega' }))
    await userEvent.click(await screen.findByRole('button', { name: 'Confirmar entrega' }))

    expect(await screen.findByText('Entrega do pedido PED-10 concluída. Bom trabalho!')).toBeInTheDocument()
    expect(screen.getByText('Nenhuma entrega no momento.')).toBeInTheDocument()
    expect(await screen.findByText('Disponível')).toBeInTheDocument()
    const passos = chamadas.filter((c) => c.metodo === 'PATCH').map((c) => c.corpo)
    expect(passos).toEqual([{ status: 'coletado' }, { status: 'em_rota' }, { status: 'entregue' }])
    expect(chamadas.filter((c) => c.metodo === 'PATCH').every((c) => c.headers.Authorization === undefined)).toBe(true)
  })

  it('mostra o erro do Despacho ao avançar e recarrega a entrega', async () => {
    backend({
      perfil: { ...perfilBase, status: 'ocupado' },
      entrega: { ...entregaBase },
      outras: (req) =>
        req.metodo === 'PATCH' ? { status: 409, corpo: { erro: true, mensagem: 'Transicao invalida' } } : undefined,
    })
    renderizarApp('/entregador')
    await userEvent.click(await screen.findByRole('button', { name: 'Confirmar coleta' }))
    expect(await screen.findByText('Transicao invalida')).toBeInTheDocument()
  })

  it('envia a localização do GPS durante a entrega', async () => {
    Object.defineProperty(navigator, 'geolocation', {
      configurable: true,
      value: {
        getCurrentPosition: (ok: PositionCallback) => ok({ coords: { latitude: -8.1, longitude: -34.2 } } as GeolocationPosition),
      },
    })
    const chamadas = backend({ perfil: { ...perfilBase, status: 'ocupado' }, entrega: { ...entregaBase, status: 'em_rota' } })
    renderizarApp('/entregador')
    await userEvent.click(await screen.findByRole('button', { name: 'Enviar minha localização' }))
    expect(await screen.findByText(/Última enviada às/)).toBeInTheDocument()
    const envio = chamadas.find((c) => c.url.includes('/localizacoes'))!
    expect(envio.url).toBe('/api/tracking/api/v1/entregas/desp-1/localizacoes')
    expect(envio.corpo).toEqual({ latitude: -8.1, longitude: -34.2 })
    expect(envio.headers.Authorization).toMatch(/^Bearer /)
  })

  it('explica quando não dá para pegar a localização', async () => {
    Object.defineProperty(navigator, 'geolocation', {
      configurable: true,
      value: {
        getCurrentPosition: (_ok: PositionCallback, erro: PositionErrorCallback) =>
          erro({ code: 1, PERMISSION_DENIED: 1 } as GeolocationPositionError),
      },
    })
    backend({ perfil: { ...perfilBase, status: 'ocupado' }, entrega: { ...entregaBase, status: 'coletado' } })
    renderizarApp('/entregador')
    await userEvent.click(await screen.findByRole('button', { name: 'Enviar minha localização' }))
    expect(await screen.findByText(/Permita o acesso à localização/)).toBeInTheDocument()
  })

  it('simula o trajeto da loja ao cliente e pode parar', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    try {
      const chamadas = backend({ perfil: { ...perfilBase, status: 'ocupado' }, entrega: { ...entregaBase, status: 'em_rota' } })
      const usuario = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
      renderizarApp('/entregador')
      await usuario.click(await screen.findByRole('button', { name: 'Simular trajeto' }))
      expect(await screen.findByRole('button', { name: 'Parar simulação (1/8)' })).toBeInTheDocument()
      await act(async () => {
        await vi.advanceTimersByTimeAsync(2000)
      })
      expect(await screen.findByRole('button', { name: 'Parar simulação (2/8)' })).toBeInTheDocument()
      await usuario.click(screen.getByRole('button', { name: /Parar simulação/ }))
      expect(screen.getByRole('button', { name: 'Simular trajeto' })).toBeInTheDocument()
      const pontos = chamadas.filter((c) => c.url.includes('/localizacoes')).map((c) => c.corpo as { latitude: number })
      expect(pontos).toHaveLength(2)
      expect(pontos[0].latitude).toBeCloseTo(-8.1)
      expect(pontos[1].latitude).toBeCloseTo(-8.2)
    } finally {
      vi.useRealTimers()
    }
  })

  it('termina a simulação no destino', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    try {
      const chamadas = backend({ perfil: { ...perfilBase, status: 'ocupado' }, entrega: { ...entregaBase, status: 'em_rota' } })
      const usuario = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
      renderizarApp('/entregador')
      await usuario.click(await screen.findByRole('button', { name: 'Simular trajeto' }))
      await act(async () => {
        await vi.advanceTimersByTimeAsync(2000 * 8)
      })
      expect(await screen.findByRole('button', { name: 'Simular trajeto' })).toBeInTheDocument()
      const envios = chamadas.filter((c) => c.url.includes('/localizacoes'))
      const pontos = envios.map((c) => c.corpo)
      expect(pontos).toHaveLength(8)
      expect(pontos[7]).toEqual({ latitude: -8.8, longitude: -34.8 })
      // O Tracking exige o token do entregador em cada posição
      expect(envios.every((c) => /^Bearer /.test(c.headers.Authorization ?? ''))).toBe(true)
    } finally {
      vi.useRealTimers()
    }
  })

  it('para a simulação se o Tracking falhar', async () => {
    backend({
      perfil: { ...perfilBase, status: 'ocupado' },
      entrega: { ...entregaBase, status: 'em_rota' },
      outras: (req) => (req.url.includes('/localizacoes') ? { status: 404, corpo: { erro: true, mensagem: 'Rastreio nao encontrado' } } : undefined),
    })
    renderizarApp('/entregador')
    await userEvent.click(await screen.findByRole('button', { name: 'Simular trajeto' }))
    expect(await screen.findByText('Rastreio nao encontrado')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Simular trajeto' })).toBeInTheDocument()
  })

  it('sem origem conhecida não dá para simular', async () => {
    backend({
      perfil: { ...perfilBase, status: 'ocupado' },
      entrega: { ...entregaBase, status: 'coletado', latitudeOrigem: null, longitudeOrigem: null },
    })
    renderizarApp('/entregador')
    expect(await screen.findByRole('button', { name: 'Simular trajeto' })).toBeDisabled()
  })

  it('cadastro que não existe no Perfis', async () => {
    backend({
      perfil: perfilBase,
      entrega: null,
      outras: (req) => (req.url.includes('/entregadores/') ? { status: 404, corpo: { erro: true, mensagem: 'Entregador nao encontrado.' } } : undefined),
    })
    renderizarApp('/entregador')
    expect(await screen.findByText(/Não encontramos o seu cadastro de entregador/)).toBeInTheDocument()
  })

  it('token recusado pela Frota encerra a sessão', async () => {
    backend({
      perfil: perfilBase,
      entrega: null,
      outras: (req) => (req.url.includes('/entregadores/') ? { status: 401, corpo: { erro: true, mensagem: 'Token invalido' } } : undefined),
    })
    renderizarApp('/entregador')
    expect(await screen.findByText('Sua sessão expirou. Entre de novo para continuar.')).toBeInTheDocument()
    expect(sessionStorage.getItem('logistica.sessao')).toBeNull()
    expect(screen.getByRole('heading', { name: 'Entre para continuar' })).toBeInTheDocument()
  })

  it('Despacho fora do ar aparece como erro na entrega', async () => {
    backend({
      perfil: perfilBase,
      entrega: null,
      outras: (req) => (req.url.includes('/despachos/atual') ? { status: 503, corpo: { erro: true, mensagem: 'Despacho indisponivel' } } : undefined),
    })
    renderizarApp('/entregador')
    expect(await screen.findByText('Despacho indisponivel')).toBeInTheDocument()
  })

  it('atualiza o perfil quando o Despacho aloca uma entrega e tira o recado antigo', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    try {
      const estado: Estado = { perfil: { ...perfilBase }, entrega: null }
      backend(estado)
      const usuario = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
      renderizarApp('/entregador')
      expect(await screen.findByText('Nenhuma entrega no momento.')).toBeInTheDocument()
      await usuario.click(await screen.findByRole('button', { name: 'Ficar disponível' }))
      expect(await screen.findByText('Você está disponível para receber entregas.')).toBeInTheDocument()
      estado.entrega = { ...entregaBase }
      estado.perfil = { ...estado.perfil, status: 'ocupado' }
      await act(async () => {
        await vi.advanceTimersByTimeAsync(5000)
      })
      expect(await screen.findByText('PED-10')).toBeInTheDocument()
      await waitFor(() => expect(screen.getByText('Em entrega')).toBeInTheDocument())
      expect(screen.queryByText('Você está disponível para receber entregas.')).not.toBeInTheDocument()
    } finally {
      vi.useRealTimers()
    }
  })
})

describe('saudacao', () => {
  it('usa o primeiro nome e não mostra e-mail', () => {
    expect(saudacao('Rafa Lima')).toBe('Olá, Rafa')
    expect(saudacao('  Ana  ')).toBe('Olá, Ana')
    expect(saudacao('conta@exemplo.com')).toBe('Olá!')
    expect(saudacao(null)).toBe('Olá!')
  })
})
