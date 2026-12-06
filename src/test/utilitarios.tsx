import { render } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { vi } from 'vitest'
import { App } from '../App'
import type { Papel } from '../auth/jwt'
import { SessaoProvider } from '../auth/SessaoProvider'

const codificar = (objeto: unknown) =>
  btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify(objeto))))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '')

/** JWT de teste (assinatura falsa: o front não confere a assinatura). */
export function criarToken(claims: Record<string, unknown> = {}): string {
  const agora = Math.floor(Date.now() / 1000)
  const corpo = {
    sub: 'conta-1',
    role: 'CLIENTE',
    aud: 'delivery-api',
    iat: agora,
    exp: agora + 1500,
    ...claims,
  }
  return `${codificar({ alg: 'RS256', typ: 'JWT' })}.${codificar(corpo)}.assinatura`
}

export const ID_ENTREGADOR = '11111111-2222-3333-4444-555555555555'

export function logarComo(papel: Papel, extras: Record<string, unknown> = {}, refreshToken?: string): string {
  const token = criarToken({ role: papel, sub: papel === 'ENTREGADOR' ? ID_ENTREGADOR : `conta-${papel}`, ...extras })
  sessionStorage.setItem('logistica.sessao', JSON.stringify({ token, refreshToken }))
  return token
}

export function renderizarApp(rota: string) {
  return render(
    <SessaoProvider>
      <MemoryRouter initialEntries={[rota]}>
        <App />
      </MemoryRouter>
    </SessaoProvider>,
  )
}

export type Requisicao = { url: string; metodo: string; corpo: unknown; headers: Record<string, string> }
export type Resposta = { status?: number; corpo?: unknown }

/** Troca o fetch global por um que responde conforme `responder` e guarda as chamadas. */
export function simularFetch(responder: (req: Requisicao) => Resposta | Promise<Resposta>) {
  const chamadas: Requisicao[] = []
  const falso = vi.fn(async (entrada: RequestInfo | URL, init: RequestInit = {}) => {
    const corpoBruto = init.body
    let corpo: unknown = corpoBruto
    if (typeof corpoBruto === 'string') {
      try {
        corpo = JSON.parse(corpoBruto)
      } catch {
        corpo = corpoBruto
      }
    }
    const req: Requisicao = {
      url: String(entrada),
      metodo: init.method ?? 'GET',
      corpo,
      headers: (init.headers ?? {}) as Record<string, string>,
    }
    chamadas.push(req)
    const { status = 200, corpo: resposta } = await responder(req)
    const vazio = status === 204 || resposta === undefined
    return new Response(vazio ? null : JSON.stringify(resposta), {
      status,
      headers: { 'Content-Type': 'application/json' },
    })
  })
  vi.stubGlobal('fetch', falso)
  return chamadas
}

export const naoEncontrado = (mensagem = 'Nao encontrado'): Resposta => ({ status: 404, corpo: { erro: true, mensagem } })
