import { afterEach, describe, expect, it } from 'vitest'
import { lerConfig } from '../config'
import { criarToken, simularFetch } from '../test/utilitarios'
import {
  caminhoSeguro,
  concluirLogin,
  ErroLogin,
  lerSessaoSalva,
  redirectUri,
  renovarSessao,
  salvarSessao,
  sessaoDaUrl,
  tokenDaUrl,
  urlDeLogin,
} from './oauth'
import { gerarChallenge } from './pkce'

const cfg = lerConfig({ VITE_IDENTIDADE_AUTH_URL: 'https://auth.teste' })

async function iniciarLogin(voltarPara = '/acompanhar/42') {
  const url = new URL(await urlDeLogin(voltarPara, cfg))
  return { url, state: url.searchParams.get('state')! }
}

describe('urlDeLogin', () => {
  it('monta a URL de autorização com PKCE e guarda state e verifier na aba', async () => {
    const { url, state } = await iniciarLogin()
    expect(`${url.origin}${url.pathname}`).toBe('https://auth.teste/v1/oauth/autorizar')
    expect(url.searchParams.get('client_id')).toBe('delivery-app')
    expect(url.searchParams.get('redirect_uri')).toBe(`${window.location.origin}/oauth/callback`)
    expect(url.searchParams.get('response_type')).toBe('code')
    expect(url.searchParams.get('code_challenge_method')).toBe('S256')

    const pendente = JSON.parse(sessionStorage.getItem('logistica.oauth')!)
    expect(pendente.state).toBe(state)
    expect(pendente.voltarPara).toBe('/acompanhar/42')
    expect(url.searchParams.get('code_challenge')).toBe(await gerarChallenge(pendente.verifier))
  })

  it('redirect_uri é o callback deste front', () => {
    expect(redirectUri('https://logistica-front.onrender.com')).toBe(
      'https://logistica-front.onrender.com/oauth/callback',
    )
  })
})

describe('concluirLogin', () => {
  it('troca o code pelo token e devolve a sessão e a tela de volta', async () => {
    const { state } = await iniciarLogin()
    const { verifier } = JSON.parse(sessionStorage.getItem('logistica.oauth')!)
    const token = criarToken({ sub: 'conta-9', role: 'CLIENTE' })
    const chamadas = simularFetch(() => ({ corpo: { access_token: token, refresh_token: 'r1', token_type: 'Bearer', expires_in: 1500 } }))

    const { sessao, voltarPara } = await concluirLogin(`?code=c0d3&state=${state}`, cfg)

    expect(sessao).toEqual({ token, refreshToken: 'r1', usuario: expect.objectContaining({ id: 'conta-9', papel: 'CLIENTE' }) })
    expect(voltarPara).toBe('/acompanhar/42')
    expect(sessionStorage.getItem('logistica.oauth')).toBeNull()
    expect(chamadas).toHaveLength(1)
    expect(chamadas[0].url).toBe('https://auth.teste/v1/oauth/tokens')
    expect(chamadas[0].metodo).toBe('POST')
    const corpo = new URLSearchParams(String(chamadas[0].corpo))
    expect(Object.fromEntries(corpo)).toEqual({
      grant_type: 'authorization_code',
      code: 'c0d3',
      code_verifier: verifier,
      client_id: 'delivery-app',
      redirect_uri: `${window.location.origin}/oauth/callback`,
    })
  })

  it('recusa state diferente do login iniciado (proteção contra CSRF)', async () => {
    await iniciarLogin()
    await expect(concluirLogin('?code=x&state=outro', cfg)).rejects.toThrow(/não corresponde/)
  })

  it('recusa retorno sem login iniciado nesta aba', async () => {
    await expect(concluirLogin('?code=x&state=y', cfg)).rejects.toBeInstanceOf(ErroLogin)
  })

  it('mostra o erro devolvido pela Identidade', async () => {
    await iniciarLogin()
    await expect(concluirLogin('?error=access_denied&error_description=Cancelado', cfg)).rejects.toThrow('Cancelado')
    await expect(concluirLogin('?error=access_denied', cfg)).rejects.toThrow('(access_denied)')
  })

  it('recusa retorno sem code', async () => {
    await iniciarLogin()
    await expect(concluirLogin('?state=abc', cfg)).rejects.toThrow(/incompleto/)
  })

  it('repassa a mensagem de erro da troca de token', async () => {
    const { state } = await iniciarLogin()
    simularFetch(() => ({ status: 400, corpo: { erro: true, mensagem: 'Código expirado' } }))
    await expect(concluirLogin(`?code=c&state=${state}`, cfg)).rejects.toThrow('Código expirado')
  })

  it('usa error_description ou o status quando não há mensagem', async () => {
    let { state } = await iniciarLogin()
    simularFetch(() => ({ status: 400, corpo: { error: 'invalid_grant', error_description: 'Code inválido' } }))
    await expect(concluirLogin(`?code=c&state=${state}`, cfg)).rejects.toThrow('Code inválido')
    ;({ state } = await iniciarLogin())
    simularFetch(() => ({ status: 500 }))
    await expect(concluirLogin(`?code=c&state=${state}`, cfg)).rejects.toThrow('HTTP 500')
  })

  it('avisa quando a Identidade não responde', async () => {
    const { state } = await iniciarLogin()
    simularFetch(() => Promise.reject(new TypeError('Failed to fetch')))
    await expect(concluirLogin(`?code=c&state=${state}`, cfg)).rejects.toThrow(/Não foi possível falar com a Identidade/)
  })

  it('recusa token que não é para a delivery-api', async () => {
    const { state } = await iniciarLogin()
    simularFetch(() => ({ corpo: { access_token: criarToken({ aud: 'outra' }) } }))
    await expect(concluirLogin(`?code=c&state=${state}`, cfg)).rejects.toThrow(/não reconhece/)
  })

  it('ignora login pendente corrompido', async () => {
    sessionStorage.setItem('logistica.oauth', '{quebrado')
    await expect(concluirLogin('?code=x&state=y', cfg)).rejects.toThrow(/não corresponde/)
  })
})

describe('renovarSessao', () => {
  it('pede um token novo com o refresh token', async () => {
    const token = criarToken({ role: 'ADMIN' })
    const chamadas = simularFetch(() => ({ corpo: { access_token: token } }))
    const sessao = await renovarSessao('r1', cfg)
    expect(sessao.token).toBe(token)
    expect(sessao.refreshToken).toBeUndefined()
    expect(Object.fromEntries(new URLSearchParams(String(chamadas[0].corpo)))).toEqual({
      grant_type: 'refresh_token',
      refresh_token: 'r1',
      client_id: 'delivery-app',
    })
  })
})

describe('token vindo do sistema principal', () => {
  afterEach(() => window.history.replaceState(null, '', '/'))

  it('lê o token do fragmento ou da query e devolve a URL sem ele', () => {
    expect(tokenDaUrl(new URL('https://f.teste/acompanhar/7#access_token=abc&token_type=Bearer'))).toEqual({
      token: 'abc',
      urlLimpa: '/acompanhar/7',
    })
    expect(tokenDaUrl(new URL('https://f.teste/?access_token=def&aba=2'))).toEqual({ token: 'def', urlLimpa: '/?aba=2' })
    expect(tokenDaUrl(new URL('https://f.teste/x?token=ghi#secao'))).toEqual({ token: 'ghi', urlLimpa: '/x#secao' })
    expect(tokenDaUrl(new URL('https://f.teste/x?pedido=1'))).toBeNull()
  })

  it('cria a sessão e apaga o token da barra de endereço', () => {
    const token = criarToken({ sub: 'conta-5', role: 'LOJA' })
    window.history.replaceState(null, '', `/acompanhar?token=${token}`)
    expect(sessaoDaUrl()).toEqual({ token, usuario: expect.objectContaining({ id: 'conta-5', papel: 'LOJA' }) })
    expect(window.location.search).toBe('')
    expect(window.location.pathname).toBe('/acompanhar')
  })

  it('não cria sessão com token inválido, mas apaga ele da URL', () => {
    window.history.replaceState(null, '', '/#access_token=lixo')
    expect(sessaoDaUrl()).toBeNull()
    expect(window.location.hash).toBe('')
  })

  it('sem token na URL, não faz nada', () => {
    expect(sessaoDaUrl()).toBeNull()
  })
})

describe('sessão guardada na aba', () => {
  it('salva e lê de volta, recalculando o usuário pelo token', () => {
    const token = criarToken({ role: 'ADMIN', sub: 'adm' })
    salvarSessao({ token, refreshToken: 'r', usuario: { id: 'forjado', papel: 'CLIENTE', expiraEm: 0 } })
    expect(lerSessaoSalva()).toEqual({ token, refreshToken: 'r', usuario: expect.objectContaining({ id: 'adm', papel: 'ADMIN' }) })
    salvarSessao(null)
    expect(lerSessaoSalva()).toBeNull()
  })

  it('descarta sessão expirada ou corrompida', () => {
    sessionStorage.setItem('logistica.sessao', JSON.stringify({ token: criarToken({ exp: 1 }) }))
    expect(lerSessaoSalva()).toBeNull()
    expect(sessionStorage.getItem('logistica.sessao')).toBeNull()
    sessionStorage.setItem('logistica.sessao', '{')
    expect(lerSessaoSalva()).toBeNull()
  })
})

describe('caminhoSeguro', () => {
  it('aceita só caminhos internos que não sejam login', () => {
    expect(caminhoSeguro('/acompanhar/1?x=2')).toBe('/acompanhar/1?x=2')
    expect(caminhoSeguro('https://mal.exemplo')).toBeNull()
    expect(caminhoSeguro('//mal.exemplo')).toBeNull()
    expect(caminhoSeguro('/\\mal.exemplo')).toBeNull()
    expect(caminhoSeguro('/')).toBeNull()
    expect(caminhoSeguro('/oauth/callback')).toBeNull()
    expect(caminhoSeguro('/entrar')).toBeNull()
    expect(caminhoSeguro(null)).toBeNull()
  })
})
