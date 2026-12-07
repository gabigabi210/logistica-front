import { act, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Rastreio } from '../api/despacho'
import { logarComo, naoEncontrado, renderizarApp, simularFetch } from '../test/utilitarios'

const rastreioBase: Rastreio = {
  despachoId: 'desp-1',
  pedidoId: 'PED-1',
  status: 'em_rota',
  statusPedido: 'saiu_para_entrega',
  entregadorId: 'e-1',
  entregadorNome: 'Rafa Lima',
  latitudeAtual: -8.05,
  longitudeAtual: -34.9,
  posicaoRegistradaEm: '2026-12-06T13:00:00Z',
  distanciaTotalMetros: 3000,
  distanciaRestanteMetros: 1200,
  progresso: 0.6,
  etaMin: 4,
}

beforeEach(() => {
  logarComo('CLIENTE')
})

describe('acompanhar pedido', () => {
  it('busca pelo número do pedido e mostra o andamento', async () => {
    const chamadas = simularFetch(() => ({ corpo: rastreioBase }))
    renderizarApp('/acompanhar')
    await userEvent.type(screen.getByRole('textbox', { name: 'Número do pedido' }), ' PED-1 ')
    await userEvent.click(screen.getByRole('button', { name: 'Acompanhar' }))

    expect(await screen.findByRole('heading', { name: 'Seu pedido está a caminho' })).toBeInTheDocument()
    expect(screen.getByText('Rafa Lima')).toBeInTheDocument()
    expect(screen.getByText('1,2 km')).toBeInTheDocument()
    expect(screen.getByText('3 km')).toBeInTheDocument()
    expect(screen.getByText(/~4 min/)).toBeInTheDocument()
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '60')
    expect(screen.getByRole('list', { name: 'Andamento do pedido' })).toHaveTextContent('Saiu para entrega')
    expect(screen.getByRole('link', { name: 'Ver no mapa' })).toHaveAttribute('href', expect.stringContaining('mlat=-8.05000'))
    expect(chamadas[0].url).toBe('/api/despacho/api/v1/despachos/rastreio?pedido_id=PED-1')
    expect(chamadas[0].headers.Authorization).toMatch(/^Bearer /)
  })

  it('pedido que não existe', async () => {
    simularFetch(() => naoEncontrado('Despacho não encontrado para o pedido informado'))
    renderizarApp('/acompanhar/XYZ')
    expect(await screen.findByRole('alert')).toHaveTextContent('Não há entrega para este pedido')
  })

  it('outros erros aparecem como vieram', async () => {
    simularFetch(() => ({ status: 500, corpo: { erro: true, mensagem: 'Erro interno' } }))
    renderizarApp('/acompanhar/XYZ')
    expect(await screen.findByRole('alert')).toHaveTextContent('Erro interno')
  })

  it('entrega cancelada e entregador sem nome', async () => {
    simularFetch(() => ({
      corpo: { ...rastreioBase, status: 'cancelado', statusPedido: 'cancelado', entregadorNome: null, latitudeAtual: null, longitudeAtual: null, progresso: 0 },
    }))
    renderizarApp('/acompanhar/PED-1')
    expect(await screen.findByRole('heading', { name: 'Entrega cancelada' })).toBeInTheDocument()
    expect(screen.getByText(/Esta entrega foi cancelada/)).toBeInTheDocument()
    expect(screen.getByText('Entregador Zeppel')).toBeInTheDocument()
    expect(screen.queryByRole('progressbar')).not.toBeInTheDocument()
    expect(screen.getByText('Entrega encerrada.')).toBeInTheDocument()
  })

  it('pedido ainda sem entregador', async () => {
    simularFetch(() => ({ corpo: { ...rastreioBase, status: 'pendente', statusPedido: 'em_preparo', entregadorId: null, entregadorNome: null, progresso: 0 } }))
    renderizarApp('/acompanhar/PED-1')
    expect(await screen.findByRole('heading', { name: 'Procurando um entregador' })).toBeInTheDocument()
    expect(screen.getByText('Ainda não definido')).toBeInTheDocument()
  })

  it('atualiza sozinho e para quando entrega', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    try {
      let atual: Rastreio = { ...rastreioBase }
      const chamadas = simularFetch(() => ({ corpo: atual }))
      renderizarApp('/acompanhar/PED-1')
      expect(await screen.findByRole('heading', { name: 'Seu pedido está a caminho' })).toBeInTheDocument()
      atual = { ...rastreioBase, status: 'entregue', statusPedido: 'entregue', progresso: 1, distanciaRestanteMetros: 0 }
      await act(async () => {
        await vi.advanceTimersByTimeAsync(5000)
      })
      expect(await screen.findByRole('heading', { name: 'Pedido entregue' })).toBeInTheDocument()
      // Entrega concluída: as três etapas ficam feitas (✓ verde), nenhuma como "atual", e a barra fica verde
      const etapas = screen.getByRole('list', { name: 'Andamento do pedido' }).querySelectorAll('li')
      expect(etapas).toHaveLength(3)
      etapas.forEach((etapa) => {
        expect(etapa).toHaveClass('etapa--feita')
        expect(etapa).not.toHaveAttribute('aria-current')
        expect(etapa).toHaveTextContent('✓')
      })
      expect(screen.getByRole('progressbar')).toHaveClass('barra--concluida')
      const antes = chamadas.length
      await act(async () => {
        await vi.advanceTimersByTimeAsync(20_000)
      })
      expect(chamadas.length).toBe(antes)
    } finally {
      vi.useRealTimers()
    }
  })

  it('trocar de pedido limpa o anterior', async () => {
    simularFetch(({ url }) => (url.includes('PED-2') ? naoEncontrado() : { corpo: rastreioBase }))
    renderizarApp('/acompanhar/PED-1')
    expect(await screen.findByText('Rafa Lima')).toBeInTheDocument()
    const campo = screen.getByRole('textbox', { name: 'Número do pedido' })
    await userEvent.clear(campo)
    await userEvent.type(campo, 'PED-2{enter}')
    expect(await screen.findByRole('alert')).toBeInTheDocument()
    expect(screen.queryByText('Rafa Lima')).not.toBeInTheDocument()
  })
})
