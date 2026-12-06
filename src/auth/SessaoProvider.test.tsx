import { act, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { criarToken, logarComo, renderizarApp, simularFetch } from '../test/utilitarios'
import { useSessao } from './sessao'

describe('SessaoProvider', () => {
  it('sem refresh token, encerra a sessão quando o token expira', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    try {
      logarComo('CLIENTE', { exp: Math.floor(Date.now() / 1000) + 120 })
      renderizarApp('/acompanhar')
      expect(screen.getByRole('heading', { name: 'Acompanhar pedido' })).toBeInTheDocument()
      await act(async () => {
        await vi.advanceTimersByTimeAsync(121_000)
      })
      expect(screen.getByText('Sua sessão expirou. Entre de novo para continuar.')).toBeInTheDocument()
      expect(screen.getByRole('heading', { name: 'Entre para continuar' })).toBeInTheDocument()
      act(() => screen.getByRole('button', { name: 'Fechar aviso' }).click())
      expect(screen.queryByText(/Sua sessão expirou/)).not.toBeInTheDocument()
    } finally {
      vi.useRealTimers()
    }
  })

  it('com refresh token, renova um minuto antes de expirar', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    try {
      logarComo('CLIENTE', { exp: Math.floor(Date.now() / 1000) + 120 }, 'r-antigo')
      const novo = criarToken({ role: 'CLIENTE', sub: 'conta-CLIENTE', exp: Math.floor(Date.now() / 1000) + 1500 })
      const chamadas = simularFetch(() => ({ corpo: { access_token: novo, refresh_token: 'r-novo' } }))
      renderizarApp('/acompanhar')
      await act(async () => {
        await vi.advanceTimersByTimeAsync(61_000)
      })
      expect(new URLSearchParams(String(chamadas[0].corpo)).get('refresh_token')).toBe('r-antigo')
      expect(JSON.parse(sessionStorage.getItem('logistica.sessao')!)).toMatchObject({ token: novo, refreshToken: 'r-novo' })
      expect(screen.getByRole('heading', { name: 'Acompanhar pedido' })).toBeInTheDocument()
    } finally {
      vi.useRealTimers()
    }
  })

  it('se a renovação falhar, encerra a sessão', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    try {
      logarComo('CLIENTE', { exp: Math.floor(Date.now() / 1000) + 120 }, 'r-antigo')
      simularFetch(() => ({ status: 400, corpo: { erro: true, mensagem: 'refresh invalido' } }))
      renderizarApp('/acompanhar')
      await act(async () => {
        await vi.advanceTimersByTimeAsync(61_000)
      })
      expect(screen.getByText('Sua sessão expirou. Entre de novo para continuar.')).toBeInTheDocument()
    } finally {
      vi.useRealTimers()
    }
  })

  it('ignora token colado na URL: sessão só nasce do login com PKCE', () => {
    window.history.replaceState(null, '', `/?token=${criarToken({ role: 'ADMIN' })}#access_token=${criarToken({ role: 'ADMIN' })}`)
    renderizarApp('/admin')
    expect(screen.getByRole('heading', { name: 'Entre para continuar' })).toBeInTheDocument()
    expect(sessionStorage.getItem('logistica.sessao')).toBeNull()
    window.history.replaceState(null, '', '/')
  })

  it('useSessao fora do provider é erro de programação', () => {
    const Componente = () => {
      useSessao()
      return null
    }
    vi.spyOn(console, 'error').mockImplementation(() => {})
    expect(() => render(<Componente />)).toThrow(/SessaoProvider/)
  })
})
