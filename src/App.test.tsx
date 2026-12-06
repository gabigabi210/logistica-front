import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { navegador } from './auth/oauth'
import { criarToken, logarComo, renderizarApp, simularFetch } from './test/utilitarios'

const espiarNavegador = () => vi.spyOn(navegador, 'ir').mockImplementation(() => {})

describe('início e cabeçalho', () => {
  it('sem login mostra Entrar e Criar conta, que leva ao front da Identidade', () => {
    renderizarApp('/')
    expect(screen.getByRole('heading', { name: 'Entregas Zeppel' })).toBeInTheDocument()
    const criarConta = screen.getAllByRole('link', { name: 'Criar conta' })
    expect(criarConta[0]).toHaveAttribute('href', 'https://front-delivery-identidade.pages.dev/cadastro')
    expect(screen.getAllByRole('button', { name: 'Entrar' })).toHaveLength(2)
  })

  it('Entrar leva para a tela de login da Identidade com PKCE', async () => {
    const ir = espiarNavegador()
    renderizarApp('/')
    await userEvent.click(screen.getAllByRole('button', { name: 'Entrar' })[0])
    await waitFor(() => expect(ir).toHaveBeenCalledOnce())
    const url = new URL(ir.mock.calls[0][0])
    expect(`${url.origin}${url.pathname}`).toBe('https://identidade-auth-staging.onrender.com/v1/oauth/autorizar')
    expect(url.searchParams.get('client_id')).toBe('delivery-app')
    expect(url.searchParams.get('code_challenge_method')).toBe('S256')
  })

  it('com login vai direto para a área do papel e mostra o papel e Sair', async () => {
    logarComo('CLIENTE')
    renderizarApp('/')
    expect(await screen.findByRole('heading', { name: 'Acompanhar pedido' })).toBeInTheDocument()
    expect(screen.getByText('Cliente')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Sair' }))
    expect(sessionStorage.getItem('logistica.sessao')).toBeNull()
    expect(screen.getAllByRole('button', { name: 'Entrar' }).length).toBeGreaterThan(0)
  })

  it('admin vê o link da Frota no cabeçalho', async () => {
    simularFetch(() => ({ corpo: [] }))
    logarComo('ADMIN')
    renderizarApp('/')
    expect(await screen.findByRole('heading', { name: 'Frota' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Frota' })).toBeInTheDocument()
  })

  it('rota desconhecida mostra página não encontrada', () => {
    renderizarApp('/nada')
    expect(screen.getByRole('heading', { name: 'Página não encontrada' })).toBeInTheDocument()
  })
})

describe('telas protegidas', () => {
  it('sem login pede para entrar e volta para a mesma tela depois', async () => {
    const ir = espiarNavegador()
    renderizarApp('/acompanhar/PED-9')
    expect(screen.getByRole('heading', { name: 'Entre para continuar' })).toBeInTheDocument()
    const botoes = screen.getAllByRole('button', { name: 'Entrar' })
    await userEvent.click(botoes[botoes.length - 1])
    await waitFor(() => expect(ir).toHaveBeenCalled())
    expect(JSON.parse(sessionStorage.getItem('logistica.oauth')!).voltarPara).toBe('/acompanhar/PED-9')
  })

  it('papel errado vê aviso e o caminho para a própria área', async () => {
    logarComo('CLIENTE')
    renderizarApp('/admin')
    expect(screen.getByRole('heading', { name: 'Esta área não é para o seu perfil' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Ir para a minha área' })).toHaveAttribute('href', '/acompanhar')
  })
})

describe('/entrar', () => {
  it('começa o login sem clique e guarda a tela de volta', async () => {
    const ir = espiarNavegador()
    renderizarApp('/entrar?voltar=/acompanhar/77')
    await waitFor(() => expect(ir).toHaveBeenCalledOnce())
    expect(JSON.parse(sessionStorage.getItem('logistica.oauth')!).voltarPara).toBe('/acompanhar/77')
  })

  it('com sessão aberta não refaz o login: vai direto para a tela pedida', async () => {
    const ir = espiarNavegador()
    simularFetch(() => ({ status: 404, corpo: { erro: true, mensagem: 'x' } }))
    logarComo('CLIENTE')
    renderizarApp('/entrar?voltar=/acompanhar/PED-5')
    expect(await screen.findByDisplayValue('PED-5')).toBeInTheDocument()
    expect(ir).not.toHaveBeenCalled()
  })

  it('com sessão e sem voltar, vai para a área do papel', async () => {
    simularFetch(() => ({ corpo: [] }))
    logarComo('ADMIN')
    renderizarApp('/entrar')
    expect(await screen.findByRole('heading', { name: 'Frota' })).toBeInTheDocument()
  })

  it('ignora voltar para outro site', async () => {
    const ir = espiarNavegador()
    renderizarApp('/entrar?voltar=https://mal.exemplo')
    await waitFor(() => expect(ir).toHaveBeenCalledOnce())
    expect(JSON.parse(sessionStorage.getItem('logistica.oauth')!).voltarPara).toBe('/')
  })
})

describe('/oauth/callback', () => {
  it('troca o code, guarda a sessão e leva o entregador para a área dele', async () => {
    sessionStorage.setItem('logistica.oauth', JSON.stringify({ state: 's1', verifier: 'v1', voltarPara: '/' }))
    const token = criarToken({ role: 'ENTREGADOR', sub: 'e-1' })
    simularFetch(({ url }) => {
      if (url.endsWith('/v1/oauth/tokens')) return { corpo: { access_token: token, token_type: 'Bearer' } }
      if (url.includes('/entregadores/')) return { corpo: { id: 'e-1', nome: 'Rafa Lima', telefone: '1', veiculo: 'moto', placa: null, status: 'inativo', criadoEm: '' } }
      return { status: 404, corpo: { erro: true, mensagem: 'Nenhuma entrega' } }
    })
    renderizarApp('/oauth/callback?code=abc&state=s1')
    expect(await screen.findByRole('heading', { name: 'Olá, Rafa' })).toBeInTheDocument()
    expect(JSON.parse(sessionStorage.getItem('logistica.sessao')!).token).toBe(token)
  })

  it('volta para a tela que pediu o login', async () => {
    sessionStorage.setItem('logistica.oauth', JSON.stringify({ state: 's1', verifier: 'v1', voltarPara: '/acompanhar/PED-3' }))
    simularFetch(({ url }) =>
      url.endsWith('/v1/oauth/tokens')
        ? { corpo: { access_token: criarToken({ role: 'CLIENTE' }) } }
        : { status: 404, corpo: { erro: true, mensagem: 'x' } },
    )
    renderizarApp('/oauth/callback?code=abc&state=s1')
    expect(await screen.findByDisplayValue('PED-3')).toBeInTheDocument()
  })

  it('mostra o erro e permite tentar de novo', async () => {
    const ir = espiarNavegador()
    renderizarApp('/oauth/callback?code=abc&state=errado')
    expect(await screen.findByRole('alert')).toHaveTextContent(/não corresponde/)
    await userEvent.click(screen.getByRole('button', { name: 'Tentar de novo' }))
    await waitFor(() => expect(ir).toHaveBeenCalled())
  })
})
